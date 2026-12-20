function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function icsDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export interface IcsEvent {
  uid: string;
  title: string;
  startsAt: string;
  minutes?: number;
  endsAt?: string | null;
  url?: string | null;
  description?: string | null;
}

export function buildIcs(events: IcsEvent[], calendarName = 'Margin'): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Margin//Margin//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeIcs(calendarName)}`,
  ];

  for (const event of events) {
    const start = new Date(event.startsAt);
    if (Number.isNaN(start.getTime())) continue;
    const end = event.endsAt
      ? new Date(event.endsAt)
      : new Date(start.getTime() + (event.minutes ?? 30) * 60_000);
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeIcs(event.uid)}`);
    lines.push(`DTSTAMP:${icsDate(new Date())}`);
    lines.push(`DTSTART:${icsDate(start)}`);
    lines.push(`DTEND:${icsDate(end)}`);
    lines.push(`SUMMARY:${escapeIcs(event.title)}`);
    if (event.url) lines.push(`URL:${escapeIcs(event.url)}`);
    if (event.description) {
      lines.push(`DESCRIPTION:${escapeIcs(event.description)}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
