import { aboveApprovalLimitCheck } from './above-approval-limit.check';
import { arithmeticCheck } from './arithmetic.check';
import { bankMismatchCheck } from './bank-mismatch.check';
import { chargeNotAllowedCheck } from './charge-not-allowed.check';
import type { Check, CheckContext } from './check';
import { combineDecision, type DecisionResult } from './decide';
import { docNotInvoiceCheck } from './doc-not-invoice.check';
import { docReceiptCheck } from './doc-receipt.check';
import { duplicateCheck } from './duplicate.check';
import { invalidValueCheck } from './invalid-value.check';
import { itemMismatchCheck } from './item-mismatch.check';
import { missingFieldCheck } from './missing-field.check';
import { overPoLimitCheck } from './over-po-limit.check';
import { poInvalidCheck } from './po-invalid.check';
import { possibleDuplicateCheck } from './possible-duplicate.check';
import { textMismatchCheck } from './text-mismatch.check';
import { unknownVendorCheck } from './unknown-vendor.check';

export const CHECKS: Check[] = [
  docReceiptCheck,
  docNotInvoiceCheck,
  missingFieldCheck,
  textMismatchCheck,
  invalidValueCheck,
  arithmeticCheck,
  unknownVendorCheck,
  bankMismatchCheck,
  duplicateCheck,
  possibleDuplicateCheck,
  poInvalidCheck,
  itemMismatchCheck,
  chargeNotAllowedCheck,
  overPoLimitCheck,
  aboveApprovalLimitCheck,
];

/**
 * Runs the full rules engine and returns the decision with every check result.
 */
export function runDecision(context: CheckContext): DecisionResult {
  return combineDecision(context, CHECKS);
}

export type { Check, CheckContext } from './check';
export type { DecisionResult } from './decide';
