'use client';

import { useRouter } from 'next/navigation';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { useStoredText } from '../hooks/useStoredText';
import { fetchSampleFile, listSamples, runSamples, uploadBatch } from '../lib/api';
import { formatKb } from '../lib/format';
import type { SampleFile } from '../lib/types';
import { ErrorBox } from './StatusMessage';

const MAX_FILES = 50;

/**
 * Builds the label of the run button from the number of selected files.
 */
function runLabel(count: number): string {
  if (count === 0) {
    return 'Run';
  }
  return count === 1 ? 'Run 1 invoice' : `Run ${count} invoices`;
}

/**
 * Renders the drop zone, submitter fields and sample picker, then starts a run.
 */
export function UploadForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [samples, setSamples] = useState<SampleFile[]>([]);
  const [name, setName] = useStoredText('submitterName');
  const [email, setEmail] = useStoredText('submitterEmail');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listSamples()
      .then(setSamples)
      .catch(() => setSamples([]));
  }, []);

  /**
   * Adds PDFs to the selection and skips files already chosen.
   */
  function addFiles(incoming: File[]): void {
    const next = [...files];
    for (const file of incoming) {
      if (!next.some((item) => item.name === file.name && item.size === file.size)) {
        next.push(file);
      }
    }
    setFiles(next.slice(0, MAX_FILES));
  }

  /**
   * Handles files chosen with the file dialog.
   */
  function onPick(event: ChangeEvent<HTMLInputElement>): void {
    addFiles(Array.from(event.target.files ?? []));
    event.target.value = '';
  }

  /**
   * Handles files dropped on the drop zone.
   */
  function onDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setDragging(false);
    addFiles(Array.from(event.dataTransfer.files));
  }

  /**
   * Downloads a bundled sample and adds it to the selection.
   */
  async function addSample(fileName: string): Promise<void> {
    try {
      addFiles([await fetchSampleFile(fileName)]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the sample.');
    }
  }

  /**
   * Starts a run of the first 10 or 20 sample invoices on the server and opens it.
   */
  async function startSampleRun(count: 10 | 20): Promise<void> {
    setError(null);
    setBusy(true);
    try {
      const batchId = await runSamples(count, name.trim(), email.trim());
      router.push(`/runs/${batchId}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start the sample run.');
      setBusy(false);
    }
  }

  /**
   * Uploads the selected PDFs and opens the live run view.
   */
  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const batchId = await uploadBatch(files, name.trim(), email.trim());
      router.push(`/runs/${batchId}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Upload failed.');
      setBusy(false);
    }
  }

  const detailsReady = name.trim() !== '' && email.trim() !== '';
  const ready = files.length > 0 && detailsReady && !busy;

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-6">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          dragging ? 'border-teal-600 bg-teal-50' : 'border-slate-300 bg-white'
        }`}
      >
        <p className="text-sm text-slate-700">Drop invoice PDFs here, or</p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 focus:outline-none"
        >
          Choose files
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          multiple
          className="sr-only"
          aria-label="Invoice PDF files"
          onChange={onPick}
        />
        <p className="mt-3 text-xs text-slate-500">
          1 to {MAX_FILES} PDFs, up to 500 KB each and 10 MB in total. One file is a batch of one.
        </p>
      </div>

      {files.length > 0 ? (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white text-sm">
          {files.map((file) => (
            <li
              key={`${file.name}-${file.size}`}
              className="flex items-center justify-between px-3 py-2"
            >
              <span className="truncate">
                {file.name} <span className="text-slate-500">({formatKb(file.size)})</span>
              </span>
              <button
                type="button"
                onClick={() => setFiles(files.filter((item) => item !== file))}
                className="ml-3 text-xs font-medium text-slate-600 hover:text-red-700"
                aria-label={`Remove ${file.name}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {samples.length > 0 ? (
        <section aria-labelledby="sample-heading">
          <h2 id="sample-heading" className="text-sm font-semibold text-slate-700">
            Or try a bundled sample
          </h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {samples.map((sample) => (
              <button
                key={sample.fileName}
                type="button"
                onClick={() => void addSample(sample.fileName)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-600 hover:text-teal-800"
              >
                {sample.fileName}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-600">Or run many at once:</span>
            {([10, 20] as const).map((count) => (
              <button
                key={count}
                type="button"
                disabled={!detailsReady || busy}
                onClick={() => void startSampleRun(count)}
                className="rounded-md border border-teal-700 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Run {count} sample invoices
              </button>
            ))}
            {!detailsReady ? (
              <span className="text-xs text-slate-500">Enter your name and email first.</span>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">
          Your name
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/30 focus:outline-none"
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Your email
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/30 focus:outline-none"
          />
        </label>
      </div>

      {error ? <ErrorBox message={error} /> : null}

      <button
        type="submit"
        disabled={!ready}
        className="w-full rounded-md bg-teal-700 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-800 focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-300 sm:w-auto"
      >
        {busy ? 'Uploading...' : runLabel(files.length)}
      </button>
    </form>
  );
}
