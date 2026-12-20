'use client';

import { Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { btnPrimary, btnSecondary } from './ui';

export function PlanActions() {
  const router = useRouter();
  const [pending, setPending] = useState<'generate' | 'clear' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run(kind: 'generate' | 'clear') {
    if (pending) return;
    setPending(kind);
    setMessage(null);
    try {
      const response = await fetch('/api/plan', { method: kind === 'generate' ? 'POST' : 'DELETE' });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(payload?.error ?? 'Could not update the plan.');
        return;
      }
      setMessage(
        kind === 'generate'
          ? `Planned ${payload?.created ?? 0} work blocks.`
          : 'Cleared generated blocks.',
      );
      router.refresh();
    } catch {
      setMessage('Could not reach the server.');
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => run('generate')} disabled={Boolean(pending)} className={btnPrimary}>
        {pending === 'generate' ? (
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
        ) : (
          <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
        )}
        Suggest blocks
      </button>
      <button type="button" onClick={() => run('clear')} disabled={Boolean(pending)} className={btnSecondary}>
        {pending === 'clear' ? (
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
        ) : (
          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
        )}
        Clear generated
      </button>
      {message && <span className="text-xs text-muted">{message}</span>}
    </div>
  );
}

export function BlockStatusButtons({ blockId }: { blockId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function update(status: 'done' | 'skipped' | 'planned') {
    if (pending) return;
    setPending(true);
    try {
      await fetch(`/api/plan/blocks/${blockId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (pending) return;
    setPending(true);
    try {
      await fetch(`/api/plan/blocks/${blockId}`, { method: 'DELETE' });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => update('done')}
        className="rounded border border-line px-1.5 py-0.5 font-mono text-2xs uppercase tracking-wider text-muted hover:text-ink disabled:opacity-40"
      >
        Done
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => update('skipped')}
        className="rounded border border-line px-1.5 py-0.5 font-mono text-2xs uppercase tracking-wider text-muted hover:text-ink disabled:opacity-40"
      >
        Skip
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={remove}
        aria-label="Delete block"
        className="rounded px-1 py-0.5 text-muted hover:text-ink disabled:opacity-40"
      >
        ×
      </button>
    </span>
  );
}
