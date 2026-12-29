import { AppNav } from '../../components/AppNav';
import { UploadForm } from '../../components/UploadForm';

/**
 * Renders the upload and run screen.
 */
export default function UploadPage() {
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          From PDF to decision
        </h1>
        <p className="mt-1 mb-6 text-sm text-slate-600">
          Upload vendor invoices and get an explained approve, hold or reject decision.
        </p>
        <UploadForm />
      </main>
    </>
  );
}
