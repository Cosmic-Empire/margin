import { describe, expect, it } from 'vitest';

import { isLikelyDuplicate, titleTokens } from '../lib/dedupe';

describe('isLikelyDuplicate', () => {
  it('merges differently worded titles for the same obligation', () => {
    expect(
      isLikelyDuplicate(
        { title: 'Return lab coat', kind: 'return', dueAt: null },
        { title: 'Return lab coat to bookstore', kind: 'return', dueAt: null },
      ),
    ).toBe(true);
    expect(
      isLikelyDuplicate(
        { title: 'Bio quiz', kind: 'deadline', dueAt: '2026-12-24T14:00:00.000Z' },
        { title: 'Bio quiz Thursday', kind: 'deadline', dueAt: '2026-12-24T15:00:00.000Z' },
      ),
    ).toBe(true);
  });

  it('keeps different items apart', () => {
    expect(
      isLikelyDuplicate(
        { title: 'Return lab coat', kind: 'return', dueAt: null },
        { title: 'Return library book', kind: 'return', dueAt: null },
      ),
    ).toBe(false);
    expect(
      isLikelyDuplicate(
        { title: 'Lab report 1', kind: 'deadline', dueAt: null },
        { title: 'Lab report 2', kind: 'deadline', dueAt: null },
      ),
    ).toBe(false);
    expect(
      isLikelyDuplicate(
        { title: 'Bio quiz', kind: 'deadline', dueAt: '2026-12-24T14:00:00.000Z' },
        { title: 'Bio quiz', kind: 'deadline', dueAt: '2026-12-30T14:00:00.000Z' },
      ),
    ).toBe(false);
    expect(
      isLikelyDuplicate(
        { title: 'Bio quiz', kind: 'deadline', dueAt: null },
        { title: 'Bio quiz', kind: 'event', dueAt: null },
      ),
    ).toBe(false);
  });

  it('ignores stop words, accents, and plurals in tokens', () => {
    expect(titleTokens('Return the Lab Coats!')).toEqual(['return', 'lab', 'coat']);
  });
});
