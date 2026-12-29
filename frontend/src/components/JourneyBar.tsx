import Link from 'next/link';
import { Icon } from './Icon';

const STEPS = ['Learn', 'Upload', 'Run', 'Result'];

/**
 * Shows the four screens in order and where you are, linking to the ones you can reach.
 */
export function JourneyBar({ current, links }: { current: number; links: Array<string | null> }) {
  return (
    <ol
      aria-label="Where you are"
      className="flex flex-wrap items-center gap-x-1.5 gap-y-2 text-sm"
    >
      {STEPS.map((step, index) => {
        const href = links[index] ?? null;
        const state = index === current ? 'current' : index < current ? 'done' : 'todo';
        const style =
          state === 'current'
            ? 'bg-ink text-on-ink'
            : state === 'done'
              ? 'bg-surface text-slate-700 ring-1 ring-slate-300 ring-inset'
              : 'bg-transparent text-slate-400';
        const body = (
          <>
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold ${
                state === 'current' ? 'bg-accent-500 text-slate-900' : 'bg-slate-200 text-slate-600'
              }`}
            >
              {state === 'done' ? <Icon name="check" className="h-3 w-3" /> : index + 1}
            </span>
            {step}
          </>
        );
        return (
          <li key={step} className="flex items-center gap-1.5">
            {href && state !== 'current' ? (
              <Link
                href={href}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium hover:bg-slate-100 focus:ring-2 focus:ring-accent-500 focus:outline-none ${style}`}
              >
                {body}
              </Link>
            ) : (
              <span
                aria-current={state === 'current' ? 'step' : undefined}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ${style}`}
              >
                {body}
              </span>
            )}
            {index < STEPS.length - 1 ? (
              <span aria-hidden="true" className="text-slate-300">
                /
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
