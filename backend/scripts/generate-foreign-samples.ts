import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { SavedExtractionFile } from '../src/schemas/extraction-file.schema';
import { sha256Hex } from '../src/utils/hash';
import { cleanExtraction } from '../src/utils/clean-extraction';
import { foreignSamples, type ForeignSample } from './foreign-sample-defs';

const samplesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'samples');

/**
 * Draws a simple text-only invoice page from a list of lines.
 */
async function buildPdf(sample: ForeignSample): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Courier);
  const bold = await doc.embedFont(StandardFonts.CourierBold);
  const page = doc.addPage([595, 842]);
  let y = 780;
  for (const line of sample.lines) {
    const size = line.size ?? 10;
    page.drawText(line.text, {
      x: 48,
      y,
      size,
      font: line.bold ? bold : regular,
      color: rgb(0.05, 0.05, 0.08),
    });
    y -= size + 8;
  }
  return doc.save();
}

/**
 * Generates the foreign-currency sample PDFs with their saved extractions.
 */
async function main(): Promise<void> {
  for (const sample of foreignSamples) {
    const pdf = Buffer.from(await buildPdf(sample));
    const { fields, evidence } = cleanExtraction(sample.raw, sample.evidence);
    const saved: SavedExtractionFile = {
      fileName: sample.fileName,
      sha256: sha256Hex(pdf),
      hasTextLayer: true,
      fields,
      evidence,
    };
    await writeFile(join(samplesDir, sample.fileName), pdf);
    await writeFile(
      join(samplesDir, `${sample.fileName.replace(/\.pdf$/, '')}.extraction.json`),
      `${JSON.stringify(saved, null, 2)}\n`,
    );
    console.log(`${sample.fileName} ${pdf.length} bytes`);
  }
}

await main();
