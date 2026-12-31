'use client';

import { useEffect, useRef, useState } from 'react';

export interface DropdownOption {
  value: string;
  label: string;
}

/**
 * Shows a labeled select built from a button and an animated listbox, usable by mouse and keyboard.
 */
export function Dropdown({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open) {
      return;
    }
    /**
     * Closes the list when a pointer lands outside the dropdown.
     */
    function onPointerDown(event: PointerEvent): void {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  /**
   * Picks an option, closes the list and returns focus to the trigger.
   */
  function choose(next: string): void {
    onChange(next);
    setOpen(false);
    rootRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
  }

  /**
   * Handles keyboard navigation on both the trigger and the open list.
   */
  function onKeyDown(event: React.KeyboardEvent): void {
    const index = Math.max(
      0,
      options.findIndex((option) => option.value === value),
    );
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = options[(index + step + options.length) % options.length];
      if (next) {
        onChange(next.value);
      }
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) {
        setOpen(false);
      } else {
        setOpen(true);
      }
    }
  }

  return (
    <div ref={rootRef} className="relative" onKeyDown={onKeyDown}>
      <span id={`${id}-label`} className="block text-xs font-medium text-slate-600">
        {label}
      </span>
      <button
        type="button"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label`}
        onClick={() => setOpen((current) => !current)}
        className="mt-1 flex w-full min-w-[10.5rem] items-center justify-between gap-3 rounded-lg border border-slate-300 bg-surface px-3 py-1.5 text-left text-sm text-slate-900 transition-colors hover:border-slate-400 focus:border-accent-500 focus:ring-1 focus:ring-accent-500 focus:outline-none"
      >
        <span className="truncate">{selected?.label ?? ''}</span>
        <span
          aria-hidden="true"
          className={`shrink-0 text-slate-500 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path
              d="M4 6l4 4 4-4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>
      {open ? (
        <ul
          role="listbox"
          aria-labelledby={`${id}-label`}
          className="dropdown-panel absolute left-0 z-30 mt-1 w-full min-w-[11rem] overflow-hidden rounded-xl border border-slate-200 bg-surface p-1 shadow-lg"
        >
          {options.map((option) => {
            const active = option.value === value;
            return (
              <li key={option.value} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => choose(option.value)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors ${
                    active
                      ? 'bg-accent-50 font-semibold text-accent-700'
                      : 'text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{option.label}</span>
                  {active ? (
                    <span aria-hidden="true" className="text-accent-600">
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                        <path
                          d="M3.5 8.5l3 3 6-7"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
