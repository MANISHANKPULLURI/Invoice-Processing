import { PageShell } from '../../../components/PageShell';
import { RunView } from '../../../components/RunView';

/**
 * Renders the live run screen for one batch.
 */
export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <PageShell>
      <RunView batchId={id} />
    </PageShell>
  );
}
