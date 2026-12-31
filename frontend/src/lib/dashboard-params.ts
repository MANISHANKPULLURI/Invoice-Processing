export interface DashboardParams {
  tab: string;
  run: string;
  runs: string;
  decision: string;
  currency: string;
}

const TABS = ['runs', 'invoices', 'insights', 'queue'];
const STORE_KEY = 'dashboardView';

/**
 * Returns the query of the address, or the one last used in this browser tab when the address has none.
 */
function savedQuery(): string {
  if (typeof window === 'undefined') {
    return '';
  }
  return window.location.search || (window.sessionStorage.getItem(STORE_KEY) ?? '');
}

/**
 * Reads the dashboard view state so a refresh or a visit to another page keeps the same tab, runs and filters.
 */
export function readDashboardParams(): DashboardParams {
  const params = new URLSearchParams(savedQuery());
  const tab = params.get('tab') ?? 'runs';
  const decision = params.get('decision') ?? '';
  return {
    tab: TABS.includes(tab) ? tab : 'runs',
    run: params.get('run') ?? '',
    runs: params.get('runs') ?? '',
    decision: decision === 'HOLD' || decision === 'REJECT' ? decision : '',
    currency: params.get('currency') ?? '',
  };
}

/**
 * Writes the changed dashboard view state into the address without reloading the page.
 */
export function writeDashboardParams(changes: Partial<DashboardParams>): void {
  const current = readDashboardParams();
  const next = { ...current, ...changes };
  const params = new URLSearchParams();
  if (next.tab !== 'runs') {
    params.set('tab', next.tab);
  }
  if (next.run !== '') {
    params.set('run', next.run);
  }
  if (next.runs !== '') {
    params.set('runs', next.runs);
  }
  if (next.decision !== '') {
    params.set('decision', next.decision);
  }
  if (next.currency !== '') {
    params.set('currency', next.currency);
  }
  const query = params.toString();
  const url = `${window.location.pathname}${query === '' ? '' : `?${query}`}${window.location.hash}`;
  window.history.replaceState(null, '', url);
  window.sessionStorage.setItem(STORE_KEY, query === '' ? '' : `?${query}`);
}
