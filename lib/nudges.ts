import { addMinutes, atLocalTime, getZonedParts, isValidTimeZone } from './dates';
import type { ItemKind } from './types';

export interface NudgePlan {
  fireAt: Date;
  text: string;
  channel: 'push';
}

export interface ScheduleItemInput {
  kind: ItemKind;
  title: string;
  dueAt: string | null;
  endsAt?: string | null;
}

export interface ScheduleOptions {
  timezone: string;
  quietStart: string | null | undefined;
  quietEnd: string | null | undefined;
  now: Date;
}

function parseTimeToMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function isQuiet(minuteOfDay: number, start: number, end: number): boolean {
  if (start === end) return false;
  if (start > end) return minuteOfDay >= start || minuteOfDay < end;
  return minuteOfDay >= start && minuteOfDay < end;
}

/**
 * Moves a time out of the quiet window to the quiet-end hour, on the same or
 * next local day.
 */
export function moveOutOfQuietHours(
  date: Date,
  timezone: string,
  quietStart: string | null | undefined,
  quietEnd: string | null | undefined,
): Date {
  const start = parseTimeToMinutes(quietStart);
  const end = parseTimeToMinutes(quietEnd);
  if (start === null || end === null || start === end) return date;

  const parts = getZonedParts(date, timezone);
  const minuteOfDay = parts.hour * 60 + parts.minute;
  if (!isQuiet(minuteOfDay, start, end)) return date;

  const endHour = Math.floor(end / 60);
  const endMinute = end % 60;
  if (start > end && minuteOfDay < end) {
    // After midnight, before quiet end: same local day.
    return atLocalTime(date, timezone, endHour, endMinute);
  }
  const next = new Date(date.getTime() + 86_400_000);
  return atLocalTime(next, timezone, endHour, endMinute);
}

function localMorning(due: Date, timezone: string, daysOffset: number, hour = 9): Date {
  const shifted = new Date(due.getTime() + daysOffset * 86_400_000);
  return atLocalTime(shifted, timezone, hour, 0);
}

function nudgeText(kind: ItemKind, title: string, due: Date, fireAt: Date, now: Date): string {
  const short = title.length > 70 ? `${title.slice(0, 69)}…` : title;
  if (kind === 'event' && due.getTime() - fireAt.getTime() <= 2 * 3_600_000 + 60_000) {
    return `${short} starts in 2 hours`;
  }
  const days = Math.round(
    (Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate()) -
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) /
      86_400_000,
  );
  if (days <= 0) return `${short} is due today`;
  if (days === 1) return `${short} is due tomorrow`;
  return `${short} is due in ${days} days`;
}

/** Default lead times by kind, from the Margin spec. */
export function buildNudgeSchedule(
  item: ScheduleItemInput,
  options: ScheduleOptions,
): NudgePlan[] {
  if (!isValidTimeZone(options.timezone)) return [];
  const now = options.now;
  const timezone = options.timezone;
  const due = item.dueAt ? new Date(item.dueAt) : null;
  const validDue = due && !Number.isNaN(due.getTime()) ? due : null;

  const candidates: { fireAt: Date; kind: ItemKind; title: string; due: Date }[] = [];
  const add = (fireAt: Date, dueDate: Date) => {
    candidates.push({ fireAt, kind: item.kind, title: item.title, due: dueDate });
  };

  if (validDue) {
    switch (item.kind) {
      case 'deadline':
        add(localMorning(validDue, timezone, -3, 9), validDue);
        add(localMorning(validDue, timezone, -1, 9), validDue);
        add(localMorning(validDue, timezone, 0, 8), validDue);
        break;
      case 'event':
        add(localMorning(validDue, timezone, -1, 9), validDue);
        add(addMinutes(validDue, -120), validDue);
        break;
      case 'payment':
        add(localMorning(validDue, timezone, -3, 9), validDue);
        add(localMorning(validDue, timezone, 0, 9), validDue);
        break;
      case 'return':
        add(localMorning(validDue, timezone, -3, 9), validDue);
        break;
      case 'renewal':
        add(localMorning(validDue, timezone, -7, 9), validDue);
        add(localMorning(validDue, timezone, -1, 9), validDue);
        break;
      case 'errand':
        add(localMorning(validDue, timezone, -1, 9), validDue);
        add(localMorning(validDue, timezone, 0, 8), validDue);
        break;
      case 'followup':
      case 'promise':
      case 'read_later':
        add(localMorning(validDue, timezone, 0, 9), validDue);
        break;
    }
  } else if (
    item.kind === 'followup' ||
    item.kind === 'promise' ||
    item.kind === 'read_later'
  ) {
    const nextDay = new Date(now.getTime() + 86_400_000);
    const fireAt = atLocalTime(nextDay, timezone, 9, 0);
    add(fireAt, fireAt);
  }

  const planned = candidates
    .filter((candidate) => candidate.fireAt.getTime() > now.getTime())
    .map((candidate) => {
      const fireAt = moveOutOfQuietHours(
        candidate.fireAt,
        timezone,
        options.quietStart,
        options.quietEnd,
      );
      return {
        fireAt,
        text: nudgeText(candidate.kind, candidate.title, candidate.due, fireAt, now),
        channel: 'push' as const,
      };
    });

  if (planned.length === 0 && validDue && validDue.getTime() >= now.getTime()) {
    // All lead times have passed but the item is still ahead: send one reminder soon.
    const soon = moveOutOfQuietHours(
      addMinutes(now, 5),
      timezone,
      options.quietStart,
      options.quietEnd,
    );
    return [
      {
        fireAt: soon,
        text: nudgeText(item.kind, item.title, validDue, soon, now),
        channel: 'push',
      },
    ];
  }

  // Drop duplicates that collapsed into the same quiet-hour end time.
  const seen = new Set<number>();
  return planned.filter((plan) => {
    const key = plan.fireAt.getTime();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function snoozeUntil(
  choice: 'tonight' | 'tomorrow' | 'next_week',
  now: Date,
  timezone: string,
): Date {
  switch (choice) {
    case 'tonight':
      return atLocalTime(now, timezone, 20, 0).getTime() > now.getTime()
        ? atLocalTime(now, timezone, 20, 0)
        : atLocalTime(new Date(now.getTime() + 86_400_000), timezone, 20, 0);
    case 'tomorrow':
      return atLocalTime(new Date(now.getTime() + 86_400_000), timezone, 9, 0);
    case 'next_week':
      return atLocalTime(new Date(now.getTime() + 7 * 86_400_000), timezone, 9, 0);
  }
}
