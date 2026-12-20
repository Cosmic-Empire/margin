import { CheckIcon } from './icons';

interface UndoToastProps {
  label: string;
  onUndo: () => void;
  undoing?: boolean;
  className?: string;
}

/**
 * Confirmation chip shown after a note is saved. Springs in with Tailwind motion.
 */
export function UndoToast({
  label,
  onUndo,
  undoing = false,
  className = '',
}: UndoToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex animate-chip-in items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5 text-sm shadow-lift ${className}`}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success/25 text-ink">
          <CheckIcon className="h-3.5 w-3.5" />
        </span>
        <span className="truncate font-medium text-ink">{label}</span>
      </span>
      <button
        type="button"
        onClick={onUndo}
        disabled={undoing}
        className="shrink-0 rounded-full px-2.5 py-1 text-sm font-semibold text-ink underline decoration-accent decoration-2 underline-offset-4 transition hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {undoing ? 'Undoing…' : 'Undo'}
      </button>
    </div>
  );
}
