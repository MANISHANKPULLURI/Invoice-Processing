'use client';

import { useEffect, useState } from 'react';
import { InvoiceMark } from './InvoiceMark';

const STAGES = [
  {
    title: 'Upload',
    color: 'var(--stage-1)',
    actor: 'You',
    detail: 'Drop in one invoice or a batch of up to 50 PDFs. Text PDFs and scans both work.',
  },
  {
    title: 'Read',
    color: 'var(--stage-2)',
    actor: 'The app',
    detail: 'The app reads each PDF. A scan with no text is turned into an image first.',
  },
  {
    title: 'Extract',
    color: 'var(--stage-3)',
    actor: 'AI',
    detail:
      'AI copies the vendor, number, PO, items, tax, total and bank details, with the words it saw. It never decides.',
  },
  {
    title: 'Validate',
    color: 'var(--stage-4)',
    actor: 'The app',
    detail: 'Amounts become exact paise, dates get one standard form, GSTIN and IFSC are tidied.',
  },
  {
    title: 'Match',
    color: 'var(--stage-5)',
    actor: 'The app',
    detail:
      '15 fixed rules compare it with approved vendors, purchase orders, past invoices and limits.',
  },
  {
    title: 'Decide',
    color: 'var(--stage-6)',
    actor: 'The app',
    detail:
      'The strictest result wins: approve, hold or reject, with a plain reason for each failed check.',
  },
  {
    title: 'Review',
    color: 'var(--stage-7)',
    actor: 'A person',
    detail:
      'A person handles every hold: approve with a note, reject, or ask the vendor to fix it.',
  },
];

const AUTOPLAY_MS = 3000;
const CX = 330;
const CY = 215;
const RADIUS = 142;
const STROKE = 34;
const SPAN = 56;
const FIRST_CENTER = 198;
const STEP = 72;

/**
 * Converts degrees to radians.
 */
function rad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Returns the point on the ring at an angle and radius offset.
 */
function onRing(angle: number, offset = 0): { x: number; y: number } {
  return {
    x: CX + (RADIUS + offset) * Math.cos(rad(angle)),
    y: CY + (RADIUS + offset) * Math.sin(rad(angle)),
  };
}

/**
 * Builds the SVG path of one ring arc between two angles.
 */
function arcPath(from: number, to: number): string {
  const start = onRing(from);
  const end = onRing(to);
  return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} A ${RADIUS} ${RADIUS} 0 0 1 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
}

/**
 * Builds the small arrow head just past the clockwise end of a ring arc.
 */
function arrowPoints(angle: number): string {
  const wide = STROKE / 2 + 5;
  const end = onRing(angle);
  const tangent = { x: -Math.sin(rad(angle)), y: Math.cos(rad(angle)) };
  const outer = onRing(angle, wide);
  const inner = onRing(angle, -wide);
  const tip = { x: end.x + tangent.x * 17, y: end.y + tangent.y * 17 };
  return [outer, tip, inner]
    .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(' ');
}

/**
 * Shows the seven stages of an invoice as a ring with an invoice in the middle and one stage explained.
 */
