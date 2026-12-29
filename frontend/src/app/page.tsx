/**
 * Renders the home page placeholder for the upload flow.
 */
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-sm font-semibold tracking-wide text-teal-700 uppercase">
        Invoice processing
      </p>
      <h1 className="text-3xl font-semibold tracking-tight text-slate-900">From PDF to decision</h1>
      <p className="max-w-md text-slate-600">
        Upload vendor invoices and get an explained approve, hold or reject decision.
      </p>
    </main>
  );
}
