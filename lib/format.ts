import { KIND_LABELS } from './constants';
import { formatDateTime } from './dates';
import type { Item } from './types';

export function formatAmount(cents: number | null): string | null {
  if (cents === null || cents === undefined) return null;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export function itemDueLabel(item: Item, timezone: string, now?: Date): string | null {
  if (!item.dueAt) return null;
  return formatDateTime(item.dueAt, timezone, now);
}

export function kindLabel(kind: Item['kind']): string {
  return KIND_LABELS[kind];
}

/** Urgency bucket used for the black-and-white visual encoding. */
export function urgencyOf(
  item: Item,
  now: Date,
  timezone: string,
): 'overdue' | 'today' | 'upcoming' | 'done' | 'none' {
  if (item.status === 'done') return 'done';
  if (!item.dueAt) return 'none';
  const due = new Date(item.dueAt);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const todayKey = `${get('year')}-${get('month')}-${get('day')}`;
  const dueParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(due);
  const dget = (type: string) => dueParts.find((p) => p.type === type)?.value ?? '';
  const dueKey = `${dget('year')}-${dget('month')}-${dget('day')}`;
  if (due.getTime() < now.getTime() && dueKey < todayKey) return 'overdue';
  if (dueKey === todayKey) return 'today';
  return 'upcoming';
}
