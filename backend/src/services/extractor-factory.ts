import { join } from 'node:path';
import { env } from '../config/env';
import type { InvoiceExtractor } from '../interfaces/invoice-extractor';
import { GroqExtractor } from './groq-extractor';
import { SavedExtractionFallbackExtractor, loadSavedExtractions } from './saved-extractions';

/**
 * Builds the production extractor: Groq first, saved extraction fallback for bundled samples.
 */
export async function createProductionExtractor(
  samplesDir = join(process.cwd(), 'samples'),
): Promise<InvoiceExtractor> {
  const saved = await loadSavedExtractions(samplesDir);
  const groq = new GroqExtractor({
    apiKey: env.GROQ_API_KEY,
    textModel: env.GROQ_MODEL,
    visionModel: env.GROQ_VISION_MODEL,
  });
  return new SavedExtractionFallbackExtractor(groq, saved);
}
