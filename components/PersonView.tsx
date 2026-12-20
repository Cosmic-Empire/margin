'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  formatMonthDay,
  formatRelativeLastContacted,
  formatTimelineDate,
  friendlyDayLabel,
} from '@/lib/dates';
import { firstNameOf } from '@/lib/names';
import { buildSavedLabel } from '@/lib/saved';
import type {
  CaptureResponse,
  NudgeAction,
  NudgeItem,
  PersonDetailData,
  TimelineMoment,
} from '@/lib/types';
import { CaptureBar } from './CaptureBar';
import { MomentBadge } from './MomentBadge';
import { NudgeCard } from './NudgeCard';
import { MergeDialog, RenameDialog } from './PersonDialogs';
import { PersonAvatar } from './PersonAvatar';
import { UndoToast } from './UndoToast';
import {
  ArrowLeftIcon,
  MergeIcon,
  MoreHorizontalIcon,
  PencilIcon,
  XIcon,
} from './icons';

interface PersonViewProps {
  data: PersonDetailData;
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

function momentMeta(
  moment: TimelineMoment,
  now: Date,
  timezone: string,
): string {
  if (moment.status === 'done') return 'Texted';
  if (moment.status === 'dismissed') return 'Dismissed';
  if (moment.nudgeAt) {
    return `Nudge ${friendlyDayLabel(moment.nudgeAt, now, timezone)}`;
  }
  if (moment.eventAt) {
    return `Dated ${formatMonthDay(moment.eventAt, now, timezone)}`;
  }
  return 'Saved with the note';
}

export function PersonView({ data, nowIso, timezone }: PersonViewProps) {
  const router = useRouter();
  const [removedIds, setRemovedIds] = useState<Set<string>>(() => new Set());
  const [leavingIds, setLeavingIds] = useState<Set<string>>(() => new Set());
  const [pending, setPending] = useState<Record<string, NudgeAction>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoState | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<'rename' | 'merge' | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const now = new Date(nowIso);
  const person = data.person;
  const firstName = firstNameOf(person.name) || person.name;
  const openFollowUps: NudgeItem[] = data.openFollowUps.filter(
    (item) => !removedIds.has(item.id),
  );
  const timeline = data.timeline;

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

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

  const closeDialog = useCallback(() => setDialog(null), []);

  const handleRenamed = useCallback(() => {
    setDialog(null);
    router.refresh();
  }, [router]);

  const handleMerged = useCallback(
    (targetId: string) => {
      setDialog(null);
      router.replace(`/people/${targetId}`);
      router.refresh();
    },
    [router],
  );

  function openDialog(next: 'rename' | 'merge') {
    setMenuOpen(false);
    setDialog(next);
  }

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
    <div>
      <header className="mb-6">
        <div className="flex items-center justify-between">
          <Link
            href="/people"
            className="-ml-2 inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-medium text-muted transition hover:text-ink"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            People
          </Link>

          <div className="relative" ref={menuRef}>
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={`More options for ${person.name}`}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-soft transition hover:border-muted/40 hover:text-ink"
            >
              <MoreHorizontalIcon className="h-5 w-5" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Person options"
                className="absolute right-0 top-12 z-30 w-56 origin-top-right animate-fade-up rounded-card border border-line bg-surface p-1.5 shadow-lift"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => openDialog('rename')}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-ink transition hover:bg-background"
                >
                  <PencilIcon className="h-4 w-4 text-muted" />
                  Rename
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => openDialog('merge')}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-ink transition hover:bg-background"
                >
                  <MergeIcon className="h-4 w-4 text-muted" />
                  Merge with someone
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 flex items-center gap-4">
          <PersonAvatar name={person.name} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="break-words font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              {person.name}
            </h1>
            <p className="mt-1 text-sm font-medium text-muted">
              {formatRelativeLastContacted(
                person.lastContactedAt,
                now,
                timezone,
              )}
            </p>
          </div>
        </div>
      </header>

      {actionError && (
        <div
          role="alert"
          className="mb-5 flex animate-fade-up items-start gap-2 rounded-2xl border border-danger/25 bg-surface px-4 py-3 text-sm leading-relaxed text-danger shadow-soft"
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

      {openFollowUps.length > 0 && (
        <section aria-labelledby="open-followups-heading" className="mb-9">
          <div className="mb-3 flex items-baseline gap-2">
            <h2
              id="open-followups-heading"
              className="font-display text-xl font-semibold text-ink"
            >
              Open follow-ups
            </h2>
            <span className="text-sm font-medium text-muted">
              {openFollowUps.length}
            </span>
          </div>

          <ul className="space-y-3" aria-label="Open follow-ups">
            {openFollowUps.map((nudge) => (
              <li key={nudge.id}>
                <NudgeCard
                  nudge={nudge}
                  nowIso={nowIso}
                  timezone={timezone}
                  showPerson={false}
                  leaving={leavingIds.has(nudge.id)}
                  pendingAction={pending[nudge.id] ?? null}
                  onAction={(action) => handleAction(nudge.id, action)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section
        aria-label={`Add a note about ${person.name}`}
        className="mb-9"
      >
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
          Add something about {firstName}
        </h2>
        <CaptureBar
          timezone={timezone}
          personId={person.id}
          personName={person.name}
          placeholder={`What’s new with ${firstName}?`}
          onCaptured={handleCaptured}
        />
        {undoError && (
          <div
            role="alert"
            className="mt-2 animate-fade-up rounded-2xl border border-danger/25 bg-surface px-4 py-2.5 text-sm leading-relaxed text-danger shadow-soft"
          >
            {undoError}
          </div>
        )}
        {undo && (
          <UndoToast
            label={undo.label}
            onUndo={handleUndo}
            undoing={undoing}
            className="mt-2"
          />
        )}
      </section>

      <section aria-labelledby="timeline-heading">
        <div className="mb-4 flex items-baseline gap-2">
          <h2
            id="timeline-heading"
            className="font-display text-xl font-semibold text-ink"
          >
            Timeline
          </h2>
          {timeline.length > 0 && (
            <span className="text-sm font-medium text-muted">
              {timeline.length}
            </span>
          )}
        </div>

        {timeline.length === 0 ? (
          <div className="rounded-card border border-dashed border-line bg-surface/60 px-6 py-10 text-center">
            <p className="mx-auto max-w-xs text-sm leading-relaxed text-muted">
              No notes yet. Add the first thing you want to remember about{' '}
              {firstName}.
            </p>
          </div>
        ) : (
          <ol>
            {timeline.map((entry, index) => (
              <li key={entry.id} className="relative pb-6 pl-6 last:pb-0">
                {index < timeline.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1.5 left-[5px] top-4 w-px bg-line"
                  />
                )}
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full border-2 border-background bg-accent"
                />

                <time
                  dateTime={entry.createdAt}
                  className="block text-xs font-medium uppercase tracking-[0.12em] text-muted"
                >
                  {formatTimelineDate(entry.createdAt, now, timezone)}
                </time>

                <div className="mt-2 rounded-card border border-line bg-surface p-4 shadow-soft">
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-ink">
                    {entry.rawText}
                  </p>

                  {entry.moments.length > 0 && (
                    <ul className="mt-3.5 space-y-2.5 border-t border-line pt-3.5">
                      {entry.moments.map((moment) => (
                        <li key={moment.id} className="flex items-start gap-2.5">
                          <MomentBadge kind={moment.kind} />
                          <div className="min-w-0 flex-1">
                            <p className="break-words text-sm leading-relaxed text-ink">
                              {moment.summary}
                            </p>
                            <p className="mt-0.5 text-xs text-muted">
                              {momentMeta(moment, now, timezone)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {dialog === 'rename' && (
        <RenameDialog
          person={person}
          onClose={closeDialog}
          onRenamed={handleRenamed}
        />
      )}
      {dialog === 'merge' && (
        <MergeDialog
          person={person}
          others={data.allPeople}
          onClose={closeDialog}
          onMerged={handleMerged}
        />
      )}
    </div>
  );
}
