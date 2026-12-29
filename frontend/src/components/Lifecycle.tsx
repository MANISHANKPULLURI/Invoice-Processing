const STEPS = [
  {
    title: 'Upload',
    text: 'Drop one or many vendor invoice PDFs. Up to 50 files in a batch.',
  },
  {
    title: 'Read',
    text: 'The text in each PDF is read. A scanned invoice with no text is turned into page images.',
  },
  {
    title: 'Extract',
    text: 'AI pulls out the vendor, GSTIN, invoice number, date, PO, items, tax, total and bank details, with the exact words it read. The AI never decides.',
  },
  {
    title: 'Validate',
    text: 'Code cleans every value: amounts become whole paise, dates a standard form, GSTIN and IFSC tidied.',
  },
  {
    title: 'Match',
    text: '15 rules compare the invoice with approved vendors, purchase orders, past invoices and limits.',
  },
  {
    title: 'Decide',
    text: 'The strictest result wins: approve, hold or reject, with plain reasons for each failed check.',
  },
  {
    title: 'Review',
    text: 'A person handles anything on hold: approve with a note, reject, or ask the vendor for a correction.',
  },
];

/**
 * Shows the seven stages an invoice goes through, from upload to review.
 */
export function Lifecycle() {
  return (
    <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {STEPS.map((step, index) => (
        <li key={step.title} className="relative rounded-xl border border-slate-200 bg-white p-4">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-700 text-sm font-semibold text-white"
          >
            {index + 1}
          </span>
          <h3 className="mt-3 text-base font-semibold text-slate-900">{step.title}</h3>
          <p className="mt-1 text-sm text-slate-600">{step.text}</p>
        </li>
      ))}
    </ol>
  );
}
