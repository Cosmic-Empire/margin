export function firstNameOf(name: string): string {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  return clean.split(' ')[0] ?? '';
}

/**
 * People are matched by first name, ignoring case and accents.
 * "Jake Miller", "jake" and "Jake" all share the key "jake".
 */
export function normalizeNameKey(name: string): string {
  return firstNameOf(name)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .toLowerCase();
}

export function cleanPersonName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.replace(/\s+/g, ' ').trim().slice(0, 80);
  return clean.length > 0 ? clean : null;
}
