import { Suspense } from 'react';
import { HelpView } from '../../components/HelpView';
import { PageShell } from '../../components/PageShell';

/**
 * Renders the help screen.
 */
export default function HelpPage() {
  return (
    <PageShell>
      <Suspense fallback={null}>
        <HelpView />
      </Suspense>
    </PageShell>
  );
}
