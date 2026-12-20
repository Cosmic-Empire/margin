import type { ItemKind, ItemStatus } from './types';

export const MAX_TEXT_LENGTH = 12_000;
export const MAX_TITLE_LENGTH = 160;
export const MAX_EXCERPT_LENGTH = 280;
export const NEEDS_REVIEW_CONFIDENCE = 0.7;

export const ITEM_KINDS: ItemKind[] = [
  'deadline',
  'event',
  'payment',
  'return',
  'renewal',
  'followup',
  'promise',
  'errand',
  'read_later',
];

export const KIND_LABELS: Record<ItemKind, string> = {
  deadline: 'Deadline',
  event: 'Event',
  payment: 'Payment',
  return: 'Return',
  renewal: 'Renewal',
  followup: 'Follow-up',
  promise: 'Promise',
  errand: 'Errand',
  read_later: 'Read later',
};

export const ITEM_STATUSES: ItemStatus[] = [
  'proposed',
  'open',
  'snoozed',
  'done',
  'dismissed',
];

export const STATUS_LABELS: Record<ItemStatus, string> = {
  proposed: 'Needs review',
  open: 'Open',
  snoozed: 'Snoozed',
  done: 'Done',
  dismissed: 'Dismissed',
};

export const DEFAULT_EFFORT_BY_KIND: Record<ItemKind, number> = {
  deadline: 60,
  event: 30,
  payment: 10,
  return: 15,
  renewal: 10,
  followup: 15,
  promise: 30,
  errand: 30,
  read_later: 30,
};

export const DEFAULT_DAILY_CAPACITY_MINUTES = 120;
