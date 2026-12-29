import { InvoiceView } from '../../../components/InvoiceView';
import { PageShell } from '../../../components/PageShell';

/**
 * Renders the invoice result screen.
 */
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <PageShell>
      <InvoiceView invoiceId={id} />
    </PageShell>
  );
}
