'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { formatTodayDate } from '@/lib/dates';
import { buildSavedLabel } from '@/lib/saved';
import type {
  CaptureResponse,
  NudgeAction,
  NudgeItem,
} from '@/lib/types';
import { CaptureBar } from './CaptureBar';
import { LogoMark } from './Logo';
import { NudgeCard } from './NudgeCard';
import { UndoToast } from './UndoToast';
import { XIcon } from './icons';

interface TodayViewProps {
  initialNudges: NudgeItem[];
  nowIso: string;
  timezone: string;
}

interface UndoState {
  label: string;
  undo: CaptureResponse['undo'];
  captures: CaptureResponse['captures'];
}

const REMOVE_DELAY_MS = 240;
const UNDO_VISIBLE_MS = 10000;
const ERROR_VISIBLE_MS = 6000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(payload: unknown, fallback: string): string {
  return isRecord(payload) && typeof payload.error === 'string'
    ? payload.error
    : fallback;
}

export function TodayView({ initialNudges, nowIso, timezone }: TodayViewProps) {
  const router = useRouter();
  const [removedIds, setRemovedIds] = useState<Set<string>>(() => new Set());
  const [leavingIds, setLeavingIds] = useState<Set<string>>(() => new Set());
  const [pending, setPending] = useState<Record<string, NudgeAction>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoState | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);

  const nudges = initialNudges.filter((nudge) => !removedIds.has(nudge.id));
  const today = formatTodayDate(new Date(nowIso), timezone);

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), UNDO_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [undo]);

  useEffect(() => {
    if (!actionError) return;
    const timer = window.setTimeout(
      () => setActionError(null),
      ERROR_VISIBLE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [actionError]);

  async function handleAction(id: string, action: NudgeAction) {
    if (pending[id] || leavingIds.has(id) || removedIds.has(id)) return;

    setActionError(null);
    setPending((previous) => ({ ...previous, [id]: action }));
    setLeavingIds((previous) => new Set(previous).add(id));

    try {
      const response = await fetch(`/api/moments/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, timezone }),
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          errorMessage(
            payload,
            'Could not update that follow-up. Please try again.',
          ),
        );
      }

      // Give the fade-and-slide time to finish before removing the card.
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, REMOVE_DELAY_MS);
      });

      setRemovedIds((previous) => new Set(previous).add(id));
      setLeavingIds((previous) => {
        const next = new Set(previous);
        next.delete(id);
        return next;
      });
      router.refresh();
    } catch (error) {
      setLeavingIds((previous) => {
        const next = new Set(previous);
        next.delete(id);
        return next;
      });
      setActionError(
        error instanceof Error
          ? error.message
          : 'Could not update that follow-up. Please try again.',
      );
    } finally {
      setPending((previous) => {
        const next = { ...previous };
        delete next[id];
        return next;
      });
    }
  }

  function handleCaptured(response: CaptureResponse) {
    setUndoError(null);
    setUndo({
      label: buildSavedLabel(response.captures, new Date(), timezone),
      undo: response.undo,
      captures: response.captures,
    });
    router.refresh();
  }

  async function handleUndo() {
    if (!undo || undoing) return;

    const current = undo;
    setUndoing(true);
    setUndoError(null);

    try {
      const response = await fetch('/api/capture', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(current.undo),
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          errorMessage(payload, 'Could not undo that note. Please try again.'),
        );
      }

      const momentIds = current.captures.flatMap((capture) =>
        capture.moments.map((moment) => moment.id),
      );
      if (momentIds.length > 0) {
        setRemovedIds((previous) => {
          const next = new Set(previous);
          momentIds.forEach((id) => next.add(id));
          return next;
        });
      }
      setUndo(null);
      router.refresh();
    } catch (error) {
      setUndoError(
        error instanceof Error
          ? error.message
          : 'Could not undo that note. Please try again.',
      );
    } finally {
      setUndoing(false);
    }
  }

  return (
    <div className="pb-24 md:pb-20">
      <header className="mb-6">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          Today
        </h1>
        <p className="mt-1.5 text-sm font-medium text-muted">{today}</p>
      </header>

      {actionError && (
        <div
          role="alert"
          className="mb-4 flex animate-fade-up items-start gap-2 rounded-2xl border border-danger/25 bg-surface px-4 py-3 text-sm leading-relaxed text-danger shadow-soft"
        >
          <span className="min-w-0 flex-1">{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="-mr-1 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition hover:bg-danger/10"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {nudges.length === 0 ? (
        <section className="rounded-card border border-dashed border-line bg-surface/60 px-6 py-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent/10">
            <LogoMark className="h-9 w-9 text-accent" />
          </div>
          <p className="mx-auto mt-4 max-w-xs font-display text-xl leading-snug text-ink">
            No one to catch up with today.{' '}
            <span className="mt-1 block font-sans text-sm leading-relaxed text-muted">
              Add something below.
            </span>
          </p>
        </section>
      ) : (
        <ul className="space-y-4" aria-label="Follow-ups due today">
          {nudges.map((nudge) => (
            <li key={nudge.id}>
              <NudgeCard
                nudge={nudge}
                nowIso={nowIso}
                timezone={timezone}
                leaving={leavingIds.has(nudge.id)}
                pendingAction={pending[nudge.id] ?? null}
                onAction={(action) => handleAction(nudge.id, action)}
              />
            </li>
          ))}
        </ul>
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 md:bottom-0">
        <div className="pointer-events-auto mx-auto w-full max-w-2xl bg-gradient-to-t from-background via-background/95 to-transparent px-4 pb-3 pt-8 sm:px-6 md:pb-6">
          {undoError && (
            <div
              role="alert"
              className="mb-2 animate-fade-up rounded-2xl border border-danger/25 bg-surface px-4 py-2.5 text-sm leading-relaxed text-danger shadow-soft"
            >
              {undoError}
            </div>
          )}
          {undo && (
            <UndoToast
              label={undo.label}
              onUndo={handleUndo}
              undoing={undoing}
              className="mb-2"
            />
          )}
          <CaptureBar timezone={timezone} onCaptured={handleCaptured} />
        </div>
      </div>
    </div>
  );
}
