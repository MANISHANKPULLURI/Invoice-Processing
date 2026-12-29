/**
 * Shows an error message with an optional retry button.
 */
export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
    >
      <p>{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 font-semibold underline hover:no-underline"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

/**
 * Shows a loading line for a screen section.
 */
export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="py-10 text-center text-sm text-slate-500">
      {label}
    </p>
  );
}
