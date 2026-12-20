import type { SupabaseClient } from '@supabase/supabase-js';

import {
  addDaysInTimeZone,
  endOfDayInTimeZone,
  startOfDayInTimeZone,
} from './dates';
import type {
  CaptureRow,
  Correction,
  Item,
  ItemKind,
  ItemStatus,
  Nudge,
  PlanBlock,
  Person,
  SourceRow,
} from './types';

type Db = SupabaseClient;

interface ItemRow {
  id: string;
  capture_id: string | null;
  person_id: string | null;
  kind: ItemKind;
  title: string;
  due_at: string | null;
  ends_at: string | null;
  location: string | null;
  amount_cents: number | null;
  notes: string | null;
  source_url: string | null;
  confidence: number | null;
  status: ItemStatus;
  effort_minutes: number | null;
  created_at: string;
}

interface NudgeRow {
  id: string;
  item_id: string;
  fire_at: string;
  text: string;
  channel: Nudge['channel'];
  sent_at: string | null;
  acted_at: string | null;
  action: Nudge['action'];
}

interface PlanBlockRow {
  id: string;
  item_id: string;
  starts_at: string;
  minutes: number;
  status: PlanBlock['status'];
  manual: boolean;
}

interface PersonRow {
  id: string;
  name: string;
  last_contacted_at: string | null;
  created_at: string;
}

interface SourceDbRow {
  id: string;
  type: SourceRow['type'];
  label: string | null;
  config: Record<string, unknown> | null;
  last_synced_at: string | null;
  created_at: string;
}

export const ITEM_COLUMNS =
  'id, capture_id, person_id, kind, title, due_at, ends_at, location, amount_cents, notes, source_url, confidence, status, effort_minutes, created_at';

export function mapItem(row: ItemRow): Item {
  return {
    id: row.id,
    captureId: row.capture_id,
    personId: row.person_id,
    kind: row.kind,
    title: row.title,
    dueAt: row.due_at,
    endsAt: row.ends_at,
    location: row.location,
    amountCents: row.amount_cents,
    notes: row.notes,
    sourceUrl: row.source_url,
    confidence: row.confidence,
    status: row.status,
    effortMinutes: row.effort_minutes,
    createdAt: row.created_at,
  };
}

export function mapNudge(row: NudgeRow): Nudge {
  return {
    id: row.id,
    itemId: row.item_id,
    fireAt: row.fire_at,
    text: row.text,
    channel: row.channel,
    sentAt: row.sent_at,
    actedAt: row.acted_at,
    action: row.action,
  };
}

export function mapPlanBlock(row: PlanBlockRow): PlanBlock {
  return {
    id: row.id,
    itemId: row.item_id,
    startsAt: row.starts_at,
    minutes: row.minutes,
    status: row.status,
    manual: row.manual,
  };
}

export function mapPerson(row: PersonRow): Person {
  return {
    id: row.id,
    name: row.name,
    lastContactedAt: row.last_contacted_at,
    createdAt: row.created_at,
  };
}

export function mapSource(row: SourceDbRow): SourceRow {
  return {
    id: row.id,
    type: row.type,
    label: row.label,
    config: row.config ?? {},
    lastSyncedAt: row.last_synced_at,
    createdAt: row.created_at,
  };
}

export interface ItemFilters {
  status?: ItemStatus[];
  kinds?: ItemKind[];
  search?: string;
  from?: string;
  to?: string;
  source?: 'has' | 'none';
}

