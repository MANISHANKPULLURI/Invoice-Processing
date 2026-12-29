import { PageShell } from '../../components/PageShell';
import { RunsNav } from '../../components/RunsNav';
import { RunsView } from '../../components/RunsView';

/**
 * Renders the list of all runs.
 */
export default function RunsPage() {
  return (
    <PageShell>
      <div className="shrink-0">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Runs</h1>
        <p className="text-sm text-slate-600">
          Every batch you have uploaded. Open one, even while it is still processing.
        </p>
      </div>
      <RunsView />
      <RunsNav />
    </PageShell>
  );
}
