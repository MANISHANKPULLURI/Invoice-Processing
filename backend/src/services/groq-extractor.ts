import type { InvoiceExtractor } from '../interfaces/invoice-extractor';
import type { z } from 'zod';
import {
  aiBatchResponseSchema,
  aiExtractionResponseSchema,
  groqChatResponseSchema,
  type AiExtractionResponse,
} from '../schemas/extraction-file.schema';
import { extractionResultSchema, type ExtractionResult } from '../schemas/invoice.schema';
import { cleanExtraction } from '../utils/clean-extraction';
import {
  buildBatchTextMessages,
  buildTextMessages,
  buildVisionMessages,
  type ChatMessage,
} from './groq-prompt';
import { readPdf } from './pdf';

const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_TIMEOUT_MS = 30000;
const BASE_COMPLETION_TOKENS = 1500;
const COMPLETION_TOKENS_PER_DOCUMENT = 800;

/**
 * Sizes the output budget so reasoning cannot use it all, growing with the document count.
 */
function completionBudget(documents: number): number {
  return BASE_COMPLETION_TOKENS + COMPLETION_TOKENS_PER_DOCUMENT * documents;
}

/**
 * Checks whether a model accepts the reasoning effort setting.
 */
function supportsReasoningEffort(model: string): boolean {
  return model.startsWith('openai/gpt-oss');
}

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

/**
 * Checks whether an error is the provider's daily request limit, which waiting cannot fix.
 */
export function isDailyLimitError(error: unknown): boolean {
  return error instanceof AiRequestError && error.status === 429 && /per day/i.test(error.message);
}

export interface GroqExtractorConfig {
  apiKey: string;
  textModel: string;
  visionModel: string;
  fallbackModel?: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}

type ParseOutcome<T> = { ok: true; data: T } | { ok: false; message: string };

/**
 * Parses the assistant reply text into a validated shape.
 */
function parseAiContent<T>(content: string | null, schema: z.ZodType<T>): ParseOutcome<T> {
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
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.message };
  }
  return { ok: true, data: parsed.data };
}

/**
 * Converts an unknown thrown value into an Error.
 */
function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error('Unknown extraction error');
}

/**
 * Extracts invoice fields from a PDF using Groq text and vision models.
 */
export class GroqExtractor implements InvoiceExtractor {
  private readonly apiKey: string;
  private readonly textModel: string;
  private readonly visionModel: string;
  private readonly fallbackModel: string;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;

