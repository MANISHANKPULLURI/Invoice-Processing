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
import { useIncremental } from '../hooks/useIncremental';
import { useStoredText } from '../hooks/useStoredText';
import { fetchSampleFile, listSamples, runSamples, uploadBatch } from '../lib/api';
import { formatKb } from '../lib/format';
import { BULK_SETS, SAMPLE_INFO } from '../lib/labels';
import type { SampleFile } from '../lib/types';
import { HelpLink } from './HelpLink';
import { Icon } from './Icon';
import { ErrorBox } from './StatusMessage';
import { Tabs } from './Tabs';

const MAX_FILES = 50;
const INPUT =
  'mt-1 w-full rounded-md border border-slate-300 bg-surface px-3 py-1.5 text-sm focus:border-accent-500 focus:ring-2 focus:ring-accent-500/30 focus:outline-none';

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
 * Lists the chosen files a page at a time, loading more as the list is scrolled.
 */
function FileRows({ files, onRemove }: { files: File[]; onRemove: (file: File) => void }) {
  const { visible, sentinel, hasMore } = useIncremental(files.length);
  return (
    <ul className="divide-y divide-slate-100">
      {files.slice(0, visible).map((file) => (
        <li key={`${file.name}-${file.size}`} className="flex items-center gap-3 px-4 py-2.5">
          <Icon name="file" className="h-4 w-4 shrink-0 text-slate-400" />
          <span className="min-w-0 flex-1 truncate text-sm text-slate-900">{file.name}</span>
          <span className="tabular text-xs text-slate-500">{formatKb(file.size)}</span>
          <button
            type="button"
            onClick={() => onRemove(file)}
            aria-label={`Remove ${file.name}`}
            className="rounded px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-red-700 focus:ring-2 focus:ring-accent-500 focus:outline-none"
          >
            Remove
          </button>
        </li>
      ))}
      {hasMore ? (
        <li ref={sentinel as never} className="px-4 py-3 text-center text-xs text-slate-400">
          Loading more...
        </li>
      ) : null}
    </ul>
  );
}

/**
 * Renders the upload workbench: your details and files on the left, a tabbed list that scrolls on its own on the right.
 */
