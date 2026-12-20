import { clampText, getZonedParts, isValidTimeZone } from './dates';

/** Local reminder time, in the user's time zone. */
export const REMINDER_HOUR = 9;

export interface ReminderSchedule {
  timezone: string;
  reminderHour: number;
  lastSentOn: string | null;
}

export interface ReminderPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Calendar date as YYYY-MM-DD in the given time zone. */
export function localDateKey(date: Date, timeZone: string): string {
  const parts = getZonedParts(date, timeZone);
  const month = String(parts.month).padStart(2, '0');
  const day = String(parts.day).padStart(2, '0');
  return `${parts.year}-${month}-${day}`;
}

/**
 * A reminder is due at or after the reminder hour in the user's time zone,
 * once per local day. Using "at or after" lets a missed hourly run catch up.
 */
export function isReminderDue(
  schedule: ReminderSchedule,
  now: Date,
): boolean {
  if (!isValidTimeZone(schedule.timezone)) return false;
  if (
    !Number.isInteger(schedule.reminderHour) ||
    schedule.reminderHour < 0 ||
    schedule.reminderHour > 23
  ) {
    return false;
  }

  const parts = getZonedParts(now, schedule.timezone);
  if (parts.hour < schedule.reminderHour) return false;
  return schedule.lastSentOn !== localDateKey(now, schedule.timezone);
}

/** Short push text for the follow-ups due today. Null when there are none. */
export function buildReminderPayload(
  nudges: { nudgeText: string }[],
  now: Date,
  timeZone: string,
): ReminderPayload | null {
  const texts = nudges
    .map((nudge) => clampText(nudge.nudgeText, 120))
    .filter((text) => text.length > 0);

  if (texts.length === 0) return null;

  const title =
    texts.length === 1 ? 'One follow-up due' : `${texts.length} follow-ups due`;
  const body =
    texts.length === 1
      ? texts[0]
      : `${texts[0]} · +${texts.length - 1} more`;

  return {
    title,
    body: clampText(body, 180),
    url: '/today',
    tag: `orbit-daily-${localDateKey(now, timeZone)}`,
  };
}
