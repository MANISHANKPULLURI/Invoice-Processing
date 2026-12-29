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
import { BULK_SETS, SAMPLE_INFO } from '../lib/labels';
import type { SampleFile } from '../lib/types';
import { Icon } from './Icon';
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
   * Starts a run of a curated mix of sample invoices on the server and opens it.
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
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-5">
      <section
        aria-labelledby="step-details"
        className="rounded-xl border border-slate-200 bg-white p-5"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-700 text-sm font-bold text-white">
            1
          </span>
          <h2 id="step-details" className="text-lg font-semibold text-slate-900">
            Who is submitting
          </h2>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">
            Your name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-600/30 focus:outline-none"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Your email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-600/30 focus:outline-none"
            />
          </label>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Saved in this browser so you only type it once.
        </p>
      </section>

      <section
        aria-labelledby="step-invoices"
        className="rounded-xl border border-slate-200 bg-white p-5"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-700 text-sm font-bold text-white">
            2
          </span>
          <h2 id="step-invoices" className="text-lg font-semibold text-slate-900">
            Choose invoices
          </h2>
        </div>

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`mt-4 rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
            dragging ? 'border-brand-600 bg-brand-50' : 'border-slate-300 bg-slate-50'
          }`}
        >
          <Icon name="upload" className="mx-auto h-8 w-8 text-brand-700" />
          <p className="mt-2 text-sm text-slate-700">Drop invoice PDFs here, or</p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-2 rounded-md bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 focus:outline-none"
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
          <ul className="mt-4 divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
            {files.map((file) => (
              <li
                key={`${file.name}-${file.size}`}
                className="flex items-center justify-between px-3 py-2"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon name="file" className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="truncate">
                    {file.name} <span className="text-slate-500">({formatKb(file.size)})</span>
                  </span>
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
          <div className="mt-6 space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">Try a single sample</h3>
              <p className="text-xs text-slate-500">Adds one invoice to the list above.</p>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {samples.map((sample) => {
                  const info = SAMPLE_INFO[sample.fileName];
                  return (
                    <li key={sample.fileName} className="flex">
                      <button
                        type="button"
                        onClick={() => void addSample(sample.fileName)}
                        className="lift h-full w-full rounded-lg border border-slate-200 bg-white p-3 text-left hover:border-brand-600 focus:ring-2 focus:ring-brand-600 focus:outline-none"
                      >
                        <span className="block text-sm font-semibold text-slate-900">
                          {info?.title ?? sample.fileName}
                        </span>
                        <span className="block text-xs text-slate-600">
                          {info?.text ?? 'Sample invoice'}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-800">Or run a mix of many at once</h3>
              <p className="text-xs text-slate-500">
                Starts straight away on the server. Needs your name and email above.
              </p>
              <ul className="mt-2 grid gap-3 sm:grid-cols-2">
                {BULK_SETS.map((set) => (
                  <li key={set.count}>
                    <button
                      type="button"
                      disabled={!detailsReady || busy}
                      onClick={() => void startSampleRun(set.count)}
                      className="lift flex h-full w-full items-start gap-3 rounded-lg border border-brand-200 bg-brand-50 p-4 text-left hover:border-brand-600 focus:ring-2 focus:ring-brand-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white">
                        <Icon name="layers" className="h-5 w-5" />
                      </span>
                      <span>
                        <span className="block font-semibold text-brand-900">
                          {set.title} - {set.count} invoices
                        </span>
                        <span className="block text-sm text-brand-900/80">{set.text}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {!detailsReady ? (
                <p className="mt-2 text-xs text-slate-500">Enter your name and email first.</p>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {error ? <ErrorBox message={error} /> : null}

      <section
        aria-labelledby="step-run"
        className="rounded-xl border border-slate-200 bg-white p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-700 text-sm font-bold text-white">
              3
            </span>
            <h2 id="step-run" className="text-lg font-semibold text-slate-900">
              Run
            </h2>
          </div>
          <button
            type="submit"
            disabled={!ready}
            className="rounded-md bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {busy ? 'Uploading...' : runLabel(files.length)}
          </button>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          You can leave the run page at any time. The run keeps going and stays under Runs.
        </p>
      </section>
    </form>
  );
}
