export type EdgeOutcome =
  | 'Reject'
  | 'Hold'
  | 'Hold, fraud risk'
  | 'Passes'
  | 'Reject or hold'
  | 'Strictest wins'
  | 'Checked normally';

export interface EdgeCase {
  title: string;
  outcome: EdgeOutcome;
  situation: string;
  result: string;
  sample?: string;
}

export const EDGE_CASES: Array<{ group: string; cases: EdgeCase[] }> = [
  {
    group: 'The four to try first',
    cases: [
      {
        title: 'Disguised duplicate',
        outcome: 'Reject',
        situation: 'INV/45 arrives after INV-0045 was already approved.',
        result: 'Rejected. Both numbers are compared in one normalised form, INV45.',
        sample: 'Disguised duplicate',
      },
      {
        title: 'Split PO overrun',
        outcome: 'Hold',
        situation: 'One order is billed in parts and the next part goes past what is left.',
        result: 'Held. Shows the PO total, approved so far, tolerance, limit and excess.',
        sample: 'Split PO overrun',
      },
      {
        title: 'Changed bank account',
        outcome: 'Hold, fraud risk',
        situation: 'The account on the invoice differs from the vendor record.',
        result: 'Held as fraud risk. Call the number on file, never one from the invoice.',
        sample: 'Changed bank account',
      },
      {
        title: 'Scan with no invoice number',
        outcome: 'Hold',
        situation: 'An image-only PDF with a required detail missing.',
        result: 'Held. The number stays blank, other checks still run and an email is drafted.',
        sample: 'Scan, no invoice number',
      },
    ],
  },
  {
    group: 'Money and purchase orders',
    cases: [
      {
        title: 'More units than ordered, across invoices',
        outcome: 'Hold',
        situation: '70 shifts are already approved and 45 more are billed on an order for 100.',
        result: 'Held. Approved quantities count towards the order.',
        sample: 'Split PO overrun',
      },
      {
        title: 'Tax above the agreed rate',
        outcome: 'Hold',
        situation: 'The tax charged is higher than the rate built into the PO total.',
        result: 'Held, with one rupee allowed for rounding.',
      },
      {
        title: 'Exactly at the approval limit',
        outcome: 'Passes',
        situation: 'The total equals the approval limit.',
        result: 'This check passes. The limit itself is allowed.',
      },
      {
        title: 'One rupee above the limit',
        outcome: 'Hold',
        situation: 'The total is one rupee over the approval limit.',
        result: 'Held for a manager.',
      },
      {
        title: 'Two faults on one invoice',
        outcome: 'Strictest wins',
        situation: 'More than one thing is wrong at once.',
        result: 'Every failure is listed, and the strictest result wins.',
      },
    ],
  },
  {
    group: 'Repeats, wrong documents and failures',
    cases: [
      {
        title: 'Same file twice in one run',
        outcome: 'Reject',
        situation: 'One PDF is uploaded two times together.',
        result: 'The first is approved and the second is rejected as a duplicate.',
      },
      {
        title: 'Held invoice sent again',
        outcome: 'Hold',
        situation: 'An invoice still waiting for review is uploaded a second time.',
        result: 'Held as a possible duplicate.',
      },
      {
        title: 'Corrected copy',
        outcome: 'Checked normally',
        situation: 'A reviewer asked for a correction and the vendor sends the invoice again.',
        result: 'The earlier copy is ignored, so the corrected one is checked normally.',
      },
      {
        title: 'Not a payable invoice',
        outcome: 'Reject or hold',
        situation: 'A receipt or a proforma invoice is uploaded.',
        result: 'A receipt is rejected. A proforma is held.',
      },
      {
        title: 'Broken file',
        outcome: 'Hold',
        situation: 'One PDF in a run cannot be opened.',
        result: 'That file is held for a person and the rest of the run finishes.',
      },
      {
        title: 'AI does not answer',
        outcome: 'Hold',
        situation: 'The reading service times out.',
        result: 'It is retried, then held for manual review. Nothing is approved by default.',
      },
    ],
  },
];
