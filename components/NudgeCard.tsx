import Link from 'next/link';

import {
  calendarDayDiff,
  formatNoteContext,
  formatNudgeTiming,
} from '@/lib/dates';
import type { NudgeAction, NudgeItem } from '@/lib/types';
import { PersonAvatar } from './PersonAvatar';
import { CheckIcon, ClockIcon, Spinner, XIcon } from './icons';

interface NudgeCardProps {
  nudge: NudgeItem;
  nowIso: string;
  timezone: string;
  leaving?: boolean;
  pendingAction?: NudgeAction | null;
  onAction: (action: NudgeAction) => void;
  showPerson?: boolean;
}

export function NudgeCard({
  nudge,
  nowIso,
  timezone,
  leaving = false,
  pendingAction = null,
  onAction,
  showPerson = true,
}: NudgeCardProps) {
  const now = new Date(nowIso);
  const elapsed = calendarDayDiff(nudge.nudgeAt, nowIso, timezone);
  const isOverdue = elapsed > 0;
  const isDue = elapsed >= 0;
  const timing = formatNudgeTiming(nudge.nudgeAt, now, timezone);
  const context = nudge.note
    ? formatNoteContext(nudge.note.rawText, nudge.note.createdAt, now, timezone)
    : null;
  const disabled = Boolean(pendingAction) || leaving;

  return (
    <article
      className={`rounded-card border border-line bg-surface p-5 shadow-soft transition-all duration-300 ease-out ${
        leaving
          ? 'pointer-events-none translate-x-8 scale-[0.97] opacity-0'
          : 'translate-x-0 scale-100 opacity-100'
      }`}
    >
      <div className="flex items-start gap-3.5">
        {showPerson && (
          <Link
            href={`/people/${nudge.person.id}`}
            aria-label={`Open ${nudge.person.name}`}
            className="shrink-0 rounded-full transition hover:opacity-90"
          >
            <PersonAvatar name={nudge.person.name} size="md" />
          </Link>
        )}

        <div className="min-w-0 flex-1">
          <div
            className={`flex items-baseline gap-3 ${
              showPerson ? 'justify-between' : 'justify-end'
            }`}
          >
            {showPerson && (
              <Link
                href={`/people/${nudge.person.id}`}
                className="truncate rounded-sm font-display text-lg font-semibold text-ink underline-offset-4 transition hover:underline hover:decoration-accent hover:decoration-2"
              >
                {nudge.person.name}
              </Link>
            )}
            <span
              className={`shrink-0 text-xs font-medium ${
                isOverdue ? 'font-semibold text-ink' : 'text-muted'
              }`}
            >
              {timing}
            </span>
          </div>

          <p className="mt-1.5 text-balance font-display text-[1.35rem] font-medium leading-snug text-ink">
            {nudge.nudgeText}
          </p>

          {context && (
            <p className="mt-2.5 text-sm leading-relaxed text-muted">
              {context}
            </p>
          )}
        </div>
      </div>

      <div
        className={`mt-4 flex flex-wrap items-center gap-2 ${
          showPerson ? 'sm:pl-[3.625rem]' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => onAction('done')}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent shadow-soft transition hover:brightness-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pendingAction === 'done' ? (
            <Spinner className="h-4 w-4" />
          ) : (
            <CheckIcon className="h-4 w-4" />
          )}
          Texted
        </button>

        {isDue && (
          <button
            type="button"
            onClick={() => onAction('snooze')}
            disabled={disabled}
            title="Snooze until tomorrow"
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-background px-4 py-2.5 text-sm font-medium text-ink transition hover:border-muted/40 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pendingAction === 'snooze' ? (
              <Spinner className="h-4 w-4" />
            ) : (
              <ClockIcon className="h-4 w-4 text-muted" />
            )}
            Snooze
          </button>
        )}

        <button
          type="button"
          onClick={() => onAction('dismiss')}
          disabled={disabled}
          className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-2.5 text-sm font-medium text-muted transition hover:bg-background hover:text-ink active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pendingAction === 'dismiss' ? (
            <Spinner className="h-4 w-4" />
          ) : (
            <XIcon className="h-4 w-4" />
          )}
          Dismiss
        </button>
      </div>
    </article>
  );
}
