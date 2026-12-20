import type { SupabaseClient } from '@supabase/supabase-js';

import { buildNudgeSchedule } from './nudges';
import type { Item, ItemKind, Profile } from './types';

type Db = SupabaseClient;

/** Updates the nudge schedule for an item that is open or snoozed. */
export async function syncNudges(
  supabase: Db,
  userId: string,
  item: { id: string; kind: ItemKind; title: string; dueAt: string | null },
  profile: Pick<Profile, 'timezone' | 'quietStart' | 'quietEnd'>,
  now = new Date(),
): Promise<void> {
  const { error: deleteError } = await supabase
    .from('nudges')
    .delete()
    .eq('item_id', item.id)
    .eq('user_id', userId)
    .is('sent_at', null);
  if (deleteError) throw new Error(`Could not clear nudges: ${deleteError.message}`);

  const plans = buildNudgeSchedule(item, {
    timezone: profile.timezone,
    quietStart: profile.quietStart,
    quietEnd: profile.quietEnd,
    now,
  });
  if (plans.length === 0) return;

  const rows = plans.map((plan) => ({
    user_id: userId,
    item_id: item.id,
    fire_at: plan.fireAt.toISOString(),
    text: plan.text,
    channel: plan.channel,
  }));
  const { error: insertError } = await supabase.from('nudges').insert(rows);
  if (insertError) throw new Error(`Could not save nudges: ${insertError.message}`);
}

export async function closePendingNudges(
  supabase: Db,
  userId: string,
  itemId: string,
  action: 'done' | 'snooze' | 'dismiss',
): Promise<void> {
  await supabase
    .from('nudges')
    .update({ acted_at: new Date().toISOString(), action })
    .eq('item_id', itemId)
    .eq('user_id', userId)
    .is('acted_at', null);
}

export function itemFieldsFromRow(row: Record<string, unknown>): Item {
  return {
    id: row.id as string,
    captureId: (row.capture_id as string | null) ?? null,
    personId: (row.person_id as string | null) ?? null,
    kind: row.kind as ItemKind,
    title: row.title as string,
    dueAt: (row.due_at as string | null) ?? null,
    endsAt: (row.ends_at as string | null) ?? null,
    location: (row.location as string | null) ?? null,
    amountCents: (row.amount_cents as number | null) ?? null,
    notes: (row.notes as string | null) ?? null,
    sourceUrl: (row.source_url as string | null) ?? null,
    confidence: (row.confidence as number | null) ?? null,
    status: row.status as Item['status'],
    effortMinutes: (row.effort_minutes as number | null) ?? null,
    createdAt: row.created_at as string,
  };
}
