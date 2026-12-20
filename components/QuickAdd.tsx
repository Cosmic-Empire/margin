'use client';

import { Loader2, Plus, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

import { btnPrimary, inputClass, labelClass } from './ui';

interface QuickAddProps {
  open: boolean;
  onClose: () => void;
}

interface CaptureResult {
  saved: number;
  duplicates?: number;
}

export function QuickAdd({ open, onClose }: QuickAddProps) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CaptureResult | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const submittingRef = useRef(false);

  const close = useCallback(() => {
    setResult(null);
    setError(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => textRef.current?.focus(), 30);
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
    }
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || submittingRef.current) return;
    submittingRef.current = true;
    const clean = text.trim();
    if (!clean) {
      setError('Add some text first.');
      textRef.current?.focus();
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/capture', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          ...(url.trim() ? { url: url.trim() } : {}),
          ...(title.trim() ? { title: title.trim() } : {}),
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload && typeof payload === 'object' && 'error' in payload && typeof (payload as { error: unknown }).error === 'string'
            ? (payload as { error: string }).error
            : 'Could not capture that. Please try again.';
        setError(message);
        return;
      }
      const data = payload as CaptureResult;
      setResult(data);
      setText('');
      setUrl('');
      setTitle('');
      router.refresh();
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      submittingRef.current = false;
      setPending(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[10vh] animate-fade-in"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-add-title"
        className="w-full max-w-lg rounded-card border border-line bg-background p-4 animate-fade-up"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="quick-add-title" className="inline-flex items-center gap-2 text-sm font-semibold">
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            Quick add
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="rounded p-1 text-muted hover:text-ink"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {result ? (
          <div className="space-y-3 py-2">
            <p className="text-sm">
              {result.saved > 0
                ? `Saved ${result.saved} ${result.saved === 1 ? 'item' : 'items'} for review.`
                : 'Nothing new to save. That may already be in your list.'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={btnPrimary}
                onClick={() => {
                  close();
                  router.push('/inbox');
                }}
              >
                Open inbox
              </button>
              <button type="button" className="text-sm text-muted hover:text-ink" onClick={close}>
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label htmlFor="quick-add-text" className={labelClass}>
                Text to capture
              </label>
              <textarea
                ref={textRef}
                id="quick-add-text"
                rows={5}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Paste an email, an assignment, an order confirmation…"
                className={`${inputClass} mt-1 resize-y`}
                maxLength={24000}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="quick-add-url" className={labelClass}>
                  Source link (optional)
                </label>
                <input
                  id="quick-add-url"
                  type="url"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder="https://"
                  className={`${inputClass} mt-1`}
                />
              </div>
              <div>
                <label htmlFor="quick-add-title" className={labelClass}>
                  Page title (optional)
                </label>
                <input
                  id="quick-add-title"
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Bio 101 announcement"
                  className={`${inputClass} mt-1`}
                />
              </div>
            </div>
            {error && (
              <p role="alert" className="rounded border border-ink bg-surface px-3 py-2 text-sm">
                {error}
              </p>
            )}
            <div className="flex items-center justify-between pt-1">
              <span className="font-mono text-2xs text-muted">Esc to close</span>
              <button type="submit" disabled={pending} className={btnPrimary}>
                {pending && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
                {pending ? 'Reading…' : 'Capture'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/** Registers Cmd/Ctrl+K to open quick add. */
export function useQuickAddShortcut(onOpen: () => void) {
  const open = useCallback(() => onOpen(), [onOpen]);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        open();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
}
