'use client';

import { Check, Loader2, Pencil, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { formatAmount } from '@/lib/format';
import { formatDateTime } from '@/lib/dates';
import type { Item } from '@/lib/types';
import { KindTag, btnGhost, btnPrimary } from './ui';

export function InboxList({
  items: initialItems,
  timezone,
}: {
  items: Item[];
  timezone: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [pending, setPending] = useState<Record<string, 'confirm' | 'dismiss'>>({});
  const [error, setError] = useState<string | null>(null);

  async function act(id: string, action: 'confirm' | 'dismiss') {
    if (pending[id]) return;
    setError(null);
    setPending((prev) => ({ ...prev, [id]: action }));
    try {
      const response = await fetch(`/api/items/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setError(payload?.error ?? 'Could not update that item.');
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
      router.refresh();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setPending((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  }

  if (items.length === 0) {
    return (
      <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center">
        <p className="text-sm font-medium">Nothing to review.</p>
        <p className="mt-1 text-sm text-muted">
          Capture a page and the items it finds will land here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="rounded border border-ink bg-surface px-3 py-2 text-sm">
          {error}
        </p>
      )}
      {items.map((item) => {
        const lowConfidence =
          typeof item.confidence === 'number' && item.confidence < 0.7;
        const busy = pending[item.id];
        return (
          <article
            key={item.id}
            className={`rounded-card bg-background p-4 ${
              lowConfidence ? 'border border-dashed border-muted' : 'border border-line'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <KindTag kind={item.kind} />
              {lowConfidence && (
                <span className="rounded border border-dashed border-muted px-1.5 py-0.5 font-mono text-2xs uppercase tracking-wider text-muted">
                  Check · {Math.round((item.confidence ?? 0) * 100)}%
                </span>
              )}
            </div>
            <h2 className="mt-2 text-base font-medium leading-snug">{item.title}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted">
              {item.dueAt ? (
                <span>{formatDateTime(item.dueAt, timezone)}</span>
              ) : (
                <span>No date</span>
              )}
              {item.amountCents !== null && <span>{formatAmount(item.amountCents)}</span>}
            </div>
            {item.notes && <p className="mt-2 text-sm text-muted">{item.notes}</p>}
            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block truncate text-xs text-muted underline underline-offset-2"
              >
                {item.sourceUrl}
              </a>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => act(item.id, 'confirm')}
                disabled={Boolean(busy)}
                className={btnPrimary}
              >
                {busy === 'confirm' ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                ) : (
                  <Check className="h-4 w-4" strokeWidth={1.5} />
                )}
                Confirm
              </button>
              <Link href={`/items/${item.id}`} className="inline-flex items-center gap-1.5 rounded border border-line px-3 py-2 text-sm font-medium hover:bg-surface">
                <Pencil className="h-4 w-4" strokeWidth={1.5} />
                Edit
              </Link>
              <button
                type="button"
                onClick={() => act(item.id, 'dismiss')}
                disabled={Boolean(busy)}
                className={`${btnGhost} ml-auto`}
              >
                {busy === 'dismiss' ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                ) : (
                  <X className="h-4 w-4" strokeWidth={1.5} />
                )}
                Dismiss
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
