import { PageNav } from '../../components/PageNav';
import { PageShell } from '../../components/PageShell';
import { SettingsView } from '../../components/SettingsView';

/**
 * Renders the settings screen.
 */
export default function SettingsPage() {
  return (
    <PageShell>
      <SettingsView />
      <PageNav
        prev={{ href: '/', label: 'Home' }}
        next={{ href: '/upload', label: 'Upload invoices' }}
      />
    </PageShell>
  );
}
