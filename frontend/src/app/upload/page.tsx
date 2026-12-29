import { AppNav } from '../../components/AppNav';
import { BackLink } from '../../components/BackLink';
import { UploadForm } from '../../components/UploadForm';

/**
 * Renders the upload and run screen.
 */
export default function UploadPage() {
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <BackLink href="/" label="Home" />
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          Upload invoices
        </h1>
        <p className="mt-1 mb-6 text-sm text-slate-600">
          Add one or many vendor invoice PDFs, or try a sample run. You can leave this page after
          starting. The run keeps going and appears under Runs.
        </p>
        <UploadForm />
      </main>
    </>
  );
}
