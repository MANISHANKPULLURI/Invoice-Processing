import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

interface Expectation {
  fileName: string;
  decision: 'APPROVE' | 'HOLD' | 'REJECT';
  failedCode: string | null;
}

interface InvoiceResult {
  fileName: string;
  status: string;
  decision: string | null;
  checks: Array<{ code: string; status: string }>;
}

interface BatchResult {
  progress: { total: number; decided: number };
  invoices: InvoiceResult[];
}

const EXPECTED: Expectation[] = [
  { fileName: '01-clean.pdf', decision: 'APPROVE', failedCode: null },
  { fileName: '02-scan-no-number.pdf', decision: 'HOLD', failedCode: 'MISSING_FIELD' },
  { fileName: '03-duplicate.pdf', decision: 'REJECT', failedCode: 'DUPLICATE' },
  { fileName: '04-split-po.pdf', decision: 'HOLD', failedCode: 'OVER_PO_LIMIT' },
  { fileName: '05-bank-change.pdf', decision: 'HOLD', failedCode: 'BANK_MISMATCH' },
];

const apiUrl = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const TIMEOUT_MS = 180000;

/**
 * Calls the API and returns the parsed JSON body or throws with the status.
 */
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, init);
  if (!response.ok) {
    throw new Error(`${init?.method ?? 'GET'} ${path} failed with ${response.status}`);
  }
  return (await response.json()) as T;
}

/**
 * Uploads the five required samples as one batch and returns the batch id.
 */
async function uploadSamples(): Promise<string> {
  const form = new FormData();
  form.append('submitterName', 'Smoke Test');
  form.append('submitterEmail', 'smoke@test.example');
  for (const item of EXPECTED) {
    const buffer = await readFile(join(import.meta.dir, '..', 'samples', item.fileName));
    form.append('files', new File([buffer], item.fileName, { type: 'application/pdf' }));
  }
  const result = await call<{ batchId: string }>('/api/batches', { method: 'POST', body: form });
  return result.batchId;
}

/**
 * Polls a batch until every invoice is decided or the time limit passes.
 */
async function waitForBatch(batchId: string): Promise<BatchResult> {
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    const batch = await call<BatchResult>(`/api/batches/${batchId}`);
    if (batch.progress.decided === batch.progress.total) {
      return batch;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error('Timed out waiting for the batch to finish.');
}

/**
 * Compares one invoice result with its expectation and returns a problem or null.
 */
function compare(expected: Expectation, batch: BatchResult): string | null {
  const invoice = batch.invoices.find((item) => item.fileName === expected.fileName);
  if (!invoice) {
    return `${expected.fileName}: missing from the batch`;
  }
  if (invoice.decision !== expected.decision) {
    return `${expected.fileName}: expected ${expected.decision}, got ${invoice.decision}`;
  }
  const failed = invoice.checks.filter((check) => check.status === 'FAIL').map((c) => c.code);
  if (expected.failedCode !== null && !failed.includes(expected.failedCode)) {
    return `${expected.fileName}: expected ${expected.failedCode} to fail, failed: ${failed.join(', ')}`;
  }
  return null;
}

/**
 * Runs the smoke test against the API and exits non-zero on any mismatch.
 */
async function main(): Promise<void> {
  const health = await call<{ status: string }>('/health');
  console.log(`health: ${health.status}`);
  await call<{ reset: boolean }>('/api/demo/reset', { method: 'POST' });
  const batch = await waitForBatch(await uploadSamples());
  const problems = EXPECTED.map((item) => compare(item, batch)).filter(
    (problem): problem is string => problem !== null,
  );
  for (const item of EXPECTED) {
    const result = batch.invoices.find((invoice) => invoice.fileName === item.fileName);
    console.log(`${item.fileName}: ${result?.decision ?? 'missing'}`);
  }
  if (problems.length > 0) {
    console.error(`FAILED\n${problems.join('\n')}`);
    process.exit(1);
  }
  console.log('PASSED: all five samples gave the expected result');
}

main().catch((error: unknown) => {
  console.error('Smoke test error:', error instanceof Error ? error.message : error);
  process.exit(1);
});