export function Lifecycle() {
  const [active, setActive] = useState(0);
  const [autoplay, setAutoplay] = useState(true);

  useEffect(() => {
    if (!autoplay || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = setInterval(
      () => setActive((current) => (current + 1) % STAGES.length),
      AUTOPLAY_MS,
    );
    return () => clearInterval(timer);
  }, [autoplay]);

  /**
   * Shows a stage and stops the automatic tour once the visitor takes over.
   */
  function choose(index: number): void {
    setAutoplay(false);
    setActive(index);
  }

  const current = STAGES[active] ?? STAGES[0];
  const ringStages = STAGES.slice(2);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <div className="min-h-0 flex-1">
        <svg viewBox="0 0 560 450" className="mx-auto h-full w-full" role="presentation">
          <circle
            cx={CX}
            cy={CY}
            r={RADIUS + STROKE / 2 + 26}
            fill="none"
            strokeWidth="18"
            className="stroke-slate-200"
          />
          <circle
            cx={CX}
            cy={CY}
            r={RADIUS - STROKE / 2 - 16}
            strokeWidth="6"
            className="fill-surface stroke-slate-200"
          />

          <g onMouseEnter={() => choose(0)} onClick={() => choose(0)} className="cursor-pointer">
            <path
              d="M 8 392 L 98 392"
              fill="none"
              strokeWidth={STROKE}
              pathLength={1}
              className="ring-seg"
              data-active={active === 0}
              style={{ '--i': 0, stroke: STAGES[0]?.color } as React.CSSProperties}
            />
            <polygon
              points="94,370 124,392 94,414"
              className="ring-arrow"
              style={{ '--i': 0, fill: STAGES[0]?.color } as React.CSSProperties}
            />
            <text
              x="52"
              y="392"
              textAnchor="middle"
              dominantBaseline="central"
              style={{ fill: 'var(--stage-text-1)' }}
              fontSize="26"
              fontWeight="700"
            >
              1
            </text>
          </g>

          <g onMouseEnter={() => choose(1)} onClick={() => choose(1)} className="cursor-pointer">
            <path
              d="M 120 392 C 175 392, 198 335, 194 258"
              fill="none"
              strokeWidth={STROKE}
              pathLength={1}
              className="ring-seg"
              data-active={active === 1}
              style={{ '--i': 1, stroke: STAGES[1]?.color } as React.CSSProperties}
            />
            <text
              x="166"
              y="362"
              textAnchor="middle"
              dominantBaseline="central"
              style={{ fill: 'var(--stage-text-2)' }}
              fontSize="26"
              fontWeight="700"
            >
              2
            </text>
          </g>

          {ringStages.map((stage, position) => {
            const index = position + 2;
            const center = FIRST_CENTER + STEP * position;
            const label = onRing(center);
            return (
              <g
                key={stage.title}
                onMouseEnter={() => choose(index)}
                onClick={() => choose(index)}
                className={`cursor-pointer ${active === index ? 'ring-glow' : ''}`}
              >
                <path
                  d={arcPath(center - SPAN / 2, center + SPAN / 2)}
                  fill="none"
                  strokeWidth={STROKE}
                  pathLength={1}
                  className="ring-seg"
                  data-active={active === index}
                  style={{ '--i': index, stroke: stage.color } as React.CSSProperties}
                />
                {index < STAGES.length - 1 ? (
                  <polygon
                    points={arrowPoints(center + SPAN / 2)}
                    className="ring-arrow"
                    data-active={active === index}
                    style={{ '--i': index, fill: stage.color } as React.CSSProperties}
                  />
                ) : null}
                <text
                  x={label.x}
                  y={label.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ fill: `var(--stage-text-${index + 1})` }}
                  fontSize="26"
                  fontWeight="700"
                >
                  {index + 1}
                </text>
              </g>
            );
          })}

          <foreignObject
            x={CX - 80}
            y={CY - 98}
            width="160"
            height="196"
            className="pointer-events-none"
          >
            <div className="flex h-full flex-col items-center justify-center text-center">
              <InvoiceMark
                color={current?.color ?? 'var(--stage-7)'}
                className="h-[88px] w-[70px]"
              />
              <span className="mt-1 text-[13px] text-slate-500">
                Step {active + 1} of {STAGES.length}
              </span>
              <span className="text-[20px] leading-tight font-semibold text-slate-900">
                {current?.title}
              </span>
            </div>
          </foreignObject>
        </svg>
      </div>

      <ul aria-label="Stages" className="flex shrink-0 justify-center gap-2">
        {STAGES.map((stage, index) => (
          <li key={stage.title}>
            <button
              type="button"
              aria-pressed={active === index}
              aria-label={`${stage.title}: ${stage.detail}`}
              onClick={() => choose(index)}
              onFocus={() => choose(index)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold transition-transform duration-200 focus:ring-2 focus:ring-accent-500 focus:ring-offset-2 focus:outline-none"
              style={{
                backgroundColor: stage.color,
                color: `var(--stage-text-${index + 1})`,
                opacity: active === index ? 1 : 0.45,
                transform: active === index ? 'scale(1.15)' : 'scale(1)',
              }}
            >
              {index + 1}
            </button>
          </li>
        ))}
      </ul>

      <section
        aria-live="polite"
        className="mx-auto w-full max-w-md shrink-0 rounded-xl border border-slate-200 bg-surface p-4 text-center"
        style={{ borderTopColor: current?.color, borderTopWidth: 4, minHeight: '6.5rem' }}
      >
        <p className="text-sm font-semibold text-slate-900">
          {current?.title}
          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
            Done by {current?.actor}
          </span>
        </p>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">{current?.detail}</p>
      </section>
    </div>
  );
}
