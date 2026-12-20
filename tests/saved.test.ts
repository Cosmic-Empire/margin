import { describe, expect, it } from 'vitest';

import { safeNextPath } from '../lib/redirect';
import { buildSavedLabel } from '../lib/saved';
import type { SavedCapture, TimelineMoment } from '../lib/types';

const NY = 'America/New_York';
const NOW = new Date('2026-12-20T15:00:00.000Z'); // Sunday 10:00 in New York

function moment(overrides: Partial<TimelineMoment> = {}): TimelineMoment {
  return {
    id: 'moment-1',
    kind: 'event',
    summary: 'Job interview',
    eventAt: null,
    nudgeAt: '2026-12-26T15:00:00.000Z', // Saturday 10:00 in New York
    nudgeText: 'Ask Jake how the interview went',
    status: 'open',
    createdAt: NOW.toISOString(),
    ...overrides,
  };
}

function capture(
  personName: string,
  moments: TimelineMoment[] = [moment()],
): SavedCapture {
  return {
    person: { id: `person-${personName}`, name: personName },
    noteId: `note-${personName}`,
    newPerson: true,
    moments,
  };
}

describe('buildSavedLabel', () => {
  it('names one person and the next nudge day', () => {
    expect(buildSavedLabel([capture('Jake')], NOW, NY)).toBe(
      'Saved under Jake · nudge Sat',
    );
  });

  it('uses the first name and handles no nudge', () => {
    expect(
      buildSavedLabel(
        [capture('Mia Chen', [moment({ kind: 'fact', nudgeAt: null })])],
        NOW,
        NY,
      ),
    ).toBe('Saved under Mia');
  });

  it('says tomorrow when the nudge is the next day', () => {
    expect(
      buildSavedLabel(
        [capture('Jake', [moment({ nudgeAt: '2026-12-21T15:00:00.000Z' })])],
        NOW,
        NY,
      ),
    ).toBe('Saved under Jake · nudge tomorrow');
  });

  it('uses the earliest nudge for two people', () => {
    expect(
      buildSavedLabel(
        [
          capture('Jake', [moment({ nudgeAt: '2026-12-26T15:00:00.000Z' })]),
          capture('Mia', [
            moment({
              id: 'moment-2',
              kind: 'promise',
              nudgeAt: '2026-12-21T15:00:00.000Z',
            }),
          ]),
        ],
        NOW,
        NY,
      ),
    ).toBe('Saved under Jake and Mia · next nudge tomorrow');
  });

  it('summarises three or more people', () => {
    expect(
      buildSavedLabel(
        [capture('Jake'), capture('Mia'), capture('Sam')],
        NOW,
        NY,
      ),
    ).toBe('Saved under Jake and 2 others · next nudge Sat');
  });
});

describe('safeNextPath', () => {
  it('keeps internal paths', () => {
    expect(safeNextPath('/people/abc')).toBe('/people/abc');
    expect(safeNextPath('/today?welcome=1')).toBe('/today?welcome=1');
    expect(safeNextPath(null)).toBe('/today');
  });

  it('rejects external, protocol-relative and auth paths', () => {
    expect(safeNextPath('https://evil.example')).toBe('/today');
    expect(safeNextPath('//evil.example')).toBe('/today');
    expect(safeNextPath('/\\evil.example')).toBe('/today');
    expect(safeNextPath('/login')).toBe('/today');
    expect(safeNextPath('/auth/callback')).toBe('/today');
  });
});
