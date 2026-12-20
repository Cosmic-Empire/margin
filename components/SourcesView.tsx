'use client';

import { Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import type { SourceRow } from '@/lib/types';
import { btnGhost, btnPrimary, btnSecondary, inputClass, labelClass } from './ui';

interface TokenRow {
  id: string;
  label: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

export function SourcesView({
  sources,
  tokens,
  forwardingAddress,
  timezone,
}: {
  sources: SourceRow[];
  tokens: TokenRow[];
  forwardingAddress: string;
  timezone: string;
}) {
  const router = useRouter();
  const [tokenLabel, setTokenLabel] = useState('');
  const [newToken, setNewToken] = useState<string | null>(null);
  const [feedUrl, setFeedUrl] = useState('');
  const [feedLabel, setFeedLabel] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function createToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending('token');
    setError(null);
    setMessage(null);
    try {
      const response = await fetch('/api/tokens', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ label: tokenLabel || 'API token' }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(payload?.error ?? 'Could not create that token.');
        return;
      }
      setNewToken(payload.token);
      setTokenLabel('');
      router.refresh();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setPending(null);
    }
  }

  async function revokeToken(id: string) {
    if (pending) return;
    setPending(id);
    try {
      await fetch('/api/tokens', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  async function addFeed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !feedUrl.trim()) return;
    setPending('feed');
    setError(null);
    setMessage(null);
    try {
      const response = await fetch('/api/sources', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'canvas_feed', url: feedUrl, label: feedLabel }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(payload?.error ?? 'Could not add that feed.');
        return;
      }
      setFeedUrl('');
      setFeedLabel('');
      setMessage('Feed added. Sync it to pull events into your inbox.');
      router.refresh();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setPending(null);
    }
  }

  async function syncSource(id: string) {
    if (pending) return;
    setPending(id);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/sources/${id}/sync`, { method: 'POST' });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(payload?.error ?? 'Could not sync that feed.');
        return;
      }
      setMessage(`Synced. Added ${payload.added} new items, skipped ${payload.skipped} duplicates.`);
      router.refresh();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setPending(null);
    }
  }

  async function removeSource(id: string) {
    if (pending) return;
    setPending(id);
    try {
      await fetch('/api/sources', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  const formatWhen = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat('en-US', {
          timeZone: timezone,
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        }).format(new Date(iso))
      : 'Never';

  return (
    <div className="space-y-8">
      {error && (
        <p role="alert" className="rounded border border-ink bg-surface px-3 py-2 text-sm">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="rounded border border-line bg-surface px-3 py-2 text-sm">
          {message}
        </p>
      )}

      <section className="rounded-card border border-line p-4">
        <h2 className="text-sm font-semibold">Forwarding address</h2>
        <p className="mt-1 text-sm text-muted">
          Forward an email here and Margin reads it for obligations. (Email intake is wired in a later step.)
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="rounded border border-line bg-surface px-2 py-1.5 font-mono text-xs">
            {forwardingAddress}
          </code>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => {
              navigator.clipboard?.writeText(forwardingAddress);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </section>

      <section className="rounded-card border border-line p-4">
        <h2 className="text-sm font-semibold">Canvas calendar feed</h2>
        <p className="mt-1 text-sm text-muted">
          In Canvas: Calendar → Calendar Feed. Paste the link here. Sync pulls events in as items to review.
        </p>
        <form onSubmit={addFeed} className="mt-3 space-y-3">
          <div>
            <label htmlFor="feed-url" className={labelClass}>
              Feed link
            </label>
            <input
              id="feed-url"
              type="url"
              value={feedUrl}
              onChange={(event) => setFeedUrl(event.target.value)}
              placeholder="https://school.instructure.com/feeds/calendar.ics?…"
              className={`${inputClass} mt-1`}
            />
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[12rem] flex-1">
              <label htmlFor="feed-label" className={labelClass}>
                Label (optional)
              </label>
              <input
                id="feed-label"
                value={feedLabel}
                onChange={(event) => setFeedLabel(event.target.value)}
                placeholder="Bio 101"
                className={`${inputClass} mt-1`}
              />
            </div>
            <button type="submit" disabled={pending === 'feed' || !feedUrl.trim()} className={btnPrimary}>
              {pending === 'feed' ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              ) : (
                <Plus className="h-4 w-4" strokeWidth={1.5} />
              )}
              Add feed
            </button>
          </div>
        </form>

        {sources.length > 0 && (
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {sources
              .filter((source) => source.type === 'canvas_feed' || source.type === 'calendar')
              .map((source) => (
                <li key={source.id} className="flex flex-wrap items-center gap-2 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {source.label ?? 'Calendar feed'}
                    </p>
                    <p className="truncate font-mono text-2xs text-muted">
                      {typeof source.config.url === 'string' ? source.config.url : ''}
                    </p>
                    <p className="font-mono text-2xs text-muted">
                      Last synced: {formatWhen(source.lastSyncedAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => syncSource(source.id)}
                    disabled={Boolean(pending)}
                    className={btnSecondary}
                  >
                    {pending === source.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                    ) : (
                      <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
                    )}
                    Sync now
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSource(source.id)}
                    disabled={Boolean(pending)}
                    aria-label="Remove feed"
                    className={btnGhost}
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </li>
              ))}
          </ul>
        )}
      </section>

      <section className="rounded-card border border-line p-4">
        <h2 className="text-sm font-semibold">API tokens</h2>
        <p className="mt-1 text-sm text-muted">
          Use a token with <code className="font-mono text-xs">POST /api/capture</code>, the browser
          extension setup, or the iCal feed at
          <code className="font-mono text-xs">/api/plan/ical?token=…</code> from a Shortcut, script, or
          app.
        </p>
        <form onSubmit={createToken} className="mt-3 flex flex-wrap items-end gap-2">
          <div className="min-w-[12rem] flex-1">
            <label htmlFor="token-label" className={labelClass}>
              Label
            </label>
            <input
              id="token-label"
              value={tokenLabel}
              onChange={(event) => setTokenLabel(event.target.value)}
              placeholder="iPhone shortcut"
              className={`${inputClass} mt-1`}
            />
          </div>
          <button type="submit" disabled={pending === 'token'} className={btnPrimary}>
            {pending === 'token' ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <Plus className="h-4 w-4" strokeWidth={1.5} />
            )}
            Create token
          </button>
        </form>

        {newToken && (
          <div className="mt-3 rounded border border-ink bg-surface p-3">
            <p className="text-xs font-medium">Copy this token now. It is shown only once.</p>
            <code className="mt-2 block break-all font-mono text-xs">{newToken}</code>
          </div>
        )}

        {tokens.length > 0 && (
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {tokens.map((token) => (
              <li key={token.id} className="flex items-center gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{token.label ?? 'API token'}</p>
                  <p className="font-mono text-2xs text-muted">
                    Created {formatWhen(token.createdAt)} · Used {formatWhen(token.lastUsedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => revokeToken(token.id)}
                  disabled={Boolean(pending)}
                  className={btnGhost}
                >
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
