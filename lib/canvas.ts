import { parseTimestamp, zonedDateTimeToUtc } from './dates';

export interface CanvasEvent {
  uid: string;
  title: string;
  startsAt: string | null;
  endsAt: string | null;
  location: string | null;
  notes: string | null;
}

function unfoldLines(text: string): string[] {
  const raw = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];
  for (const line of raw) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && lines.length > 0) {
      lines[lines.length - 1] += line.slice(1);
    } else {
      lines.push(line);
    }
  }
  return lines;
}

function parseIcsDate(
  value: string,
  params: string,
  timezone: string,
): string | null {
  const clean = value.trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(clean);
  if (dateOnly) {
    const iso = `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}T09:00:00`;
    return parseTimestamp(iso, timezone);
  }
  const dateTime = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(clean);
  if (!dateTime) return parseTimestamp(clean, timezone);
  const year = Number(dateTime[1]);
  const month = Number(dateTime[2]);
  const day = Number(dateTime[3]);
  const hour = Number(dateTime[4]);
  const minute = Number(dateTime[5]);
  const second = Number(dateTime[6]);
  if (dateTime[7] === 'Z') {
    return new Date(Date.UTC(year, month - 1, day, hour, minute, second)).toISOString();
  }
  // Floating time: treat as the user's time zone (TZID is often the school's,
  // which is close enough for a first pass and editable in review).
  if (params.includes('TZID=')) {
    const match = /TZID=([^;:]+)/.exec(params);
    const tz = match?.[1];
    if (tz) {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
        return zonedDateTimeToUtc({ year, month, day, hour, minute, second }, tz).toISOString();
      } catch {
        // fall through to user timezone
      }
    }
  }
  return zonedDateTimeToUtc({ year, month, day, hour, minute, second }, timezone).toISOString();
}

/** Parses VEVENT blocks from an iCal feed. No LLM needed. */
export function parseIcsFeed(text: string, timezone: string): CanvasEvent[] {
  const lines = unfoldLines(text);
  const events: CanvasEvent[] = [];
  let current: Partial<CanvasEvent> & { startRaw?: string | null; endRaw?: string | null } | null =
    null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      if (current && current.title && current.uid) {
        events.push({
          uid: current.uid,
          title: current.title,
          startsAt: current.startRaw
            ? parseIcsDate(current.startRaw, '', timezone)
            : null,
          endsAt: current.endRaw ? parseIcsDate(current.endRaw, '', timezone) : null,
          location: current.location ?? null,
          notes: current.notes ?? null,
        });
      }
      current = null;
      continue;
    }
    if (!current) continue;

    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const left = line.slice(0, colon);
    const value = line.slice(colon + 1);
    const [name, ...paramParts] = left.split(';');
    const params = paramParts.join(';');

    switch (name) {
      case 'UID':
        current.uid = value;
        break;
      case 'SUMMARY':
        current.title = value.replace(/\\,/g, ',').replace(/\\n/g, ' ').trim();
        break;
      case 'DESCRIPTION':
        current.notes = value.replace(/\\n/g, ' ').replace(/\\,/g, ',').trim() || null;
        break;
      case 'LOCATION':
        current.location = value.replace(/\\,/g, ',').trim() || null;
        break;
      case 'DTSTART':
        current.startRaw = parseIcsDate(value, params, timezone);
        break;
      case 'DTEND':
        current.endRaw = parseIcsDate(value, params, timezone);
        break;
    }
  }
  return events;
}