export async function listItems(
  supabase: Db,
  filters: ItemFilters = {},
): Promise<Item[]> {
  let query = supabase.from('items').select(ITEM_COLUMNS);

  if (filters.status && filters.status.length > 0) {
    query = query.in('status', filters.status);
  }
  if (filters.kinds && filters.kinds.length > 0) {
    query = query.in('kind', filters.kinds);
  }
  if (filters.search) {
    const clean = filters.search.replace(/[%_]/g, ' ').trim();
    if (clean) {
      query = query.or(
        `title.ilike.%${clean}%,notes.ilike.%${clean}%,location.ilike.%${clean}%`,
      );
    }
  }
  if (filters.from) query = query.gte('due_at', filters.from);
  if (filters.to) query = query.lte('due_at', filters.to);
  if (filters.source === 'has') query = query.not('source_url', 'is', null);
  if (filters.source === 'none') query = query.is('source_url', null);

  const { data, error } = await query
    .order('due_at', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(300)
    .returns<ItemRow[]>();

  if (error) throw new Error(`Could not load items: ${error.message}`);
  return (data ?? []).map(mapItem);
}

export async function getItem(
  supabase: Db,
  id: string,
  userId?: string,
): Promise<Item | null> {
  let query = supabase.from('items').select(ITEM_COLUMNS).eq('id', id);
  if (userId) query = query.eq('user_id', userId);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(`Could not load item: ${error.message}`);
  return data ? mapItem(data as ItemRow) : null;
}

export interface ItemDetail {
  item: Item;
  person: Person | null;
  nudges: Nudge[];
  blocks: PlanBlock[];
  corrections: Correction[];
  capture: CaptureRow | null;
}

export async function getItemDetail(supabase: Db, id: string): Promise<ItemDetail | null> {
  const item = await getItem(supabase, id);
  if (!item) return null;

  const [personRes, nudgesRes, blocksRes, correctionsRes, captureRes] = await Promise.all([
    item.personId
      ? supabase
          .from('people')
          .select('id, name, last_contacted_at, created_at')
          .eq('id', item.personId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from('nudges')
      .select('id, item_id, fire_at, text, channel, sent_at, acted_at, action')
      .eq('item_id', id)
      .order('fire_at', { ascending: true })
      .returns<NudgeRow[]>(),
    supabase
      .from('plan_blocks')
      .select('id, item_id, starts_at, minutes, status, manual')
      .eq('item_id', id)
      .order('starts_at', { ascending: true })
      .returns<PlanBlockRow[]>(),
    supabase
      .from('corrections')
      .select('id, item_id, field, before, after, created_at')
      .eq('item_id', id)
      .order('created_at', { ascending: false })
      .returns<{
        id: string;
        item_id: string | null;
        field: string;
        before: string | null;
        after: string | null;
        created_at: string;
      }[]>(),
    item.captureId
      ? supabase
          .from('captures')
          .select('id, source_url, page_title, excerpt, created_at')
          .eq('id', item.captureId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (nudgesRes.error) throw new Error(nudgesRes.error.message);
  if (blocksRes.error) throw new Error(blocksRes.error.message);
  if (correctionsRes.error) throw new Error(correctionsRes.error.message);

  return {
    item,
    person: personRes.data ? mapPerson(personRes.data as PersonRow) : null,
    nudges: (nudgesRes.data ?? []).map(mapNudge),
    blocks: (blocksRes.data ?? []).map(mapPlanBlock),
    corrections: (correctionsRes.data ?? []).map((row) => ({
      id: row.id,
      itemId: row.item_id,
      field: row.field,
      before: row.before,
      after: row.after,
      createdAt: row.created_at,
    })),
    capture: captureRes.data
      ? {
          id: (captureRes.data as { id: string }).id,
          sourceUrl: (captureRes.data as { source_url: string | null }).source_url,
          pageTitle: (captureRes.data as { page_title: string | null }).page_title,
          excerpt: (captureRes.data as { excerpt: string | null }).excerpt,
          createdAt: (captureRes.data as { created_at: string }).created_at,
        }
      : null,
  };
}

export interface TodayData {
  overdue: Item[];
  dueToday: Item[];
  nextSevenDays: Item[];
  reviewCount: number;
  doneToday: Item[];
}

export async function getTodayData(
  supabase: Db,
  now: Date,
  timezone: string,
): Promise<TodayData> {
  const dayStart = startOfDayInTimeZone(now, timezone).toISOString();
  const dayEnd = endOfDayInTimeZone(now, timezone).toISOString();
  const weekEnd = endOfDayInTimeZone(addDaysInTimeZone(now, 7, timezone, 0, 0), timezone).toISOString();

  const [activeRes, proposedRes, doneRes] = await Promise.all([
    supabase
      .from('items')
      .select(ITEM_COLUMNS)
      .in('status', ['open', 'snoozed'])
      .not('due_at', 'is', null)
      .returns<ItemRow[]>(),
    supabase
      .from('items')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'proposed'),
    supabase
      .from('items')
      .select(ITEM_COLUMNS)
      .eq('status', 'done')
      .gte('due_at', dayStart)
      .lte('due_at', dayEnd)
      .returns<ItemRow[]>(),
  ]);

  if (activeRes.error) throw new Error(`Could not load today: ${activeRes.error.message}`);
  if (proposedRes.error) throw new Error(proposedRes.error.message);
  if (doneRes.error) throw new Error(doneRes.error.message);

  const active = (activeRes.data ?? []).map(mapItem);
  const overdue = active
    .filter((item) => item.dueAt && item.dueAt < dayStart)
    .sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!));
  const dueToday = active.filter(
    (item) => item.dueAt && item.dueAt >= dayStart && item.dueAt <= dayEnd,
  );
  const nextSevenDays = active.filter(
    (item) => item.dueAt && item.dueAt > dayEnd && item.dueAt <= weekEnd,
  );

  return {
    overdue,
    dueToday,
    nextSevenDays,
    reviewCount: proposedRes.count ?? 0,
    doneToday: (doneRes.data ?? []).map(mapItem),
  };
}

export async function getInboxItems(supabase: Db): Promise<Item[]> {
  const { data, error } = await supabase
    .from('items')
    .select(ITEM_COLUMNS)
    .eq('status', 'proposed')
    .order('created_at', { ascending: false })
    .limit(100)
    .returns<ItemRow[]>();
  if (error) throw new Error(`Could not load inbox: ${error.message}`);
  return (data ?? []).map(mapItem);
}

export interface PersonWithFollowups extends Person {
  openCount: number;
  nextDueAt: string | null;
}

export async function getPeople(supabase: Db): Promise<PersonWithFollowups[]> {
  const [peopleRes, itemsRes] = await Promise.all([
    supabase
      .from('people')
      .select('id, name, last_contacted_at, created_at')
      .order('name', { ascending: true })
      .returns<PersonRow[]>(),
    supabase
      .from('items')
      .select('id, person_id, due_at, status, kind')
      .not('person_id', 'is', null)
      .in('status', ['open', 'snoozed'])
      .returns<{ id: string; person_id: string; due_at: string | null; status: string; kind: string }[]>(),
  ]);
  if (peopleRes.error) throw new Error(peopleRes.error.message);
  if (itemsRes.error) throw new Error(itemsRes.error.message);

  const byPerson = new Map<string, { count: number; next: string | null }>();
  for (const row of itemsRes.data ?? []) {
    const entry = byPerson.get(row.person_id) ?? { count: 0, next: null };
    entry.count += 1;
    if (row.due_at && (!entry.next || Date.parse(row.due_at) < Date.parse(entry.next))) {
      entry.next = row.due_at;
    }
    byPerson.set(row.person_id, entry);
  }

  return (peopleRes.data ?? [])
    .map(mapPerson)
    .map((person) => ({
      ...person,
      openCount: byPerson.get(person.id)?.count ?? 0,
      nextDueAt: byPerson.get(person.id)?.next ?? null,
    }))
    .sort((a, b) => {
      if (a.openCount > 0 && b.openCount === 0) return -1;
      if (b.openCount > 0 && a.openCount === 0) return 1;
      if (a.openCount > 0 && b.openCount > 0) {
        const aNext = a.nextDueAt ? Date.parse(a.nextDueAt) : Infinity;
        const bNext = b.nextDueAt ? Date.parse(b.nextDueAt) : Infinity;
        if (aNext !== bNext) return aNext - bNext;
      }
      return a.name.localeCompare(b.name);
    });
}

/** Monday 00:00 local time for the week containing `now`, shifted by `weekOffset`. */
export function weekStartFor(now: Date, timezone: string, weekOffset = 0): Date {
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short' }).format(now);
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dayIndex = map[weekday] ?? 1;
  const daysSinceMonday = (dayIndex + 6) % 7;
  const monday = addDaysInTimeZone(now, -daysSinceMonday + weekOffset * 7, timezone, 0, 0);
  return startOfDayInTimeZone(monday, timezone);
}

export interface WeekData {
  weekStart: Date;
  days: { date: Date; key: string }[];
  itemsByDay: Map<string, Item[]>;
  blocksByDay: Map<string, PlanBlock[]>;
  itemsById: Map<string, Item>;
  weekOffset: number;
}

export async function getWeekData(
  supabase: Db,
  now: Date,
  timezone: string,
  weekOffset: number,
): Promise<WeekData> {
  const weekStart = weekStartFor(now, timezone, weekOffset);
  const weekEnd = new Date(addDaysInTimeZone(weekStart, 7, timezone, 0, 0).getTime() - 1);
  const startIso = weekStart.toISOString();
  const endIso = weekEnd.toISOString();

  const [itemsRes, blocksRes] = await Promise.all([
    supabase
      .from('items')
      .select(ITEM_COLUMNS)
      .in('status', ['open', 'snoozed'])
      .gte('due_at', startIso)
      .lte('due_at', endIso)
      .returns<ItemRow[]>(),
    supabase
      .from('plan_blocks')
      .select('id, item_id, starts_at, minutes, status, manual')
      .gte('starts_at', startIso)
      .lte('starts_at', endIso)
      .order('starts_at', { ascending: true })
      .returns<PlanBlockRow[]>(),
  ]);
  if (itemsRes.error) throw new Error(itemsRes.error.message);
  if (blocksRes.error) throw new Error(blocksRes.error.message);

  const items = (itemsRes.data ?? []).map(mapItem);
  const blocks = (blocksRes.data ?? []).map(mapPlanBlock);

  const itemIds = Array.from(new Set(blocks.map((b) => b.itemId)));
  const itemsById = new Map<string, Item>();
  for (const item of items) itemsById.set(item.id, item);
  const missingIds = itemIds.filter((id) => !itemsById.has(id));
  if (missingIds.length > 0) {
    const { data } = await supabase
      .from('items')
      .select(ITEM_COLUMNS)
      .in('id', missingIds)
      .returns<ItemRow[]>();
    for (const row of data ?? []) itemsById.set(row.id, mapItem(row));
  }

  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysInTimeZone(weekStart, i, timezone, 0, 0);
    return { date, key: localDayKey(date, timezone) };
  });

  const itemsByDay = new Map<string, Item[]>();
  for (const item of items) {
    if (!item.dueAt) continue;
    const key = localDayKey(new Date(item.dueAt), timezone);
    const list = itemsByDay.get(key) ?? [];
    list.push(item);
    itemsByDay.set(key, list);
  }
  for (const list of itemsByDay.values()) {
    list.sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!));
  }

  const blocksByDay = new Map<string, PlanBlock[]>();
  for (const block of blocks) {
    const key = localDayKey(new Date(block.startsAt), timezone);
    const list = blocksByDay.get(key) ?? [];
    list.push(block);
    blocksByDay.set(key, list);
  }

  return { weekStart, days, itemsByDay, blocksByDay, itemsById, weekOffset };
}

