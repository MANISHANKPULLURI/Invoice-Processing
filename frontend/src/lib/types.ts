export type Stage = 'READ' | 'EXTRACT' | 'VALIDATE' | 'MATCH' | 'DECIDE';
export type StageStatus = 'PENDING' | 'RUNNING' | 'PASSED' | 'FAILED' | 'SKIPPED';
export type ProcessingStatus = 'QUEUED' | 'EXTRACTING' | 'EXTRACTED' | 'DECIDING' | 'DECIDED';
export type Outcome = 'APPROVE' | 'HOLD' | 'REJECT' | 'CORRECTION_REQUESTED';
export type CheckStatus = 'PASS' | 'FAIL' | 'SKIPPED';
export type Severity = 'HOLD' | 'FRAUD' | 'REJECT';

export interface StageEvent {
  stage: Stage;
  status: StageStatus;
  message: string;
  at: string;
}

export interface CheckResult {
  code: string;
  status: CheckStatus;
  severity: Severity | null;
  message: string;
  invoiceValue: string | null;
  expectedValue: string | null;
  nextAction: string | null;
}

export interface LineItem {
  description: string | null;
  quantity: number | null;
  unitRate: number | null;
  amount: number | null;
}

export interface InvoiceFields {
  documentType: string;
  vendorName: string | null;
  gstin: string | null;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  poNumber: string | null;
  lineItems: LineItem[];
  subtotal: number | null;
  delivery: number | null;
  packing: number | null;
  otherCharges: number | null;
  discount: number | null;
  tax: number | null;
  total: number | null;
  currency: string | null;
  bankAccount: string | null;
  ifsc: string | null;
}

export interface ReviewRecord {
  action: string;
  reviewerName: string;
  note: string;
  verifiedByPhone: boolean;
  override: boolean;
  at: string;
}

export interface AuditEvent {
  at: string;
  actor: string;
  action: string;
  detail: string;
}

export interface Invoice {
  id: string;
  batchId: string;
  fileName: string;
  fileSizeBytes: number;
  sequence: number;
  submitterName: string;
  submitterEmail: string;
  createdAt: string;
  status: ProcessingStatus;
  decision: Outcome | null;
  reason: string | null;
  nextAction: string | null;
  fields: InvoiceFields | null;
  evidence: Record<string, string> | null;
  extractionSource: 'AI' | 'SAVED' | null;
  hasTextLayer: boolean | null;
  stages: StageEvent[];
  checks: CheckResult[];
  reviews: ReviewRecord[];
  audit: AuditEvent[];
  vendorContact?: VendorContact | null;
}

export interface VendorContact {
  name: string;
  email: string;
  phone: string;
}

export interface BatchProgress {
  total: number;
  decided: number;
  processing: number;
  queued: number;
  percentComplete: number;
}

export interface BatchDetail {
  id: string;
  name?: string | null;
  submitterName: string;
  submitterEmail: string;
  createdAt: string;
  totalBytes: number;
  invoiceIds: string[];
  invoices: Invoice[];
  progress: BatchProgress;
}

export interface BatchSummary {
  id: string;
  name?: string | null;
  submitterName: string;
  submitterEmail: string;
  createdAt: string;
  totalInvoices: number;
  decided: number;
  pending: number;
  approved: number;
  held: number;
  rejected: number;
  correctionRequested: number;
  amountsOnHold: MoneyTotal[];
  complete: boolean;
}

export interface MoneyTotal {
  currency: string;
  amount: number;
}

export interface DashboardSummary {
  totalInvoices: number;
  pending: number;
  byDecision: Record<Outcome, number>;
  amountsOnHold: MoneyTotal[];
  fraudHolds: number;
  batches: number;
  findings: Array<{ code: string; invoices: number; amounts: MoneyTotal[] }>;
  vendorsAtRisk: Array<{ vendor: string; invoices: number; amounts: MoneyTotal[] }>;
  currencies: string[];
}

export interface InvoicePage {
  items: Invoice[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ReviewQueueItem {
  id: string;
  batchId: string;
  fileName: string;
  invoiceNumber: string | null;
  vendorName: string | null;
  total: number | null;
  currency: string | null;
  createdAt: string;
  reason: string | null;
  nextAction: string | null;
  fraud: boolean;
  failedCodes: string[];
}

export interface ReviewQueue {
  items: ReviewQueueItem[];
  total: number;
  fraud: number;
}

export type ReviewActionName = 'APPROVE' | 'REJECT' | 'REQUEST_CORRECTION';

export interface ReviewPayload {
  action: ReviewActionName;
  reviewerName: string;
  note: string;
  verifiedByPhone: boolean;
}

export interface Settings {
  tolerancePercent: number;
  toleranceCapPaise: number;
  approvalLimitPaise: number;
}

export interface SampleFile {
  fileName: string;
  sizeBytes: number;
}
