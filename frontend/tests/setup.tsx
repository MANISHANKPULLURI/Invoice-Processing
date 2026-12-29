import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { mock } from 'bun:test';

GlobalRegistrator.register();

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export const pushMock = mock((href: string) => href.length);
export const navState = { path: '/', search: '' };
export const fetchState: { runs: unknown[] } = { runs: [] };

globalThis.fetch = mock((input: string | URL | Request) => {
  const url = String(input);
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
  }: {
    href: string;
    children: unknown;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children as string}
    </a>
  ),
}));
