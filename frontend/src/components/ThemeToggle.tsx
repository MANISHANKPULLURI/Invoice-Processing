'use client';

import { useSyncExternalStore } from 'react';
import { Icon } from './Icon';

const listeners = new Set<() => void>();

/**
 * Subscribes to theme changes made by this toggle.
 */
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Reads whether the page is currently in dark mode.
 */
function isDark(): boolean {
  return document.documentElement.classList.contains('dark');
}

/**
 * Switches between light and dark mode and remembers the choice in this browser.
 */
export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  /**
   * Flips the theme, saves it and tells the toggle to redraw.
   */
  function toggle(): void {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    window.localStorage.setItem('theme', next ? 'dark' : 'light');
    for (const listener of listeners) {
      listener();
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
      className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 text-slate-600 hover:border-accent-500 hover:text-slate-900 focus:ring-2 focus:ring-accent-500 focus:outline-none"
    >
      <Icon name={dark ? 'sun' : 'moon'} className="h-4 w-4" />
    </button>
  );
}
