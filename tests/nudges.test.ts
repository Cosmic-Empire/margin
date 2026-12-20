import { describe, expect, it } from 'vitest';

import { buildNudgeSchedule, moveOutOfQuietHours, snoozeUntil } from '../lib/nudges';

const NY = 'America/New_York';
const NOW = new Date('2026-12-20T15:00:00.000Z'); // Sunday 10:00 in New York
const base = { timezone: NY, quietStart: '22:00', quietEnd: '07:00', now: NOW };

describe('buildNudgeSchedule', () => {
  it('schedules deadline nudges 3 days before, 1 day before, and the morning of', () => {
    const plans = buildNudgeSchedule(
      { kind: 'deadline', title: 'Bio quiz', dueAt: '2026-12-24T09:00:00-05:00' },
      base,
    );
    expect(plans.map((p) => p.fireAt.toISOString())).toEqual([
      '2026-12-21T14:00:00.000Z', // Dec 21 09:00 EST
      '2026-12-23T14:00:00.000Z', // Dec 23 09:00 EST
      '2026-12-24T13:00:00.000Z', // Dec 24 08:00 EST
    ]);
    expect(plans[0].text).toContain('Bio quiz');
  });

  it('schedules event nudges 1 day before and 2 hours before', () => {
    const plans = buildNudgeSchedule(
      { kind: 'event', title: 'Dentist', dueAt: '2026-12-24T15:00:00-05:00' },
      base,
    );
    const times = plans.map((p) => p.fireAt.toISOString());
    expect(times).toContain('2026-12-23T14:00:00.000Z');
    expect(times).toContain('2026-12-24T18:00:00.000Z');
  });

  it('drops past nudges and keeps future ones', () => {
    const plans = buildNudgeSchedule(
      { kind: 'payment', title: 'Tuition', dueAt: '2026-12-20T20:00:00-05:00' },
      base,
    );
    expect(plans.length).toBeGreaterThan(0);
    for (const plan of plans) expect(plan.fireAt.getTime()).toBeGreaterThan(NOW.getTime());
  });

  it('adds a follow-up nudge the next morning when there is no date', () => {
    const plans = buildNudgeSchedule(
      { kind: 'followup', title: 'Ask Mia about the link', dueAt: null },
      base,
    );
    expect(plans).toHaveLength(1);
    expect(plans[0].fireAt.toISOString()).toBe('2026-12-21T14:00:00.000Z');
  });

  it('returns nothing for an item already past due with all leads passed', () => {
    const plans = buildNudgeSchedule(
      { kind: 'renewal', title: 'Gym', dueAt: '2026-12-01T09:00:00-05:00' },
      base,
    );
    expect(plans).toEqual([]);
  });

  it('moves quiet-hour nudges to quiet end', () => {
    // Event at 01:00 local: 2 hours before = 23:00 local (quiet) and 1 day before 09:00.
    const plans = buildNudgeSchedule(
      { kind: 'event', title: 'Red-eye', dueAt: '2026-12-24T01:00:00-05:00' },
      base,
    );
    const moved = plans.find((p) => p.fireAt.toISOString() === '2026-12-24T12:00:00.000Z');
    expect(moved).toBeTruthy(); // 07:00 EST quiet end
  });
});

describe('moveOutOfQuietHours', () => {
  it('leaves daytime alone', () => {
    const date = new Date('2026-12-24T15:00:00.000Z'); // 10:00 EST
    expect(moveOutOfQuietHours(date, NY, '22:00', '07:00').toISOString()).toBe(date.toISOString());
  });

  it('moves late evening to 07:00 next day', () => {
    const date = new Date('2026-12-25T03:00:00.000Z'); // 22:00 EST Dec 24
    expect(moveOutOfQuietHours(date, NY, '22:00', '07:00').toISOString()).toBe(
      '2026-12-25T12:00:00.000Z',
    );
  });

  it('moves after midnight to 07:00 the same day', () => {
    const date = new Date('2026-12-25T08:00:00.000Z'); // 03:00 EST Dec 25
    expect(moveOutOfQuietHours(date, NY, '22:00', '07:00').toISOString()).toBe(
      '2026-12-25T12:00:00.000Z',
    );
  });
});

describe('snoozeUntil', () => {
  it('picks tomorrow 9:00 for tomorrow', () => {
    expect(snoozeUntil('tomorrow', NOW, NY).toISOString()).toBe('2026-12-21T14:00:00.000Z');
  });

  it('picks tonight 20:00 when still ahead', () => {
    expect(snoozeUntil('tonight', NOW, NY).toISOString()).toBe('2026-12-21T01:00:00.000Z');
  });

  it('picks next week 9:00', () => {
    expect(snoozeUntil('next_week', NOW, NY).toISOString()).toBe('2026-12-27T14:00:00.000Z');
  });
});
