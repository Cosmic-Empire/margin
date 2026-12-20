import { describe, expect, it } from 'vitest';

import {
  addDaysInTimeZone,
  calendarDayDiff,
  endOfDayInTimeZone,
  formatNoteContext,
  formatNudgeTiming,
  formatRelativeLastContacted,
  formatTodayDate,
  friendlyDayLabel,
  isValidTimeZone,
  tomorrowMorningInTimeZone,
  zonedDateTimeToUtc,
} from '../lib/dates';

const NY = 'America/New_York';
const NOW = new Date('2026-12-20T15:00:00.000Z'); // Sunday 10:00 in New York

describe('time zone math', () => {
  it('validates time zones', () => {
    expect(isValidTimeZone(NY)).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
  });

  it('converts local winter and summer times to UTC', () => {
    expect(
      zonedDateTimeToUtc(
        { year: 2026, month: 12, day: 26, hour: 10, minute: 0 },
        NY,
      ).toISOString(),
    ).toBe('2026-12-26T15:00:00.000Z');

    expect(
      zonedDateTimeToUtc(
        { year: 2026, month: 7, day: 4, hour: 10, minute: 0 },
        NY,
      ).toISOString(),
    ).toBe('2026-07-04T14:00:00.000Z');
  });

  it('adds calendar days across the spring DST change', () => {
    const beforeDst = new Date('2026-03-07T17:00:00.000Z'); // 12:00 EST
    expect(
      addDaysInTimeZone(beforeDst, 1, NY, 9, 0).toISOString(),
    ).toBe('2026-03-08T13:00:00.000Z'); // 09:00 EDT
  });

  it('finds the end of today and tomorrow morning in the user time zone', () => {
    expect(endOfDayInTimeZone(NOW, NY).toISOString()).toBe(
      '2026-12-21T04:59:59.999Z',
    );
    expect(tomorrowMorningInTimeZone(NOW, NY).toISOString()).toBe(
      '2026-12-21T14:00:00.000Z',
    );
  });

  it('counts calendar days rather than 24 hour blocks', () => {
    expect(
      calendarDayDiff(
        '2026-12-20T04:30:00.000Z', // Dec 19, 23:30 in New York
        '2026-12-20T06:00:00.000Z', // Dec 20, 01:00 in New York
        NY,
      ),
    ).toBe(1);
    expect(
      calendarDayDiff('2026-12-20T05:00:00.000Z', '2026-12-20T06:00:00.000Z', NY),
    ).toBe(0);
  });
});

describe('date labels', () => {
  it('formats the Today header date', () => {
    expect(formatTodayDate(NOW, NY)).toBe('Sunday, December 20');
  });

  it('builds short friendly day labels for confirmation chips', () => {
    expect(friendlyDayLabel('2026-12-20T20:00:00.000Z', NOW, NY)).toBe('today');
    expect(friendlyDayLabel('2026-12-21T14:00:00.000Z', NOW, NY)).toBe(
      'tomorrow',
    );
    expect(friendlyDayLabel('2026-12-26T15:00:00.000Z', NOW, NY)).toBe('Sat');
    expect(friendlyDayLabel('2027-01-05T15:00:00.000Z', NOW, NY)).toBe(
      'Jan 5, 2027',
    );
  });

  it('formats due and scheduled labels for nudge cards', () => {
    expect(formatNudgeTiming('2026-12-20T14:00:00.000Z', NOW, NY)).toBe(
      'Due today',
    );
    expect(formatNudgeTiming('2026-12-19T15:00:00.000Z', NOW, NY)).toBe(
      '1 day overdue',
    );
    expect(formatNudgeTiming('2026-12-17T15:00:00.000Z', NOW, NY)).toBe(
      '3 days overdue',
    );
    expect(formatNudgeTiming('2026-12-26T15:00:00.000Z', NOW, NY)).toBe(
      'Scheduled Sat',
    );
  });

  it('quotes the original note in the card context line', () => {
    expect(
      formatNoteContext(
        'Jake’s interview is Friday, he’s nervous',
        '2026-12-16T17:00:00.000Z', // Wednesday
        NOW,
        NY,
      ),
    ).toBe('You noted this Wed: Jake’s interview is Friday, he’s nervous');

    expect(
      formatNoteContext('Short note', '2026-11-30T17:00:00.000Z', NOW, NY),
    ).toBe('You noted this on Nov 30: Short note');
  });

  it('formats last contacted as days, weeks, months or years', () => {
    expect(formatRelativeLastContacted(null, NOW, NY)).toBe(
      'not contacted yet',
    );
    expect(
      formatRelativeLastContacted('2026-12-20T14:00:00.000Z', NOW, NY),
    ).toBe('last contacted today');
    expect(
      formatRelativeLastContacted('2026-12-19T14:00:00.000Z', NOW, NY),
    ).toBe('last contacted yesterday');
    expect(
      formatRelativeLastContacted('2026-12-08T15:00:00.000Z', NOW, NY),
    ).toBe('last contacted 12d ago');
    expect(
      formatRelativeLastContacted('2026-11-20T15:00:00.000Z', NOW, NY),
    ).toBe('last contacted 1mo ago');
  });
});
