import { Icon } from './Icon';

const STEPS = [
  {
    title: 'Upload',
    actor: 'You',
    detail: 'Add one invoice or up to 50 PDFs. Text and scanned files both work.',
  },
  {
    title: 'Read',
    actor: 'The app',
    detail: 'The app reads each PDF. A scan is turned into an image first.',
  },
  {
    title: 'Extract',
    actor: 'AI',
    detail: 'AI copies the fields from the PDF. It never makes the decision.',
  },
  {
    title: 'Validate',
    actor: 'The app',
    detail: 'Amounts, dates, GSTIN and IFSC are cleaned into one standard form.',
  },
  {
    title: 'Match',
    actor: 'The app',
    detail: '15 fixed rules compare it with vendors, POs, past invoices and limits.',
  },
  {
    title: 'Decide',
    actor: 'The app',
    detail: 'The strictest result wins, with a plain reason for each failed check.',
  },
  {
    title: 'Review',
    actor: 'A person',
    detail: 'A person handles every hold: approve, reject or ask the vendor.',
  },
];

const W = 720;
const H = 640;
const DX = 60;
const DY = 80;
const RISE = 33;
const HEIGHT = 47;
const START_X = 60;
const START_Y = 96;

/**
 * Returns the top-left corner of the riser for a step.
 */
function corner(index: number): { x: number; y: number } {
  return { x: START_X + DX * index, y: START_Y + DY * index };
}

/**
 * Turns a list of points into an SVG polygon attribute.
 */
function points(list: Array<[number, number]>): string {
  return list.map(([x, y]) => `${x},${y}`).join(' ');
}

/**
 * Draws the staircase: a dark mass, light treads and accent risers, with the invoice on the top step.
 */
function StairShape() {
  const steps = STEPS.map((_, index) => corner(index));
  const first = steps[0] ?? { x: START_X, y: START_Y };
  const edge: Array<[number, number]> = steps.flatMap(({ x, y }) => [
    [x, y],
    [x, y + HEIGHT],
  ]);
  const last = steps[steps.length - 1] ?? first;
  const mass: Array<[number, number]> = [
    [first.x - DX, first.y - RISE],
    ...edge,
    [first.x - DX, last.y + HEIGHT],
  ];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
      <polygon
        points={points([
          [first.x - DX, first.y - RISE],
          [first.x, first.y - 2 * RISE],
          [first.x + DX, first.y - RISE],
          [first.x, first.y],
        ])}
        style={{ fill: 'var(--color-surface)', stroke: 'var(--color-slate-300)' }}
      />
      {steps.slice(0, -1).map(({ x, y }, index) => (
        <polygon
          key={`tread-${index}`}
          points={points([
            [x, y + HEIGHT],
            [x + DX, y + HEIGHT - RISE],
            [x + 2 * DX, y + DY - RISE],
            [x + DX, y + DY],
          ])}
          style={{ fill: 'var(--color-surface)', stroke: 'var(--color-slate-300)' }}
        />
      ))}
      <polygon points={points(mass)} style={{ fill: 'var(--color-accent-400)' }} />
      {steps.map(({ x, y }, index) => (
        <polygon
          key={`riser-${index}`}
          points={points([
            [x, y],
            [x + DX, y - RISE],
            [x + DX, y - RISE + HEIGHT],
            [x, y + HEIGHT],
          ])}
          style={{ fill: 'var(--color-stair)' }}
        />
      ))}
    </svg>
  );
}

/**
 * Places one numbered label to the right of its step.
 */
function StairLabel({ index }: { index: number }) {
  const step = STEPS[index];
  const { x, y } = corner(index);
  if (!step) {
    return null;
  }
  const left = x + DX + 16;
  const top = y - RISE - 26;
  return (
    <div
      className="absolute flex items-start gap-3"
      style={{ left: `${(left / W) * 100}%`, top: `${(top / H) * 100}%`, width: '16rem' }}
    >
      <span className="tabular flex shrink-0 items-center gap-2 text-base font-semibold text-slate-900">
        <span aria-hidden="true" className="h-px w-12 bg-slate-400" />
        {String(index + 1).padStart(2, '0')}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-accent-700">
          {step.title} <span className="font-normal text-slate-500">{step.actor}</span>
        </p>
        <p className="short:hidden text-xs leading-snug text-slate-600">{step.detail}</p>
      </div>
    </div>
  );
}

/**
 * Lists the seven steps in a plain numbered list for narrow screens.
 */
function StepList() {
  return (
    <ol className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-surface lg:hidden">
      {STEPS.map((step, index) => (
        <li key={step.title} className="flex gap-4 px-4 py-3">
          <span className="tabular w-6 shrink-0 text-base font-semibold text-slate-400">
            {String(index + 1).padStart(2, '0')}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">
              {step.title} <span className="font-normal text-slate-500">{step.actor}</span>
            </p>
            <p className="text-sm text-slate-600">{step.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * Shows how an invoice moves: a staircase on wide screens, a list on narrow ones.
 */
export function HowItWorks() {
  return (
    <>
      <StepList />
      <div
        className="relative hidden h-full max-h-[39rem] lg:block"
        style={{ aspectRatio: `${W} / ${H}` }}
      >
        <StairShape />
        <span
          className="absolute text-slate-900"
          style={{
            left: `${((START_X - 18) / W) * 100}%`,
            top: `${((START_Y - RISE - 46) / H) * 100}%`,
          }}
        >
          <Icon name="file" className="h-9 w-9" />
        </span>
        {STEPS.map((step, index) => (
          <StairLabel key={step.title} index={index} />
        ))}
      </div>
    </>
  );
}
