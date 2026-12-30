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
      <div className="mx-auto w-full max-w-3xl">
        <PageNav
          prev={{ href: '/', label: 'Home' }}
          next={{ href: '/upload', label: 'Upload invoices' }}
        />
      </div>
    </PageShell>
  );
}
