import { AppNav } from '../../components/AppNav';
import { JourneyBar } from '../../components/JourneyBar';
import { UploadForm } from '../../components/UploadForm';
import { UploadNav } from '../../components/UploadNav';

/**
 * Renders the upload and run screen.
 */
export default function UploadPage() {
  return (
    <>
      <AppNav />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <div className="max-w-3xl space-y-6">
          <JourneyBar current={1} links={['/', '/upload', null, null]} />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Upload invoices
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Add one or many vendor invoice PDFs, or try a sample run. You can leave this page
              after starting. The run keeps going and appears under Runs.
            </p>
          </div>
          <UploadForm />
          <UploadNav />
        </div>
      </main>
    </>
  );
}
