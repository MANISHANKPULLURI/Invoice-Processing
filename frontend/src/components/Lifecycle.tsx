const STEPS = [
  { title: 'Upload', text: 'Add invoice PDFs' },
  { title: 'Read', text: 'Get the text or images' },
  { title: 'Extract', text: 'AI reads the fields' },
  { title: 'Validate', text: 'Clean the values' },
  { title: 'Match', text: '15 rules check it' },
  { title: 'Decide', text: 'Approve, hold or reject' },
  { title: 'Review', text: 'A person handles holds' },
];

/**
 * Shows the seven stages an invoice goes through, from upload to review.
 */
export function Lifecycle() {
  return (
    <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
      {STEPS.map((step, index) => (
        <li key={step.title} className="rounded-lg border border-slate-200 bg-white p-3">
          <span
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-700 text-xs font-semibold text-white"
          >
            {index + 1}
          </span>
          <h3 className="mt-2 text-sm font-semibold text-slate-900">{step.title}</h3>
          <p className="text-xs text-slate-600">{step.text}</p>
        </li>
      ))}
    </ol>
  );
}
