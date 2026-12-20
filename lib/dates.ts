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
    if (part.type !== 'literal') values[part.type] = Number(part.value);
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

/** Converts a wall-clock time in a time zone to the matching UTC instant. */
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
  if (secondOffset !== firstOffset) timestamp = guess - secondOffset;
  return new Date(timestamp);
}

/** Adds calendar days in the user's time zone, then lands on the given local hour. */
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

/** Sets the wall clock time on the same local calendar day. */
export function atLocalTime(date: Date, timeZone: string, hour: number, minute = 0): Date {
  const parts = getZonedParts(date, timeZone);
  return zonedDateTimeToUtc(
    { year: parts.year, month: parts.month, day: parts.day, hour, minute, second: 0 },
    timeZone,
  );
}

export function startOfDayInTimeZone(date: Date, timeZone: string): Date {
  return addDaysInTimeZone(date, 0, timeZone, 0, 0);
}

export function endOfDayInTimeZone(date: Date, timeZone: string): Date {
  return new Date(addDaysInTimeZone(date, 1, timeZone, 0, 0).getTime() - 1);
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function calendarDayNumber(date: Date, timeZone: string): number {
  const parts = getZonedParts(date, timeZone);
  return Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / DAY_MS);
}

/** Whole calendar days from `fromIso` to `toIso` in the user's time zone. */
export function calendarDayDiff(fromIso: string, toIso: string, timeZone: string): number {
  return (
    calendarDayNumber(new Date(toIso), timeZone) -
    calendarDayNumber(new Date(fromIso), timeZone)
  );
}

/** Calendar date as YYYY-MM-DD in the given time zone. */
export function localDateKey(date: Date, timeZone: string): string {
  const parts = getZonedParts(date, timeZone);
  const month = String(parts.month).padStart(2, '0');
  const day = String(parts.day).padStart(2, '0');
  return `${parts.year}-${month}-${day}`;
}

/** YYYY-MM-DD value for an <input type="datetime-local"> in a time zone. */
export function toDateTimeLocalValue(iso: string | null, timeZone: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const parts = getZonedParts(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

/** Reads an <input type="datetime-local"> value as local time in a time zone. */
export function fromDateTimeLocalValue(value: string, timeZone: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    return null;
  }
  return zonedDateTimeToUtc({ year, month, day, hour, minute }, timeZone).toISOString();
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
  return new Intl.DateTimeFormat(LOCALE, { timeZone, weekday: 'short' }).format(
    new Date(iso),
  );
}

export function formatMonthDay(iso: string, now: Date, timeZone: string): string {
  const parts = getZonedParts(new Date(iso), timeZone);
  const nowParts = getZonedParts(now, timeZone);
  const year = parts.year === nowParts.year ? '' : `, ${parts.year}`;
  return `${MONTHS_SHORT[parts.month - 1]} ${parts.day}${year}`;
}

export function formatDayLabel(iso: string, now: Date, timeZone: string): string {
  const diff = calendarDayDiff(now.toISOString(), iso, timeZone);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff < 7) return formatWeekdayShort(iso, timeZone);
  return formatMonthDay(iso, now, timeZone);
}

/** Monospace date and time label, e.g. "Thu, Dec 24 · 9:00 AM". */
export function formatDateTime(iso: string, timeZone: string, now?: Date): string {
  const date = new Date(iso);
  const time = new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
  if (now) return `${formatDayLabel(iso, now, timeZone)} · ${time}`;
  return `${formatWeekdayShort(iso, timeZone)}, ${formatMonthDay(iso, now ?? new Date(), timeZone)} · ${time}`;
}

export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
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

const ISO_LIKE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?)?(Z|[+-]\d{2}:?\d{2})?$/i;

/**
 * Parses an ISO-like timestamp. Values without an offset are read as local time
 * in the user's time zone. Returns a UTC ISO string, or null when invalid.
 */
export function parseTimestamp(value: unknown, timeZone: string): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return null;

  const match = ISO_LIKE.exec(text);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] === undefined ? 0 : Number(match[4]);
  const minute = match[5] === undefined ? 0 : Number(match[5]);
  const second = match[6] === undefined ? 0 : Number(match[6]);
  const zone = match[7];

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }

  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  if (zone) {
    const normalizedZone = /^[+-]\d{4}$/.test(zone)
      ? `${zone.slice(0, 3)}:${zone.slice(3)}`
      : zone.toUpperCase() === 'Z'
        ? 'Z'
        : zone;
    const parsed = Date.parse(
      `${match[1]}-${match[2]}-${match[3]}T${match[4] ?? '00'}:${match[5] ?? '00'}:${match[6] ?? '00'}${normalizedZone}`,
    );
    return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
  }

  return zonedDateTimeToUtc({ year, month, day, hour, minute, second }, timeZone).toISOString();
}
