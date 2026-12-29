import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256Hex } from '../src/utils/hash';
import { baseSamples, buildSavedExtraction } from './sample-defs';
import { buildInvoicePdf } from './sample-pdf';

const samplesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'samples');

/**
 * Generates the bundled sample PDFs and their saved extraction files.
 */
async function main(): Promise<void> {
  await mkdir(samplesDir, { recursive: true });
  for (const spec of baseSamples) {
    const bytes = await buildInvoicePdf(spec);
    const pdf = Buffer.from(bytes);
    const extraction = buildSavedExtraction(spec, sha256Hex(pdf));
    await writeFile(join(samplesDir, spec.fileName), pdf);
    const jsonName = `${spec.fileName.replace(/\.pdf$/, '')}.extraction.json`;
    await writeFile(join(samplesDir, jsonName), `${JSON.stringify(extraction, null, 2)}\n`);
    console.log(`${spec.fileName} ${pdf.length} bytes`);
  }
}

await main();