  constructor(config: GroqExtractorConfig) {
    this.apiKey = config.apiKey;
    this.textModel = config.textModel;
    this.visionModel = config.visionModel;
    this.fallbackModel = config.fallbackModel ?? '';
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  /**
   * Reads the PDF, calls the right Groq model and returns cleaned fields with evidence.
   */
  async extract(pdf: Buffer): Promise<ExtractionResult> {
    this.requireKey();
    const reading = await readPdf(pdf);
    const messages = reading.hasTextLayer
      ? buildTextMessages(reading.text)
      : buildVisionMessages(reading.pageImages);
    const models = reading.hasTextLayer ? this.textModels() : [this.visionModel];
    const parsed = await this.requestParsed(
      models,
      messages,
      aiExtractionResponseSchema,
      completionBudget(1),
    );
    return this.buildResult(parsed.fields, parsed.evidence, reading.hasTextLayer);
  }

  /**
   * Extracts several PDFs, sending all text-layer invoices to the model in one request.
   */
  async extractMany(pdfs: Buffer[]): Promise<Array<ExtractionResult | Error>> {
    const results: Array<ExtractionResult | Error> = pdfs.map(
      () => new Error('Extraction did not run.'),
    );
    const texts: Array<{ index: number; text: string }> = [];
    const singles: number[] = [];
    for (const [index, pdf] of pdfs.entries()) {
      try {
        const reading = await readPdf(pdf);
        if (reading.hasTextLayer) {
          texts.push({ index, text: reading.text });
        } else {
          singles.push(index);
        }
      } catch (error) {
        results[index] = toError(error);
      }
    }
    if (texts.length === 1 && texts[0]) {
      singles.push(texts[0].index);
    } else if (texts.length > 1) {
      singles.push(...(await this.extractTextGroup(texts, results)));
    }
    for (const index of singles.sort((a, b) => a - b)) {
      const pdf = pdfs[index];
      if (pdf === undefined) {
        continue;
      }
      try {
        results[index] = await this.extract(pdf);
      } catch (error) {
        results[index] = toError(error);
      }
    }
    return results;
  }

  /**
   * Reads a group of text invoices in one request and returns the indexes that need a single retry.
   */
  private async extractTextGroup(
    texts: Array<{ index: number; text: string }>,
    results: Array<ExtractionResult | Error>,
  ): Promise<number[]> {
    this.requireKey();
    const retry: number[] = [];
    try {
      const messages = buildBatchTextMessages(texts.map((item) => item.text));
      const parsed = await this.requestParsed(
        this.textModels(),
        messages,
        aiBatchResponseSchema,
        completionBudget(texts.length),
      );
      for (const [position, item] of texts.entries()) {
        const document = parsed.documents.find((entry) => entry.index === position + 1);
        if (document === undefined) {
          retry.push(item.index);
          continue;
        }
        results[item.index] = this.buildResult(document.fields, document.evidence, true);
      }
    } catch (error) {
      if (error instanceof AiSchemaError) {
        return texts.map((item) => item.index);
      }
      for (const item of texts) {
        results[item.index] = toError(error);
      }
    }
    return retry;
  }

  /**
   * Cleans a parsed reply into a validated extraction result.
   */
  private buildResult(
    rawFields: AiExtractionResponse['fields'],
    rawEvidence: AiExtractionResponse['evidence'],
    hasTextLayer: boolean,
  ): ExtractionResult {
    const { fields, evidence } = cleanExtraction(rawFields, rawEvidence);
    return extractionResultSchema.parse({ fields, evidence, source: 'AI', hasTextLayer });
  }

  /**
   * Throws when no API key is configured.
   */
  private requireKey(): void {
    if (this.apiKey.trim() === '') {
      throw new AiRequestError('GROQ_API_KEY is not set', null);
    }
  }

  /**
   * Lists the text models to try in order: the main model, then the fallback if one is set.
   */
  private textModels(): string[] {
    return this.fallbackModel !== '' && this.fallbackModel !== this.textModel
      ? [this.textModel, this.fallbackModel]
      : [this.textModel];
  }

  /**
   * Tries each model in turn when one is rate limited, retrying once on a schema mismatch.
   */
  private async requestParsed<T>(
    models: string[],
    messages: ChatMessage[],
    schema: z.ZodType<T>,
    maxTokens: number,
  ): Promise<T> {
    let lastError: unknown = new AiRequestError('No model is configured', null);
    for (const model of models) {
      try {
        return await this.requestWithSchemaRetry(model, messages, schema, maxTokens);
      } catch (error) {
        lastError = error;
        if (!(error instanceof AiRequestError && error.status === 429)) {
          throw error;
        }
      }
    }
    throw lastError;
  }

  /**
   * Retries the model once when the reply does not match the schema.
   */
  private async requestWithSchemaRetry<T>(
    model: string,
    messages: ChatMessage[],
    schema: z.ZodType<T>,
    maxTokens: number,
  ): Promise<T> {
    let lastMessage = 'no reply received';
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const content = await this.requestCompletion(model, messages, maxTokens);
        const outcome = parseAiContent(content, schema);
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
  private async requestCompletion(
    model: string,
    messages: ChatMessage[],
    maxTokens: number,
  ): Promise<string | null> {
    const body = JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      ...(supportsReasoningEffort(model)
        ? { reasoning_effort: 'low', max_completion_tokens: maxTokens }
        : {}),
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
