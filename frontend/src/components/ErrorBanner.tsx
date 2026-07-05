export function ErrorBanner({
  message,
  onRetry,
  onDismiss,
}: {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3 rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
      <div className="flex items-start gap-2">
        <span aria-hidden="true">⚠️</span>
        <span>{message}</span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {onRetry && (
          <button
            onClick={onRetry}
            className="rounded border border-rose-500/40 px-2 py-1 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/20"
          >
            Retry
          </button>
        )}
        {onDismiss && (
          <button
            onClick={onDismiss}
            aria-label="Dismiss"
            className="px-1 text-rose-300/70 transition hover:text-rose-100"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
}
