import { PageShell } from '../../components/PageShell';
import { UploadForm } from '../../components/UploadForm';
import { UploadNav } from '../../components/UploadNav';

/**
 * Renders the upload and run screen.
 */
export default function UploadPage() {
  return (
    <PageShell>
      <div className="shrink-0">
        <h1 className="page-title text-2xl font-semibold tracking-tight text-slate-900">
          Upload invoices
        </h1>
        <p className="text-sm text-slate-600">Add vendor invoice PDFs, or try a sample.</p>
      </div>
      <UploadForm />
      <UploadNav />
    </PageShell>
  );
}
