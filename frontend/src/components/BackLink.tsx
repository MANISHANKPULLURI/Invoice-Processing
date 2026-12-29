import Link from 'next/link';

/**
 * Shows a link back to the previous screen.
 */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-block text-sm font-medium text-brand-800 hover:underline">
      &larr; {label}
    </Link>
  );
}
