import { JourneyBar } from '../../components/JourneyBar';
import { PageShell } from '../../components/PageShell';
import { UploadForm } from '../../components/UploadForm';
import { UploadNav } from '../../components/UploadNav';

/**
 * Renders the upload and run screen.
 */
export default function UploadPage() {
  return (
    <PageShell>
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Upload invoices</h1>
          <p className="text-sm text-slate-600">Add vendor invoice PDFs, or try a sample.</p>
        </div>
        <JourneyBar current={1} links={['/', '/upload', null, null]} />
      </div>
      <UploadForm />
      <UploadNav />
    </PageShell>
  );
}
