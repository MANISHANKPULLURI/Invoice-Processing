import { z } from 'zod';

export const checkStatusSchema = z.enum(['PASS', 'FAIL', 'SKIPPED']);
export type CheckStatus = z.infer<typeof checkStatusSchema>;

export const findingSeveritySchema = z.enum(['HOLD', 'FRAUD', 'REJECT']);
export type FindingSeverity = z.infer<typeof findingSeveritySchema>;

export const checkResultSchema = z
  .object({
    code: z.string().min(1),
    status: checkStatusSchema,
    severity: findingSeveritySchema.nullable(),
    message: z.string().trim().min(1),
    invoiceValue: z.string().nullable(),
    expectedValue: z.string().nullable(),
    nextAction: z.string().nullable(),
  })
  .superRefine((result, context) => {
    if (result.status === 'FAIL' && result.severity === null) {
      context.addIssue({
        code: 'custom',
        message: 'A failed check needs a severity',
        path: ['severity'],
      });
    }
    if (result.status === 'FAIL' && !result.nextAction) {
      context.addIssue({
        code: 'custom',
        message: 'A failed check needs a next action',
        path: ['nextAction'],
      });
    }
    if (result.status !== 'FAIL' && result.severity !== null) {
      context.addIssue({
        code: 'custom',
        message: 'Only a failed check has a severity',
        path: ['severity'],
      });
    }
  });
export type CheckResult = z.infer<typeof checkResultSchema>;

export const outcomeSchema = z.enum(['APPROVE', 'HOLD', 'REJECT', 'CORRECTION_REQUESTED']);
export type Outcome = z.infer<typeof outcomeSchema>;
