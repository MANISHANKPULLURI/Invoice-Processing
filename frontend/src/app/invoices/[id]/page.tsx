import { AppNav } from '../../../components/AppNav';
import { InvoiceView } from '../../../components/InvoiceView';

/**
 * Renders the invoice result screen.
 */
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <AppNav />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <InvoiceView invoiceId={id} />
      </main>
    </>
  );
}
