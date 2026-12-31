import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { beforeEach, mock } from 'bun:test';

GlobalRegistrator.register();

beforeEach(() => {
  window.sessionStorage.clear();
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export const pushMock = mock((href: string) => href.length);
export const navState = { path: '/', search: '' };
export const emptyDashboard = {
  totalInvoices: 0,
  pending: 0,
  byDecision: { APPROVE: 0, HOLD: 0, REJECT: 0, CORRECTION_REQUESTED: 0 },
  amountsOnHold: [],
  fraudHolds: 0,
  batches: 0,
  findings: [],
  vendorsAtRisk: [],
  currencies: [],
};
export const fetchState: {
  runs: unknown[];
  dashboard: unknown;
  invoices: unknown[];
  invoiceUrls: string[];
  queue: unknown;
  runDashboard: unknown;
  dashboardUrls: string[];
} = {
  runs: [],
  dashboard: emptyDashboard,
  invoices: [],
  invoiceUrls: [],
  queue: { items: [], total: 0, fraud: 0 },
  runDashboard: emptyDashboard,
  dashboardUrls: [],
};

globalThis.fetch = mock((input: string | URL | Request) => {
  const url = String(input);
  if (url.endsWith('/api/review-queue')) {
    return Promise.resolve(new Response(JSON.stringify(fetchState.queue)));
  }
  if (url.includes('/api/dashboard')) {
    fetchState.dashboardUrls.push(url);
    const body =
      url.includes('batchId=') || url.includes('batchIds=')
        ? fetchState.runDashboard
        : fetchState.dashboard;
    return Promise.resolve(new Response(JSON.stringify(body)));
  }
  if (url.includes('/api/invoices?')) {
    fetchState.invoiceUrls.push(url);
    const query = new URL(url).searchParams;
    const page = Number(query.get('page') ?? '1');
    const size = Number(query.get('pageSize') ?? '20');
    const items = fetchState.invoices.slice((page - 1) * size, page * size);
    return Promise.resolve(
      new Response(
        JSON.stringify({ items, total: fetchState.invoices.length, page, pageSize: size }),
      ),
    );
  }
  if (url.endsWith('/api/batches')) {
    return Promise.resolve(new Response(JSON.stringify({ items: fetchState.runs })));
  }
  if (url.endsWith('/api/samples')) {
    return Promise.resolve(
      new Response(JSON.stringify({ items: [{ fileName: '01-clean.pdf', sizeBytes: 1 }] })),
    );
  }
  if (url.endsWith('/api/samples/run')) {
    return Promise.resolve(new Response(JSON.stringify({ batchId: 'run-1' })));
  }
  return Promise.resolve(new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' })));
}) as unknown as typeof fetch;

mock.module('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => navState.path,
  useSearchParams: () => new URLSearchParams(navState.search),
}));

mock.module('next/link', () => ({
  default: ({
    href,
    children,
    className,
    title,
    ...rest
  }: {
    href: string;
    children: unknown;
    className?: string;
    title?: string;
    'aria-label'?: string;
  }) => (
    <a href={href} className={className} title={title} aria-label={rest['aria-label']}>
      {children as string}
    </a>
  ),
}));
