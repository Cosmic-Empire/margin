'use client';

import { Check, Clock, ExternalLink, Loader2, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { formatAmount } from '@/lib/format';
import { formatDateTime } from '@/lib/dates';
import type { Item, NudgeAction } from '@/lib/types';
import { KindTag, btnGhost, btnPrimary, btnSecondary } from './ui';

interface ItemCardProps {
  item: Item;
  timezone: string;
  nowIso: string;
  urgency: 'overdue' | 'today' | 'upcoming' | 'done' | 'none';
  showActions?: boolean;
  needsReview?: boolean;
}

export function ItemCard({
  item,
  timezone,
  nowIso,
  urgency,
  showActions = true,
}: ItemCardProps) {
  const router = useRouter();
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState<NudgeAction | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const now = new Date(nowIso);
  const overdue = urgency === 'overdue' && !done;
  const dueToday = urgency === 'today' && !done;
  const doneStyle = urgency === 'done' || done;

  async function act(action: NudgeAction) {
    if (pending) return;
    setError(null);
    setPending(action);
    try {
      const response = await fetch(`/api/items/${item.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, snooze: action === 'snooze' ? 'tomorrow' : undefined }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setError(payload?.error ?? 'Could not update that item.');
        return;
      }
      if (action === 'done') {
        // Done items collapse after 5 seconds.
        setDone(true);
        window.setTimeout(() => {
          setLeaving(true);
          window.setTimeout(() => router.refresh(), 150);
        }, 5000);
      } else {
        setLeaving(true);
        window.setTimeout(() => router.refresh(), 160);
      }
    } catch {
      setError('Could not reach the server.');
    } finally {
      setPending(null);
    }
  }

  const cardClass = doneStyle
    ? 'border-line bg-background text-muted'
    : overdue
      ? 'border-inverse bg-inverse text-inverse-ink'
      : dueToday
        ? 'border-2 border-ink bg-background'
        : 'border border-line bg-background';

  return (
    <article
      className={`rounded-card p-4 transition-all duration-150 ${cardClass} ${
        leaving ? 'translate-y-1 opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <KindTag kind={item.kind} />
            {overdue && (
              <span className="rounded bg-inverse-ink px-1.5 py-0.5 font-mono text-2xs font-semibold uppercase tracking-wider text-inverse">
                Overdue
              </span>
            )}
            {dueToday && (
              <span className="rounded border border-ink px-1.5 py-0.5 font-mono text-2xs font-semibold uppercase tracking-wider">
                Today
              </span>
            )}
            {typeof item.confidence === 'number' && item.confidence < 0.7 && (
              <span className="rounded border border-dashed border-muted px-1.5 py-0.5 font-mono text-2xs uppercase tracking-wider text-muted">
                Check
              </span>
            )}
          </div>
          <Link
            href={`/items/${item.id}`}
            className={`mt-2 block text-base leading-snug underline-offset-4 hover:underline ${
              dueToday ? 'font-semibold' : 'font-medium'
            } ${doneStyle ? 'line-through' : ''}`}
          >
            {item.title}
          </Link>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {item.dueAt && (
              <span
                className={`font-mono text-xs ${
                  overdue ? 'text-inverse-ink/80' : doneStyle ? 'text-muted' : 'text-muted'
                }`}
              >
                {formatDateTime(item.dueAt, timezone, now)}
              </span>
            )}
            {item.amountCents !== null && (
              <span className="font-mono text-xs">{formatAmount(item.amountCents)}</span>
            )}
            {item.location && (
              <span className={overdue ? 'text-inverse-ink/80' : 'text-muted'}>{item.location}</span>
            )}
            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className={`inline-flex items-center gap-1 text-xs underline-offset-2 hover:underline ${
                  overdue ? 'text-inverse-ink/80' : 'text-muted'
                }`}
              >
                Source
                <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
              </a>
            )}
          </div>
          {item.notes && (
            <p className={`mt-2 text-sm leading-relaxed ${overdue ? 'text-inverse-ink/75' : 'text-muted'}`}>
              {item.notes}
            </p>
          )}
        </div>
      </div>

      {error && <p className="mt-2 text-xs">{error}</p>}

      {showActions && !doneStyle && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => act('done')}
            disabled={Boolean(pending)}
            className={overdue ? 'inline-flex items-center gap-1.5 rounded border border-inverse-ink bg-inverse-ink px-3 py-1.5 text-sm font-medium text-inverse transition-opacity hover:opacity-90 disabled:opacity-40' : btnPrimary}
          >
            {pending === 'done' ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <Check className="h-4 w-4" strokeWidth={1.5} />
            )}
            Done
          </button>
          <button
            type="button"
            onClick={() => act('snooze')}
            disabled={Boolean(pending)}
            className={overdue ? 'inline-flex items-center gap-1.5 rounded border border-inverse-ink/40 bg-transparent px-3 py-1.5 text-sm font-medium text-inverse-ink transition-colors hover:border-inverse-ink disabled:opacity-40' : btnSecondary}
          >
            {pending === 'snooze' ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <Clock className="h-4 w-4" strokeWidth={1.5} />
            )}
            Snooze to tomorrow
          </button>
          <button
            type="button"
            onClick={() => act('dismiss')}
            disabled={Boolean(pending)}
            className={overdue ? 'ml-auto inline-flex items-center gap-1.5 rounded px-2 py-1.5 text-sm text-inverse-ink/70 hover:text-inverse-ink disabled:opacity-40' : `${btnGhost} ml-auto`}
          >
            {pending === 'dismiss' ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <X className="h-4 w-4" strokeWidth={1.5} />
            )}
            Dismiss
          </button>
        </div>
      )}
      {doneStyle && (
        <p className="mt-2 font-mono text-2xs uppercase tracking-wider text-muted">
          {leaving ? 'Closing…' : 'Done. Closing in a moment.'}
        </p>
      )}
    </article>
  );
}
