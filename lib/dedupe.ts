/** Deterministic dedupe key: normalized title, kind, date, and source URL. */
export function dedupeKey(input: {
  title: string;
  kind: string;
  dueAt: string | null;
  sourceUrl: string | null;
}): string {
  const title = normalizeTitle(input.title);
  const datePart = input.dueAt ? input.dueAt.slice(0, 10) : 'nodate';
  let urlPart = '';
  if (input.sourceUrl) {
    try {
      const url = new URL(input.sourceUrl);
      urlPart = `${url.hostname.toLowerCase()}${url.pathname}`.replace(/\/+$/, '');
    } catch {
      urlPart = input.sourceUrl.toLowerCase();
    }
  }
  const raw = `${title}|${input.kind}|${datePart}|${urlPart}`;
  return fnv1a(raw);
}

export interface DedupeCandidate {
  title: string;
  kind: string;
  dueAt: string | null;
}

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'to',
  'of',
  'for',
  'and',
  'or',
  'in',
  'on',
  'at',
  'by',
  'with',
  'my',
  'your',
  'from',
  'please',
  'this',
  'that',
  'it',
  'is',
  'be',
  'about',
  'into',
  'up',
  'out',
  'new',
  'get',
  'go',
]);

const RELATED_KINDS: Record<string, string[]> = {
  return: ['errand'],
  errand: ['return'],
  promise: ['followup'],
  followup: ['promise'],
};

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function singularize(token: string): string {
  if (token.length > 3 && token.endsWith('ies')) return `${token.slice(0, -3)}y`;
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1);
  return token;
}

/** Significant words in a title, ignoring case, accents, stop words, and plurals. */
export function titleTokens(title: string): string[] {
  const seen = new Set<string>();
  for (const token of normalizeTitle(title).split(' ')) {
    if (!token || STOP_WORDS.has(token)) continue;
    seen.add(singularize(token));
  }
  return [...seen];
}

function kindsMatch(a: string, b: string): boolean {
  if (a === b) return true;
  return (RELATED_KINDS[a] ?? []).includes(b);
}

/** True when both dates are present and close enough to be the same item. */
function datesCompatible(a: string | null, b: string | null): boolean | 'unknown' {
  if (!a || !b) return 'unknown';
  const timeA = Date.parse(a);
  const timeB = Date.parse(b);
  if (Number.isNaN(timeA) || Number.isNaN(timeB)) return 'unknown';
  return Math.abs(timeA - timeB) <= 36 * 60 * 60 * 1000;
}

/**
 * Loose match used to merge items when the model worded the same obligation
 * differently, for example "Return lab coat" and "Return lab coat to bookstore".
 */
export function isLikelyDuplicate(a: DedupeCandidate, b: DedupeCandidate): boolean {
  const normA = normalizeTitle(a.title);
  const normB = normalizeTitle(b.title);
  if (!normA || !normB) return false;
  if (!kindsMatch(a.kind, b.kind)) return false;

  const dates = datesCompatible(a.dueAt, b.dueAt);
  if (dates === false) return false;

  if (normA === normB) return true;

  const tokensA = titleTokens(a.title);
  const tokensB = titleTokens(b.title);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  // Different numbers usually mean different items ("Lab report 1" vs "Lab report 2").
  const numbersA = tokensA.filter((token) => /^\d+$/.test(token)).sort().join(',');
  const numbersB = tokensB.filter((token) => /^\d+$/.test(token)).sort().join(',');
  if (numbersA && numbersB && numbersA !== numbersB) return false;

  const setB = new Set(tokensB);
  const shared = tokensA.filter((token) => setB.has(token)).length;
  if (shared < 2) return false;

  const smaller = Math.min(tokensA.length, tokensB.length);
  return shared / smaller >= 0.75;
}

function fnv1a(raw: string): string {
  // FNV-1a 32-bit hash, stable across runtimes.
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
