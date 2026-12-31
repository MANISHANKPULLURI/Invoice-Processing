import { CHECK_INFO } from '../lib/labels';
import type { DashboardSummary } from '../lib/types';

type Finding = DashboardSummary['findings'][number];

const COLORS = [
  '#2563eb',
  '#0ea5e9',
  '#14b8a6',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#22c55e',
  '#64748b',
  '#ec4899',
  '#a16207',
];

/**
 * Returns the short title of a rule code for chart labels.
 */
function ruleTitle(code: string): string {
  return CHECK_INFO[code]?.finding ?? code;
}

/**
 * Builds the SVG path of one pie slice between two angles in radians.
 */
function slicePath(start: number, end: number): string {
  const radius = 80;
  const x1 = 100 + radius * Math.cos(start);
  const y1 = 100 + radius * Math.sin(start);
  const x2 = 100 + radius * Math.cos(end);
  const y2 = 100 + radius * Math.sin(end);
  const large = end - start > Math.PI ? 1 : 0;
  return `M100,100 L${x1.toFixed(2)},${y1.toFixed(2)} A${radius},${radius} 0 ${large} 1 ${x2.toFixed(2)},${y2.toFixed(2)} Z`;
}

/**
 * Shows the share of findings held or rejected by each rule as a pie chart with a legend.
 */
export function FindingPieChart({ findings }: { findings: Finding[] }) {
  const total = findings.reduce((sum, finding) => sum + finding.invoices, 0);
  const sweepOf = (finding: Finding): number =>
    total === 0 ? 0 : (finding.invoices / total) * Math.PI * 2;
  const slices = findings.map((finding, index) => {
    const start =
      -Math.PI / 2 + findings.slice(0, index).reduce((sum, item) => sum + sweepOf(item), 0);
    const path = slicePath(start, start + sweepOf(finding));
    return { finding, path, color: COLORS[index % COLORS.length] };
  });
  const label = findings
    .map((finding) => `${ruleTitle(finding.code)}: ${finding.invoices}`)
    .join(', ');
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg
        role="img"
        aria-label={`Pie chart of findings by rule. ${label}`}
        viewBox="0 0 200 200"
        className="h-40 w-40 shrink-0"
      >
        {slices.length === 1 ? (
          <circle cx="100" cy="100" r="80" fill={slices[0]?.color} />
        ) : (
          slices.map((slice) => (
            <path
              key={slice.finding.code}
              d={slice.path}
              fill={slice.color}
              stroke="var(--color-surface, #ffffff)"
              strokeWidth="1.5"
            />
          ))
        )}
      </svg>
      <ul className="min-w-[14rem] flex-1 space-y-1.5">
        {slices.map((slice) => {
          const share = total === 0 ? 0 : Math.round((slice.finding.invoices / total) * 100);
          return (
            <li key={slice.finding.code} className="flex items-center gap-2 text-xs">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: slice.color }}
              />
              <span className="min-w-0 flex-1 truncate text-slate-700">
                {ruleTitle(slice.finding.code)}
              </span>
              <span className="tabular shrink-0 font-semibold text-slate-900">
                {slice.finding.invoices}
              </span>
              <span className="tabular w-9 shrink-0 text-right text-slate-500">{share}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Shows the number of invoices per rule as a horizontal bar chart, ordered by count.
 */
export function FindingBarChart({ findings }: { findings: Finding[] }) {
  const most = Math.max(...findings.map((finding) => finding.invoices), 1);
  return (
    <ol aria-label="Bar chart of invoices per rule" className="space-y-2.5">
      {findings.map((finding, index) => (
        <li
          key={finding.code}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto]"
        >
          <span
            title={ruleTitle(finding.code)}
            className="col-span-2 truncate text-xs text-slate-700 sm:col-span-1"
          >
            {ruleTitle(finding.code)}
          </span>
          <span className="h-5 overflow-hidden rounded-sm bg-slate-100">
            <span
              className="block h-full rounded-sm"
              style={{
                width: `${(finding.invoices / most) * 100}%`,
                backgroundColor: COLORS[index % COLORS.length],
              }}
            />
          </span>
          <span className="tabular w-16 text-right text-xs font-semibold text-slate-900">
            {finding.invoices} {finding.invoices === 1 ? 'invoice' : 'invoices'}
          </span>
        </li>
      ))}
    </ol>
  );
}
