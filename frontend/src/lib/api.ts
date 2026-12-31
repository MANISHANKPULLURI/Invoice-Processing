import type {
  BatchDetail,
  BatchSummary,
  DashboardSummary,
  Invoice,
  InvoicePage,
  ReviewPayload,
  ReviewQueue,
  Settings,
  SampleFile,
} from './types';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/**
 * Reads the error message from a failed API response.
 */
async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    if (typeof body.error === 'string') {
      return body.error;
    }
  } catch {
    return `Request failed with status ${response.status}.`;
  }
  return `Request failed with status ${response.status}.`;
}

/**
 * Sends a request to the backend and returns the parsed JSON body.
 */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new Error('Could not reach the server. Check that the backend is running.');
  }
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as T;
}

/**
 * Builds the URL of a batch's PDF report.
 */
export function reportUrl(batchId: string): string {
  return `${API_URL}/api/batches/${batchId}/report`;
}

/**
 * Builds the URL of an invoice's original PDF.
 */
export function pdfUrl(invoiceId: string, download = false): string {
  return `${API_URL}/api/invoices/${invoiceId}/pdf${download ? '?download=1' : ''}`;
}

/**
 * Uploads PDFs as one batch and returns the new batch id.
 */
export async function uploadBatch(
  files: File[],
  submitterName: string,
  submitterEmail: string,
  runName = '',
): Promise<string> {
  const form = new FormData();
  form.append('submitterName', submitterName);
  form.append('submitterEmail', submitterEmail);
  if (runName !== '') {
    form.append('runName', runName);
  }
  for (const file of files) {
    form.append('files', file, file.name);
  }
  const result = await request<{ batchId: string }>('/api/batches', {
    method: 'POST',
    body: form,
  });
  return result.batchId;
}

/**
 * Loads a batch with its invoices and progress.
 */
export function getBatch(batchId: string): Promise<BatchDetail> {
  return request<BatchDetail>(`/api/batches/${batchId}`);
}

/**
 * Loads one invoice with checks, evidence and audit history.
 */
export function getInvoice(invoiceId: string): Promise<Invoice> {
  return request<Invoice>(`/api/invoices/${invoiceId}`);
}

/**
 * Lists past runs, newest first.
 */
export async function listBatches(): Promise<BatchSummary[]> {
  const result = await request<{ items: BatchSummary[] }>('/api/batches');
  return result.items;
}

export interface DashboardFilters {
  decision?: string;
  currency?: string;
  batchIds?: string[];
}

/**
 * Loads the dashboard counts across all uploaded invoices, or for one run when a run id is given, with optional insight filters.
 */
export function getDashboard(
  batchId: string | null = null,
  filters: DashboardFilters = {},
): Promise<DashboardSummary> {
  const params = new URLSearchParams();
  if (batchId !== null) {
    params.set('batchId', batchId);
  } else if (filters.batchIds && filters.batchIds.length > 0) {
    params.set('batchIds', filters.batchIds.join(','));
  }
  if (filters.decision) {
    params.set('decision', filters.decision);
  }
  if (filters.currency) {
    params.set('currency', filters.currency);
  }
  const query = params.size === 0 ? '' : `?${params.toString()}`;
  return request<DashboardSummary>(`/api/dashboard${query}`);
}

export interface InvoiceFilters {
  search: string;
  decision: string;
  batchIds: string[];
}

/**
 * Loads one page of uploaded invoices matching the search text and decision filter.
 */
export function listInvoices(
  filters: InvoiceFilters,
  page: number,
  pageSize = 20,
): Promise<InvoicePage> {
  const query = new URLSearchParams({
    uploaded: 'true',
    page: String(page),
    pageSize: String(pageSize),
  });
  if (filters.search.trim() !== '') {
    query.set('search', filters.search.trim());
  }
  if (filters.decision !== '') {
    query.set('decision', filters.decision);
  }
  if (filters.batchIds.length > 0) {
    query.set('batchIds', filters.batchIds.join(','));
  }
  return request<InvoicePage>(`/api/invoices?${query.toString()}`);
}

/**
 * Loads the invoices waiting for a person, fraud holds first and then the oldest.
 */
export function getReviewQueue(): Promise<ReviewQueue> {
  return request<ReviewQueue>('/api/review-queue');
}

/**
 * Records a reviewer's decision on a held invoice.
 */
export async function submitReview(invoiceId: string, payload: ReviewPayload): Promise<void> {
  await request<{ accepted: boolean }>(`/api/invoices/${invoiceId}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

/**
 * Runs the extraction and the checks again for one invoice.
 */
export async function rerunInvoice(invoiceId: string): Promise<void> {
  await request<{ accepted: boolean }>(`/api/invoices/${invoiceId}/rerun`, { method: 'POST' });
}

/**
 * Loads the tolerance and approval limit settings.
 */
export function getSettings(): Promise<Settings> {
  return request<Settings>('/api/settings');
}

/**
 * Saves new tolerance and approval limit settings.
 */
export function saveSettings(settings: Settings): Promise<Settings> {
  return request<Settings>('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
}

/**
 * Clears every upload and restores the seeded vendors, purchase orders and history.
 */
export async function resetDemo(): Promise<void> {
  await request<unknown>('/api/demo/reset', { method: 'POST' });
}

/**
 * Lists the bundled sample PDFs.
 */
export async function listSamples(): Promise<SampleFile[]> {
  const result = await request<{ items: SampleFile[] }>('/api/samples');
  return result.items;
}

/**
 * Downloads a bundled sample PDF as a File ready to upload.
 */
export async function fetchSampleFile(fileName: string): Promise<File> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/samples/${fileName}`);
  } catch {
    throw new Error('Could not reach the server. Check that the backend is running.');
  }
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return new File([await response.blob()], fileName, { type: 'application/pdf' });
}

/**
 * Starts a run of the first 10 or 20 sample invoices, read on the server.
 */
export async function runSamples(
  count: 10 | 20,
  submitterName: string,
  submitterEmail: string,
): Promise<string> {
  const result = await request<{ batchId: string }>('/api/samples/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count, submitterName, submitterEmail }),
  });
  return result.batchId;
}
