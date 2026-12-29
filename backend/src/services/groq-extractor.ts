import type { InvoiceExtractor } from '../interfaces/invoice-extractor';
import {
  aiExtractionResponseSchema,
  groqChatResponseSchema,
  type AiExtractionResponse,
} from '../schemas/extraction-file.schema';
import { extractionResultSchema, type ExtractionResult } from '../schemas/invoice.schema';
import { cleanExtraction } from '../utils/clean-extraction';
import { buildTextMessages, buildVisionMessages, type ChatMessage } from './groq-prompt';
import { readPdf } from './pdf';

const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_TIMEOUT_MS = 30000;

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export class AiRequestError extends Error {
  override name = 'AiRequestError';
  readonly status: number | null;

  constructor(message: string, status: number | null, options?: ErrorOptions) {
    super(message, options);
    this.status = status;
  }
}

export class AiSchemaError extends Error {
  override name = 'AiSchemaError';
}

export interface GroqExtractorConfig {
  apiKey: string;
  textModel: string;
  visionModel: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}

type ParseOutcome = { ok: true; data: AiExtractionResponse } | { ok: false; message: string };

/**
 * Parses the assistant reply text into the validated extraction shape.
 */
function parseAiContent(content: string | null): ParseOutcome {
  if (content === null || content.trim() === '') {
    return { ok: false, message: 'the reply was empty' };
  }
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(content.trim());
  const payload = fenced?.[1] ?? content.trim();
  let json: unknown;
  try {
    json = JSON.parse(payload);
  } catch {
    return { ok: false, message: 'the reply was not valid JSON' };
  }
  const parsed = aiExtractionResponseSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.message };
  }
  return { ok: true, data: parsed.data };
}

/**
 * Extracts invoice fields from a PDF using Groq text and vision models.
 */
export class GroqExtractor implements InvoiceExtractor {
  private readonly apiKey: string;
  private readonly textModel: string;
  private readonly visionModel: string;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;

  constructor(config: GroqExtractorConfig) {
    this.apiKey = config.apiKey;
    this.textModel = config.textModel;
    this.visionModel = config.visionModel;
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  /**
   * Reads the PDF, calls the right Groq model and returns cleaned fields with evidence.
   */
  async extract(pdf: Buffer): Promise<ExtractionResult> {
    if (this.apiKey.trim() === '') {
      throw new AiRequestError('GROQ_API_KEY is not set', null);
    }
    const reading = await readPdf(pdf);
    const model = reading.hasTextLayer ? this.textModel : this.visionModel;
    const messages = reading.hasTextLayer
      ? buildTextMessages(reading.text)
      : buildVisionMessages(reading.pageImages);
    const parsed = await this.requestWithSchemaRetry(model, messages);
    const { fields, evidence } = cleanExtraction(parsed.fields, parsed.evidence);
    return extractionResultSchema.parse({
      fields,
      evidence,
      source: 'AI',
      hasTextLayer: reading.hasTextLayer,
    });
  }

  /**
   * Retries the model once when the reply does not match the schema.
   */
  private async requestWithSchemaRetry(
    model: string,
    messages: ChatMessage[],
  ): Promise<AiExtractionResponse> {
    let lastMessage = 'no reply received';
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const content = await this.requestCompletion(model, messages);
        const outcome = parseAiContent(content);
        if (outcome.ok) {
          return outcome.data;
        }
        lastMessage = outcome.message;
      } catch (error) {
        if (!(error instanceof AiSchemaError)) {
          throw error;
        }
        lastMessage = error.message;
      }
    }
    throw new AiSchemaError(`AI reply did not match the invoice schema: ${lastMessage}`);
  }

  /**
   * Sends one chat completion request and returns the assistant reply text.
   */
  private async requestCompletion(model: string, messages: ChatMessage[]): Promise<string | null> {
    const body = JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages,
    });
    let response: Response;
    try {
      response = await this.fetchImpl(GROQ_CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'unknown error';
      throw new AiRequestError(`AI request failed: ${detail}`, null, { cause: error });
    }

    const responseText = await response.text();
    if (!response.ok) {
      throw new AiRequestError(
        `AI service returned ${response.status}: ${responseText.slice(0, 200)}`,
        response.status,
      );
    }
    let payload: unknown;
    try {
      payload = JSON.parse(responseText);
    } catch {
      throw new AiSchemaError('AI response body was not valid JSON');
    }
    const envelope = groqChatResponseSchema.safeParse(payload);
    if (!envelope.success) {
      throw new AiSchemaError('AI response envelope did not match the expected shape');
    }
    return envelope.data.choices[0]?.message.content ?? null;
  }
}
