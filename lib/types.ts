export type ItemKind =
  | 'deadline'
  | 'event'
  | 'payment'
  | 'return'
  | 'renewal'
  | 'followup'
  | 'promise'
  | 'errand'
  | 'read_later';

export type ItemStatus = 'proposed' | 'open' | 'snoozed' | 'done' | 'dismissed';

export type NudgeAction = 'done' | 'snooze' | 'dismiss';

export type NudgeChannel = 'push' | 'extension' | 'desktop' | 'email';

export type SourceType =
  | 'extension'
  | 'web'
  | 'canvas_feed'
  | 'email_forward'
  | 'api'
  | 'calendar';

export interface Item {
  id: string;
  captureId: string | null;
  personId: string | null;
  kind: ItemKind;
  title: string;
  dueAt: string | null;
  endsAt: string | null;
  location: string | null;
  amountCents: number | null;
  notes: string | null;
  sourceUrl: string | null;
  confidence: number | null;
  status: ItemStatus;
  effortMinutes: number | null;
  createdAt: string;
}

export interface Nudge {
  id: string;
  itemId: string;
  fireAt: string;
  text: string;
  channel: NudgeChannel;
  sentAt: string | null;
  actedAt: string | null;
  action: NudgeAction | null;
}

export interface PlanBlock {
  id: string;
  itemId: string;
  startsAt: string;
  minutes: number;
  status: 'planned' | 'done' | 'skipped';
  manual: boolean;
}

export interface Person {
  id: string;
  name: string;
  lastContactedAt: string | null;
  createdAt: string;
}

export interface Profile {
  id: string;
  timezone: string;
  quietStart: string;
  quietEnd: string;
  digestEnabled: boolean;
  theme: 'system' | 'light' | 'dark';
  dailyCapacityMinutes: number;
}

export interface SourceRow {
  id: string;
  type: SourceType;
  label: string | null;
  config: Record<string, unknown>;
  lastSyncedAt: string | null;
  createdAt: string;
}

export interface CaptureRow {
  id: string;
  sourceUrl: string | null;
  pageTitle: string | null;
  excerpt: string | null;
  createdAt: string;
}

export interface Correction {
  id: string;
  itemId: string | null;
  field: string;
  before: string | null;
  after: string | null;
  createdAt: string;
}

export interface ExtractedItem {
  kind: ItemKind;
  title: string;
  dueAt: string | null;
  endsAt: string | null;
  location: string | null;
  amountCents: number | null;
  personName: string | null;
  notes: string | null;
  confidence: number;
  effortMinutes: number | null;
}
