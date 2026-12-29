import type { Invoice, Stage, StageStatus } from '../schemas/workflow.schema';

/**
 * Returns a copy of the invoice with one stage event appended.
 */
export function appendStage(
  invoice: Invoice,
  stage: Stage,
  status: StageStatus,
  message: string,
  at: string = new Date().toISOString(),
): Invoice {
  return {
    ...invoice,
    stages: [...invoice.stages, { stage, status, message, at }],
  };
}

/**
 * Returns a copy of the invoice with one audit event appended.
 */
export function appendAudit(
  invoice: Invoice,
  actor: string,
  action: string,
  detail: string,
  at: string = new Date().toISOString(),
): Invoice {
  return {
    ...invoice,
    audit: [...invoice.audit, { at, actor, action, detail }],
  };
}

/**
 * Shortens error text so it fits in stage and audit messages.
 */
export function shortError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Unknown error';
  return message.length > 300 ? `${message.slice(0, 297)}...` : message;
}
