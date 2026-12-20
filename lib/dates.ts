const DAY_MS = 86_400_000;
const LOCALE = 'en-US';
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function isValidTimeZone(value: string): boolean {
  if (!value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat(LOCALE, { timeZone: value }).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

export function safeTimeZone(value: string | null | undefined): string {
  return value && isValidTimeZone(value) ? value : 'UTC';
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = partsFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(LOCALE, {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    partsFormatters.set(timeZone, formatter);
  }
  return formatter;
}

export function getZonedParts(date: Date, timeZone: string): ZonedParts {
  const values: Record<string, number> = {};
  for (const part of getPartsFormatter(timeZone).formatToParts(date)) {
    if (part.type !== 'literal') {
      values[part.type] = Number(part.value);
    }
  }

  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: (values.hour ?? 0) % 24,
    minute: values.minute ?? 0,
    second: values.second ?? 0,
  };
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = getZonedParts(date, timeZone);
  const wallAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  const rounded = Math.floor(date.getTime() / 1000) * 1000;
  return wallAsUtc - rounded;
}

/**
 * Converts a wall-clock time in a time zone to the matching UTC instant.
 */
export function zonedDateTimeToUtc(
  parts: Pick<ZonedParts, 'year' | 'month' | 'day' | 'hour' | 'minute'> & {
    second?: number;
  },
  timeZone: string,
): Date {
  const guess = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second ?? 0,
  );
  const firstOffset = getTimeZoneOffsetMs(new Date(guess), timeZone);
  let timestamp = guess - firstOffset;
  const secondOffset = getTimeZoneOffsetMs(new Date(timestamp), timeZone);
  if (secondOffset !== firstOffset) {
    timestamp = guess - secondOffset;
  }
  return new Date(timestamp);
}

/**
 * Adds calendar days in the user's time zone, then lands on the given local hour.
 */
export function addDaysInTimeZone(
  date: Date,
  days: number,
  timeZone: string,
  hour = 9,
  minute = 0,
): Date {
  const base = getZonedParts(date, timeZone);
  const shifted = new Date(Date.UTC(base.year, base.month - 1, base.day + days));

  return zonedDateTimeToUtc(
    {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hour,
      minute,
      second: 0,
    },
    timeZone,
  );
}

export function endOfDayInTimeZone(date: Date, timeZone: string): Date {
  return new Date(addDaysInTimeZone(date, 1, timeZone, 0, 0).getTime() - 1);
}

export function tomorrowMorningInTimeZone(date: Date, timeZone: string): Date {
  return addDaysInTimeZone(date, 1, timeZone, 9, 0);
}

function calendarDayNumber(iso: string, timeZone: string): number {
  const parts = getZonedParts(new Date(iso), timeZone);
  return Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / DAY_MS);
}

/**
 * Whole calendar days from `fromIso` to `toIso` in the user's time zone.
 * Positive when `toIso` falls on a later day.
 */
export function calendarDayDiff(
  fromIso: string,
  toIso: string,
  timeZone: string,
): number {
  return calendarDayNumber(toIso, timeZone) - calendarDayNumber(fromIso, timeZone);
}

export function clampText(text: string, maxLength: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

export function formatTodayDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatWeekdayShort(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    weekday: 'short',
  }).format(new Date(iso));
}

export function formatMonthDay(
  iso: string,
  now: Date,
  timeZone: string,
): string {
  const parts = getZonedParts(new Date(iso), timeZone);
  const nowParts = getZonedParts(now, timeZone);
  const year = parts.year === nowParts.year ? '' : `, ${parts.year}`;
  return `${MONTHS_SHORT[parts.month - 1]} ${parts.day}${year}`;
}

/**
 * A short, friendly day label for confirmation chips: "today", "tomorrow", "Sat" or "Dec 26".
 */
export function friendlyDayLabel(
  iso: string,
  now: Date,
  timeZone: string,
): string {
  const diff = calendarDayDiff(now.toISOString(), iso, timeZone);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff === -1) return 'yesterday';
  if (diff > 1 && diff < 7) return formatWeekdayShort(iso, timeZone);
  return formatMonthDay(iso, now, timeZone);
}

/**
 * Label for a NudgeCard: "Due today", "2 days overdue", "Tomorrow" or "Scheduled Sat".
 */
export function formatNudgeTiming(
  nudgeAt: string,
  now: Date,
  timeZone: string,
): string {
  const elapsed = calendarDayDiff(nudgeAt, now.toISOString(), timeZone);
  if (elapsed > 0) {
    return elapsed === 1 ? '1 day overdue' : `${elapsed} days overdue`;
  }
  if (elapsed === 0) return 'Due today';
  const ahead = -elapsed;
  if (ahead === 1) return 'Tomorrow';
  if (ahead < 7) return `Scheduled ${formatWeekdayShort(nudgeAt, timeZone)}`;
  return `Scheduled ${formatMonthDay(nudgeAt, now, timeZone)}`;
}

export function formatNoteContext(
  rawText: string,
  noteCreatedAt: string,
  now: Date,
  timeZone: string,
): string {
  const text = clampText(rawText, 180);
  const ago = calendarDayDiff(noteCreatedAt, now.toISOString(), timeZone);
  if (ago >= 0 && ago < 7) {
    return `You noted this ${formatWeekdayShort(noteCreatedAt, timeZone)}: ${text}`;
  }
  return `You noted this on ${formatMonthDay(noteCreatedAt, now, timeZone)}: ${text}`;
}

export function formatTimelineDate(
  iso: string,
  now: Date,
  timeZone: string,
): string {
  const ago = calendarDayDiff(iso, now.toISOString(), timeZone);
  if (ago === 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  return `${formatWeekdayShort(iso, timeZone)}, ${formatMonthDay(iso, now, timeZone)}`;
}

export function formatRelativeLastContacted(
  lastContactedAt: string | null,
  now: Date,
  timeZone: string,
): string {
  if (!lastContactedAt) return 'not contacted yet';
  const days = calendarDayDiff(
    lastContactedAt,
    now.toISOString(),
    timeZone,
  );
  if (days <= 0) return 'last contacted today';
  if (days === 1) return 'last contacted yesterday';
  if (days < 14) return `last contacted ${days}d ago`;
  if (days < 30) return `last contacted ${Math.floor(days / 7)}w ago`;
  if (days < 365) return `last contacted ${Math.floor(days / 30)}mo ago`;
  return `last contacted ${Math.floor(days / 365)}y ago`;
}

export function formatPromptNow(date: Date, timeZone: string): string {
  const day = new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
  const time = new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date);
  return `${day} at ${time}`;
}