function localDayKey(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export interface PlanData {
  items: Item[];
  blocks: PlanBlock[];
}

export async function getPlanData(supabase: Db): Promise<PlanData> {
  const [itemsRes, blocksRes] = await Promise.all([
    supabase
      .from('items')
      .select(ITEM_COLUMNS)
      .in('status', ['open', 'snoozed'])
      .returns<ItemRow[]>(),
    supabase
      .from('plan_blocks')
      .select('id, item_id, starts_at, minutes, status, manual')
      .order('starts_at', { ascending: true })
      .returns<PlanBlockRow[]>(),
  ]);
  if (itemsRes.error) throw new Error(itemsRes.error.message);
  if (blocksRes.error) throw new Error(blocksRes.error.message);
  return {
    items: (itemsRes.data ?? []).map(mapItem).sort((a, b) => {
      const aTime = a.dueAt ? Date.parse(a.dueAt) : Infinity;
      const bTime = b.dueAt ? Date.parse(b.dueAt) : Infinity;
      return aTime - bTime;
    }),
    blocks: (blocksRes.data ?? []).map(mapPlanBlock),
  };
}

export interface SourcesData {
  sources: SourceRow[];
  tokens: { id: string; label: string | null; lastUsedAt: string | null; createdAt: string }[];
  forwardingAddress: string;
}

export async function getSourcesData(
  supabase: Db,
  userId: string,
): Promise<SourcesData> {
  const [sourcesRes, tokensRes] = await Promise.all([
    supabase
      .from('sources')
      .select('id, type, label, config, last_synced_at, created_at')
      .order('created_at', { ascending: false })
      .returns<SourceDbRow[]>(),
    supabase
      .from('api_tokens')
      .select('id, label, last_used_at, created_at')
      .order('created_at', { ascending: false })
      .returns<{ id: string; label: string | null; last_used_at: string | null; created_at: string }[]>(),
  ]);
  if (sourcesRes.error) throw new Error(sourcesRes.error.message);
  if (tokensRes.error) throw new Error(tokensRes.error.message);

  const domain = process.env.FORWARDING_DOMAIN || 'in.margin.app';
  return {
    sources: (sourcesRes.data ?? []).map(mapSource),
    tokens: (tokensRes.data ?? []).map((row) => ({
      id: row.id,
      label: row.label,
      lastUsedAt: row.last_used_at,
      createdAt: row.created_at,
    })),
    forwardingAddress: `u-${userId.replace(/-/g, '').slice(0, 10)}@${domain}`,
  };
}
