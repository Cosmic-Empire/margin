'use client';

import { Check, Clock, ExternalLink, Loader2, Trash2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { ITEM_KINDS, KIND_LABELS, STATUS_LABELS } from '@/lib/constants';
import { formatDateTime, fromDateTimeLocalValue, toDateTimeLocalValue } from '@/lib/dates';
import { formatAmount } from '@/lib/format';
import type { ItemDetail as ItemDetailData } from '@/lib/queries';
import type { Item, Person } from '@/lib/types';
import { btnGhost, btnPrimary, btnSecondary, inputClass, labelClass } from './ui';

interface ItemDetailProps {
  detail: ItemDetailData;
  people: Person[];
  timezone: string;
  nowIso: string;
}

export function ItemDetail({ detail, people, timezone, nowIso }: ItemDetailProps) {
  const router = useRouter();
  const { item, person, nudges, blocks, corrections, capture } = detail;
  const [title, setTitle] = useState(item.title);
  const [kind, setKind] = useState(item.kind);
  const [dueLocal, setDueLocal] = useState(toDateTimeLocalValue(item.dueAt, timezone));
  const [endsLocal, setEndsLocal] = useState(toDateTimeLocalValue(item.endsAt, timezone));
  const [location, setLocation] = useState(item.location ?? '');
  const [amount, setAmount] = useState(
    item.amountCents !== null ? (item.amountCents / 100).toFixed(2) : '',
  );
  const [personId, setPersonId] = useState(item.personId ?? '');
  const [effort, setEffort] = useState(item.effortMinutes ? String(item.effortMinutes) : '');
  const [notes, setNotes] = useState(item.notes ?? '');
  const [sourceUrl, setSourceUrl] = useState(item.sourceUrl ?? '');
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const now = new Date(nowIso);

  async function patch(body: Record<string, unknown>, key: string) {
    if (pending) return false;
    setPending(key);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/items/${item.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(payload?.error ?? 'Could not save that change.');
        return false;
      }
      setMessage('Saved.');
      router.refresh();
      return true;
    } catch {
      setError('Could not reach the server.');
      return false;
    } finally {
      setPending(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dueAt = dueLocal ? fromDateTimeLocalValue(dueLocal, timezone) : null;
    const endsAt = endsLocal ? fromDateTimeLocalValue(endsLocal, timezone) : null;
    if (dueLocal && !dueAt) {
      setError('That due date is not valid.');
      return;
    }
    if (endsLocal && !endsAt) {
      setError('That end date is not valid.');
      return;
    }
    let amountCents: number | null = null;
    if (amount.trim()) {
      const parsed = Number(amount);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setError('Enter a valid amount.');
        return;
      }
      amountCents = Math.round(parsed * 100);
    }
    let effortMinutes: number | null = null;
    if (effort.trim()) {
      const parsed = Number(effort);
      if (!Number.isInteger(parsed) || parsed < 5 || parsed > 1440) {
        setError('Effort must be 5 to 1440 minutes.');
        return;
      }
      effortMinutes = parsed;
    }
    await patch(
      {
        action: 'update',
        title: title.trim(),
        kind,
        dueAt,
        endsAt,
        location: location.trim() || null,
        amountCents,
        personId: personId || null,
        effortMinutes,
        notes: notes.trim() || null,
        sourceUrl: sourceUrl.trim() || null,
      },
      'save',
    );
  }

  async function remove() {
    if (pending) return;
    if (!window.confirm('Delete this item? This cannot be undone.')) return;
    setPending('delete');
    setError(null);
    try {
      const response = await fetch(`/api/items/${item.id}`, { method: 'DELETE' });
      if (!response.ok) {
        setError('Could not delete that item.');
        return;
      }
      router.push('/items');
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="space-y-6">
        <form onSubmit={save} className="space-y-4 rounded-card border border-line p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-2xs uppercase tracking-wider text-muted">
              {STATUS_LABELS[item.status]}
              {typeof item.confidence === 'number' &&
                ` · confidence ${Math.round(item.confidence * 100)}%`}
            </span>
            <div className="flex flex-wrap gap-2">
              {item.status === 'proposed' && (
                <button
                  type="button"
                  onClick={() => patch({ action: 'confirm' }, 'confirm')}
                  disabled={Boolean(pending)}
                  className={btnPrimary}
                >
                  <Check className="h-4 w-4" strokeWidth={1.5} />
                  Confirm
                </button>
              )}
              {item.status !== 'done' && item.status !== 'dismissed' && (
                <>
                  <button
                    type="button"
                    onClick={() => patch({ action: 'done' }, 'done')}
                    disabled={Boolean(pending)}
                    className={btnPrimary}
                  >
                    <Check className="h-4 w-4" strokeWidth={1.5} />
                    Done
                  </button>
                  <button
                    type="button"
                    onClick={() => patch({ action: 'snooze', snooze: 'tomorrow' }, 'snooze')}
                    disabled={Boolean(pending)}
                    className={btnSecondary}
                  >
                    <Clock className="h-4 w-4" strokeWidth={1.5} />
                    Snooze
                  </button>
                  <button
                    type="button"
                    onClick={() => patch({ action: 'dismiss' }, 'dismiss')}
                    disabled={Boolean(pending)}
                    className={btnGhost}
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} />
                    Dismiss
                  </button>
                </>
              )}
              {(item.status === 'done' || item.status === 'dismissed' || item.status === 'snoozed') && (
                <button
                  type="button"
                  onClick={() => patch({ action: 'reopen' }, 'reopen')}
                  disabled={Boolean(pending)}
                  className={btnSecondary}
                >
                  Reopen
                </button>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="item-title" className={labelClass}>
              Title
            </label>
            <input
              id="item-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className={`${inputClass} mt-1`}
              maxLength={160}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="item-kind" className={labelClass}>
                Kind
              </label>
              <select
                id="item-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as Item['kind'])}
                className={`${inputClass} mt-1`}
              >
                {ITEM_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="item-person" className={labelClass}>
                Person
              </label>
              <select
                id="item-person"
                value={personId}
                onChange={(event) => setPersonId(event.target.value)}
                className={`${inputClass} mt-1`}
              >
                <option value="">None</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="item-due" className={labelClass}>
                Due / starts
              </label>
              <input
                id="item-due"
                type="datetime-local"
                value={dueLocal}
                onChange={(event) => setDueLocal(event.target.value)}
                className={`${inputClass} mt-1 font-mono`}
              />
            </div>
            <div>
              <label htmlFor="item-ends" className={labelClass}>
                Ends (optional)
              </label>
              <input
                id="item-ends"
                type="datetime-local"
                value={endsLocal}
                onChange={(event) => setEndsLocal(event.target.value)}
                className={`${inputClass} mt-1 font-mono`}
              />
            </div>
            <div>
              <label htmlFor="item-location" className={labelClass}>
                Location
              </label>
              <input
                id="item-location"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                className={`${inputClass} mt-1`}
              />
            </div>
            <div>
              <label htmlFor="item-amount" className={labelClass}>
                Amount (USD)
              </label>
              <input
                id="item-amount"
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                className={`${inputClass} mt-1 font-mono`}
              />
            </div>
            <div>
              <label htmlFor="item-effort" className={labelClass}>
                Effort (minutes)
              </label>
              <input
                id="item-effort"
                type="number"
                min="5"
                max="1440"
                step="5"
                value={effort}
                onChange={(event) => setEffort(event.target.value)}
                className={`${inputClass} mt-1 font-mono`}
              />
            </div>
            <div>
              <label htmlFor="item-source" className={labelClass}>
                Source link
              </label>
              <input
                id="item-source"
                type="url"
                value={sourceUrl}
                onChange={(event) => setSourceUrl(event.target.value)}
                className={`${inputClass} mt-1`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="item-notes" className={labelClass}>
              Notes
            </label>
            <textarea
              id="item-notes"
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className={`${inputClass} mt-1 resize-y`}
            />
          </div>

          {error && (
            <p role="alert" className="rounded border border-ink bg-surface px-3 py-2 text-sm">
              {error}
            </p>
          )}
          <div className="flex items-center gap-3">
            <button type="submit" disabled={Boolean(pending)} className={btnPrimary}>
              {pending === 'save' && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
              Save changes
            </button>
            {message && <span className="text-xs text-muted">{message}</span>}
            <button
              type="button"
              onClick={remove}
              disabled={Boolean(pending)}
              className={`${btnGhost} ml-auto text-muted`}
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
              Delete
            </button>
          </div>
        </form>

        <section className="rounded-card border border-line p-4">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
            History
          </h2>
          {corrections.length === 0 ? (
            <p className="text-sm text-muted">No edits yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {corrections.map((c) => (
                <li key={c.id} className="border-b border-line pb-2 last:border-b-0 last:pb-0">
                  <span className="font-mono text-2xs uppercase tracking-wider text-muted">
                    {c.field}
                  </span>
                  <p className="mt-0.5 break-words">
                    <span className="text-muted line-through">{c.before ?? 'empty'}</span>{' '}
                    → {c.after ?? 'empty'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <aside className="space-y-4">
        {capture && (
          <section className="rounded-card border border-line p-4">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
              From the page
            </h2>
            {capture.pageTitle && <p className="text-sm font-medium">{capture.pageTitle}</p>}
            {capture.excerpt && (
              <p className="mt-1 line-clamp-4 text-xs leading-relaxed text-muted">
                {capture.excerpt}
              </p>
            )}
            {(capture.sourceUrl || item.sourceUrl) && (
              <a
                href={capture.sourceUrl ?? item.sourceUrl ?? undefined}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs underline underline-offset-2"
              >
                Open source
                <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
              </a>
            )}
            <p className="mt-2 font-mono text-2xs text-muted">
              Captured {formatDateTime(capture.createdAt, timezone, now)}
            </p>
          </section>
        )}

        {person && (
          <section className="rounded-card border border-line p-4">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
              Person
            </h2>
            <p className="text-sm font-medium">{person.name}</p>
            <p className="mt-1 text-xs text-muted">
              {person.lastContactedAt
                ? `Last contacted ${formatDateTime(person.lastContactedAt, timezone, now)}`
                : 'Not contacted yet'}
            </p>
          </section>
        )}

        <section className="rounded-card border border-line p-4">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
            Nudge schedule
          </h2>
          {nudges.length === 0 ? (
            <p className="text-sm text-muted">
              No nudges yet. Confirm the item to schedule them.
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {nudges.map((nudge) => (
                <li key={nudge.id}>
                  <p className="font-mono text-xs">
                    {formatDateTime(nudge.fireAt, timezone, now)}
                  </p>
                  <p className="text-xs text-muted">{nudge.text}</p>
                  <p className="font-mono text-2xs uppercase tracking-wider text-muted">
                    {nudge.sentAt ? 'Sent' : 'Planned'}
                    {nudge.action ? ` · ${nudge.action}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {blocks.length > 0 && (
          <section className="rounded-card border border-line p-4">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
              Plan blocks
            </h2>
            <ul className="space-y-2 text-sm">
              {blocks.map((block) => (
                <li key={block.id}>
                  <p className="font-mono text-xs">{formatDateTime(block.startsAt, timezone, now)}</p>
                  <p className="text-xs text-muted">
                    {block.minutes} min · {block.status}
                    {block.manual ? ' · moved by you' : ''}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {item.amountCents !== null && (
          <p className="text-sm">
            Amount: <span className="font-mono">{formatAmount(item.amountCents)}</span>
          </p>
        )}
      </aside>
    </div>
  );
}