export function UploadForm({ nextLabel }: { nextLabel?: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [samples, setSamples] = useState<SampleFile[]>([]);
  const [tab, setTab] = useState('files');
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
    setTab('files');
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
  const addedNames = new Set(files.map((file) => file.name));

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      className="grid min-h-0 flex-1 gap-5 lg:grid-cols-[21rem_minmax(0,1fr)]"
    >
      <div className="flex min-h-0 flex-col gap-3 lg:overflow-y-auto">
        <section
          aria-labelledby="who-heading"
          className="rounded-xl border border-slate-200 bg-surface p-4"
        >
          <h2 id="who-heading" className="text-sm font-semibold text-slate-900">
            Who is submitting
          </h2>
          <label className="mt-2 block text-xs font-medium text-slate-600">
            Your name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              className={INPUT}
            />
          </label>
          <label className="mt-2 block text-xs font-medium text-slate-600">
            Your email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              className={INPUT}
            />
          </label>
        </section>

        <section
          aria-labelledby="choose-heading"
          className="rounded-xl border border-slate-200 bg-surface p-4"
        >
          <h2 id="choose-heading" className="text-sm font-semibold text-slate-900">
            Choose invoices
          </h2>
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`mt-2 rounded-lg border-2 border-dashed px-3 py-3 text-center transition-colors ${
              dragging ? 'border-accent-500 bg-accent-50' : 'border-slate-300 bg-slate-50'
            }`}
          >
            <p className="flex items-center justify-center gap-2 text-sm text-slate-700">
              <Icon name="upload" className="h-4 w-4 text-slate-500" />
              Drop PDFs here, or
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="mt-2 rounded-md bg-ink px-4 py-1.5 text-sm font-semibold text-on-ink hover:bg-ink-hover focus:ring-2 focus:ring-accent-500 focus:ring-offset-2 focus:outline-none"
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
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Up to {MAX_FILES} PDFs, 500 KB each, 10 MB in total.
          </p>
        </section>

        <section
          aria-labelledby="run-heading"
          className="mt-auto rounded-xl border border-slate-200 bg-surface p-3.5"
        >
          <h2 id="run-heading" className="text-sm font-semibold text-slate-900">
            Run
          </h2>
          {error ? (
            <div className="mt-2">
              <ErrorBox message={error} />
            </div>
          ) : null}
          <button
            type="submit"
            disabled={!ready}
            className="mt-2 w-full rounded-md bg-ink px-5 py-2 text-sm font-semibold text-on-ink hover:bg-ink-hover focus:ring-2 focus:ring-accent-500 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {busy ? 'Starting...' : runLabel(files.length)}
          </button>
          <p className="mt-2 text-xs text-slate-500">
            {nextLabel ?? 'You can leave once it starts. The run keeps going under Runs.'}
          </p>
        </section>
      </div>

      <section className="flex min-h-[22rem] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-surface lg:min-h-0">
        <Tabs
          label="Invoice sources"
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'files', label: 'Your files', badge: String(files.length) },
            { id: 'samples', label: 'Single samples' },
            { id: 'mixes', label: 'Sample mixes' },
          ]}
        />
        <div
          role="tabpanel"
          id={`panel-${tab}`}
          aria-labelledby={`tab-${tab}`}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {tab === 'files' ? (
            files.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 py-10 text-center">
                <Icon name="file" className="h-8 w-8 text-slate-300" />
                <p className="mt-3 text-sm font-medium text-slate-800">No invoices chosen yet</p>
                <p className="mt-1 max-w-xs text-sm text-slate-500">
                  Drop PDFs on the left, or open Single samples to try one.
                </p>
              </div>
            ) : (
              <FileRows
                files={files}
                onRemove={(file) => setFiles(files.filter((item) => item !== file))}
              />
            )
          ) : null}

          {tab === 'samples' ? (
            <ul className="divide-y divide-slate-100">
              {samples.map((sample) => {
                const info = SAMPLE_INFO[sample.fileName];
                const added = addedNames.has(sample.fileName);
                return (
                  <li key={sample.fileName} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {info?.title ?? sample.fileName}
                      </p>
                      <p className="text-xs text-slate-500">{info?.text ?? 'Sample invoice'}</p>
                    </div>
                    <button
                      type="button"
                      disabled={added}
                      onClick={() => void addSample(sample.fileName)}
                      aria-label={`Add ${info?.title ?? sample.fileName}`}
                      className="shrink-0 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-accent-500 hover:bg-accent-50 focus:ring-2 focus:ring-accent-500 focus:outline-none disabled:border-transparent disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      {added ? 'Added' : 'Add'}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {tab === 'mixes' ? (
            <div>
              <p className="px-4 pt-4 text-sm text-slate-600">
                Each mix starts straight away on the server and needs your name and email.{' '}
                <HelpLink topic="samples" className="font-medium text-accent-700 hover:underline">
                  What is in each mix?
                </HelpLink>
              </p>
              <ul className="divide-y divide-slate-100">
                {BULK_SETS.map((set) => (
                  <li key={set.count} className="flex items-center gap-4 px-4 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {set.title} - {set.count} invoices
                      </p>
                      <p className="mt-0.5 text-sm text-slate-600">{set.text}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!detailsReady || busy}
                      onClick={() => void startSampleRun(set.count)}
                      aria-label={`Start ${set.title} - ${set.count} invoices`}
                      className="shrink-0 rounded-md bg-accent-500 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-accent-400 focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Start
                    </button>
                  </li>
                ))}
              </ul>
              {!detailsReady ? (
                <p className="px-4 pb-4 text-xs text-slate-500">Enter your name and email first.</p>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </form>
  );
}
