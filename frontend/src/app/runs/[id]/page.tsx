import { AppNav } from '../../../components/AppNav';
import { BackLink } from '../../../components/BackLink';
import { RunView } from '../../../components/RunView';

/**
 * Renders the live run screen for one batch.
 */
export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <AppNav />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <div className="max-w-4xl space-y-4">
          <BackLink href="/runs" label="All runs" />
          <RunView batchId={id} />
        </div>
      </main>
    </>
  );
}
