'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { helpHref } from '../lib/help';

/**
 * Links to a help topic and remembers this page, so Help can offer a way back.
 */
export function HelpLink({
  topic,
  children,
  className = 'text-xs font-medium text-accent-700 hover:underline',
}: {
  topic: string;
  children: ReactNode;
  className?: string;
}) {
  const pathname = usePathname();
  return (
    <Link href={helpHref(topic, pathname)} className={className}>
      {children}
    </Link>
  );
}
