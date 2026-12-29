import { DashboardView } from '../../components/DashboardView';
import { PageShell } from '../../components/PageShell';
import { RunsNav } from '../../components/RunsNav';

/**
 * Renders the dashboard.
 */
export default function RunsPage() {
  return (
    <PageShell>
      <DashboardView />
      <RunsNav />
    </PageShell>
  );
}
