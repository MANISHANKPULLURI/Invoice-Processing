import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { simulateSpecs, specs } from './generate-batch';

const QUICK_MIX = [
  '01-nos-401.pdf',
  '02-scan.pdf',
  '09-nos-401.pdf',
  '10-kav-501.pdf',
  '15-kav-506.pdf',
  '19-kav-511.pdf',
  '25-inv-0045.pdf',
  '38-sit-801.pdf',
  '43-sit-806.pdf',
  '50-unk-900.pdf',
];

const FULL_MIX = [
  '01-nos-401.pdf',
  '02-scan.pdf',
  '03-nos-402.pdf',
  '04-nos-403.pdf',
  '07-nos-406.pdf',
  '09-nos-401.pdf',
  '10-kav-501.pdf',
  '11-kav-502.pdf',
  '12-kav-503.pdf',
  '14-kav-505.pdf',
  '15-kav-506.pdf',
  '19-kav-511.pdf',
  '20-orn-601.pdf',
  '21-orn-602.pdf',
  '22-orn-603.pdf',
  '25-inv-0045.pdf',
  '27-dfc-701.pdf',
  '38-sit-801.pdf',
  '43-sit-806.pdf',
  '50-unk-900.pdf',
];

const outputPath = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'samples',
  'batch-50',
  'bulk-sets.json',
);

/**
 * Simulates one curated set through the rules engine, keeping the original processing order.
 */
async function simulateSet(names: string[]) {
  const subset = names.map((name) => {
    const spec = specs.find((item) => item.fileName === name);
    if (!spec) {
      throw new Error(`Unknown sample ${name}`);
    }
    return spec;
  });
  return simulateSpecs(subset);
}

/**
 * Builds the curated bulk sample sets and prints what each one covers.
 */
async function main(): Promise<void> {
  const sets: Record<string, unknown> = {};
  for (const [size, names] of [
    ['10', QUICK_MIX],
    ['20', FULL_MIX],
  ] as const) {
    const entries = await simulateSet(names);
    const types = new Set(
      entries.map(
        (entry) => `${entry.expectedDecision}:${[...entry.expectedFailedChecks].sort().join('+')}`,
      ),
    );
    const vendors = new Set(entries.map((entry) => entry.vendorName));
    console.log(
      `Set ${size}: ${entries.length} files, ${types.size} outcome types, ${vendors.size} vendors`,
    );
    for (const entry of entries) {
      console.log(
        `  ${entry.fileName.padEnd(18)} ${entry.expectedDecision.padEnd(8)} ${entry.expectedFailedChecks.join('+')}`,
      );
    }
    sets[size] = { files: entries };
  }
  await writeFile(outputPath, `${JSON.stringify({ sets }, null, 2)}\n`);
}

await main();
