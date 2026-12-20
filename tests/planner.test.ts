import { describe, expect, it } from 'vitest';

import { dedupeKey } from '../lib/dedupe';
import { parseTimestamp } from '../lib/dates';
import { planWork } from '../lib/planner';
import { buildIcs } from '../lib/ical';

const NY = 'America/New_York';
const NOW = new Date('2026-12-20T15:00:00.000Z'); // Sunday 10:00 in New York

describe('planWork', () => {
  it('works backward from the deadline with 45 minute sessions', () => {
    const result = planWork(
      {
        id: 'i1',
        kind: 'deadline',
        title: 'Essay',
        dueAt: '2026-12-25T09:00:00-05:00',
        effortMinutes: 90,
      },
      { timezone: NY, now: NOW, dailyCapacityMinutes: 120, busy: [] },
    );
    expect(result.blocks).toHaveLength(2);
    expect(result.blocks.every((b) => b.minutes === 45)).toBe(true);
    expect(result.blocks[0].startsAt < result.blocks[1].startsAt).toBe(true);
    expect(result.startBy).toBe(result.blocks[0].startsAt);
    // All blocks land before the due date and after now.
    for (const block of result.blocks) {
      expect(Date.parse(block.startsAt)).toBeGreaterThanOrEqual(NOW.getTime());
      expect(Date.parse(block.startsAt)).toBeLessThan(Date.parse('2026-12-25T09:00:00-05:00'));
    }
  });

  it('spreads work around busy blocks', () => {
    const busyStart = '2026-12-23T17:00:00-05:00';
    const result = planWork(
      {
        id: 'i2',
        kind: 'deadline',
        title: 'Lab',
        dueAt: '2026-12-24T09:00:00-05:00',
        effortMinutes: 45,
      },
      {
        timezone: NY,
        now: NOW,
        dailyCapacityMinutes: 120,
        busy: [{ startsAt: busyStart, minutes: 60 }],
      },
    );
    expect(result.blocks).toHaveLength(1);
    expect(result.blocks[0].startsAt).not.toBe(busyStart);
  });

  it('returns no blocks for an undated item', () => {
    const result = planWork(
      { id: 'i3', kind: 'deadline', title: 'Someday', dueAt: null, effortMinutes: 60 },
      { timezone: NY, now: NOW, dailyCapacityMinutes: 120, busy: [] },
    );
    expect(result.blocks).toEqual([]);
    expect(result.startBy).toBeNull();
  });
});

describe('dedupeKey', () => {
  it('is stable for the same normalized item and differs by kind or date', () => {
    const a = dedupeKey({ title: 'Bio Quiz!', kind: 'deadline', dueAt: '2026-12-24T14:00:00Z', sourceUrl: 'https://canvas.example/courses/1' });
    const b = dedupeKey({ title: 'bio   quiz', kind: 'deadline', dueAt: '2026-12-24T09:00:00Z', sourceUrl: 'https://canvas.example/courses/1' });
    const c = dedupeKey({ title: 'Bio Quiz', kind: 'event', dueAt: '2026-12-24T14:00:00Z', sourceUrl: 'https://canvas.example/courses/1' });
    const d = dedupeKey({ title: 'Bio Quiz', kind: 'deadline', dueAt: '2026-12-25T14:00:00Z', sourceUrl: 'https://canvas.example/courses/1' });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).not.toBe(d);
  });
});

describe('parseTimestamp', () => {
  it('reads offsets as-is and offset-less values in the user timezone', () => {
    expect(parseTimestamp('2026-12-25T14:00:00-05:00', NY)).toBe('2026-12-25T19:00:00.000Z');
    expect(parseTimestamp('2026-12-24T09:30', NY)).toBe('2026-12-24T14:30:00.000Z');
    expect(parseTimestamp('2026-02-31', NY)).toBeNull();
    expect(parseTimestamp('soon', NY)).toBeNull();
  });
});

describe('buildIcs', () => {
  it('builds a valid calendar with escaped text', () => {
    const ics = buildIcs([
      {
        uid: 'item-1@margin',
        title: 'Bio quiz, units 1;2',
        startsAt: '2026-12-24T14:00:00.000Z',
        minutes: 45,
      },
    ]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Bio quiz\\, units 1\\;2');
    expect(ics).toContain('DTSTART:20261224T140000Z');
    expect(ics).toContain('DTEND:20261224T144500Z');
  });
});
