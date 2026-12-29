import { AppNav } from '../../components/AppNav';
import { BackLink } from '../../components/BackLink';
import { RunsView } from '../../components/RunsView';

/**
 * Renders the list of all runs.
 */
export default function RunsPage() {
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-8 sm:px-6">
        <BackLink href="/" label="Home" />
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Runs</h1>
        <p className="text-sm text-slate-600">
          Every batch you have uploaded. Open one to see its invoices, even while it is still
          processing.
        </p>
        <RunsView />
      </main>
    </>
  );
}
