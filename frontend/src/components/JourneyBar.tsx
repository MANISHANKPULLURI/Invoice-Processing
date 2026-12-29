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
            ? 'bg-brand-700 text-white'
            : state === 'done'
              ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-600/30 ring-inset'
              : 'bg-slate-100 text-slate-500';
        const body = (
          <>
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/25 text-xs font-bold">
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
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium hover:opacity-80 focus:ring-2 focus:ring-brand-600 focus:outline-none ${style}`}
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
