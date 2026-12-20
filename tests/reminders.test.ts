import { describe, expect, it } from 'vitest';

import {
  buildReminderPayload,
  isReminderDue,
  localDateKey,
} from '../lib/reminders';

describe('localDateKey', () => {
  it('uses the local calendar date, not the UTC date', () => {
    const lateUtc = new Date('2026-06-15T02:30:00.000Z');
    expect(localDateKey(lateUtc, 'America/New_York')).toBe('2026-06-14');
    expect(localDateKey(lateUtc, 'UTC')).toBe('2026-06-15');
    expect(localDateKey(lateUtc, 'Asia/Tokyo')).toBe('2026-06-15');
  });
});

describe('isReminderDue', () => {
  const schedule = {
    timezone: 'America/New_York',
    reminderHour: 9,
    lastSentOn: null,
  };

  it('is not due before 9:00 local time', () => {
    expect(isReminderDue(schedule, new Date('2026-06-15T12:30:00.000Z'))).toBe(
      false,
    ); // 08:30 in New York
  });

  it('is due at 9:00 local time', () => {
    expect(isReminderDue(schedule, new Date('2026-06-15T13:00:00.000Z'))).toBe(
      true,
    ); // 09:00 in New York
  });

  it('catches up after 9:00 when the hourly run was missed', () => {
    expect(isReminderDue(schedule, new Date('2026-06-15T16:20:00.000Z'))).toBe(
      true,
    ); // 12:20 in New York
  });

  it('sends only once per local day', () => {
    expect(
      isReminderDue(
        { ...schedule, lastSentOn: '2026-06-15' },
        new Date('2026-06-15T18:00:00.000Z'),
      ),
    ).toBe(false);
    expect(
      isReminderDue(
        { ...schedule, lastSentOn: '2026-06-14' },
        new Date('2026-06-15T13:05:00.000Z'),
      ),
    ).toBe(true);
  });

  it('uses each time zone to pick the hour and date', () => {
    const now = new Date('2026-06-15T13:30:00.000Z');
    expect(isReminderDue(schedule, now)).toBe(true); // 09:30 New York
    expect(
      isReminderDue({ ...schedule, timezone: 'America/Los_Angeles' }, now),
    ).toBe(false); // 06:30 Los Angeles
  });

  it('rejects a bad time zone or hour', () => {
    const now = new Date('2026-06-15T13:00:00.000Z');
    expect(isReminderDue({ ...schedule, timezone: 'Not/AZone' }, now)).toBe(false);
    expect(isReminderDue({ ...schedule, reminderHour: 24 }, now)).toBe(false);
    expect(isReminderDue({ ...schedule, reminderHour: -1 }, now)).toBe(false);
  });
});

describe('buildReminderPayload', () => {
  const now = new Date('2026-06-15T13:00:00.000Z');
  const timeZone = 'America/New_York';

  it('returns null when nothing is due', () => {
    expect(buildReminderPayload([], now, timeZone)).toBeNull();
    expect(
      buildReminderPayload([{ nudgeText: '   ' }], now, timeZone),
    ).toBeNull();
  });

  it('builds a single follow-up notification', () => {
    const payload = buildReminderPayload(
      [{ nudgeText: 'Ask Jake how the interview went' }],
      now,
      timeZone,
    );
    expect(payload).toEqual({
      title: 'One follow-up due',
      body: 'Ask Jake how the interview went',
      url: '/today',
      tag: 'orbit-daily-2026-06-15',
    });
  });

  it('summarizes several follow-ups', () => {
    const payload = buildReminderPayload(
      [
        { nudgeText: 'Ask Jake how the interview went' },
        { nudgeText: 'Check in on Mia' },
        { nudgeText: 'Wish Sam a happy birthday' },
      ],
      now,
      timeZone,
    );
    expect(payload?.title).toBe('3 follow-ups due');
    expect(payload?.body).toBe(
      'Ask Jake how the interview went · +2 more',
    );
  });
});
