/** Deterministic dedupe key: normalized title, kind, date, and source URL. */
export function dedupeKey(input: {
  title: string;
  kind: string;
  dueAt: string | null;
  sourceUrl: string | null;
}): string {
  const title = input.title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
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

  // FNV-1a 32-bit hash, stable across runtimes.
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
