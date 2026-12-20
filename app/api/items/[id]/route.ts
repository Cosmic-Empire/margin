import { NextResponse } from 'next/server';

import { isRecord, jsonError, requireUser, resolveCaptureUser } from '@/lib/api';
import { ITEM_KINDS, MAX_TITLE_LENGTH } from '@/lib/constants';
import { snoozeUntil } from '@/lib/nudges';
import { closePendingNudges, syncNudges } from '@/lib/items';
import { getItem, ITEM_COLUMNS, mapItem } from '@/lib/queries';
import { getProfile } from '@/lib/session';
import type { ItemKind, ItemStatus } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toIsoOrNull(value: unknown): string | null | undefined {
  if (value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

function stringOrNull(value: unknown, max: number): string | null | undefined {
  if (value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const clean = value.replace(/\s+/g, ' ').trim().slice(0, max);
  return clean || null;
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await resolveCaptureUser(request);
  if (auth.error) return auth.error;
  const { supabase, userId } = auth;
  const user = { id: userId };
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError('That item was not found.', 404);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('That request was not valid.', 400);
  }
  if (!isRecord(body)) return jsonError('That request was not valid.', 400);

  const existing = await getItem(supabase, id, userId);
  if (!existing) return jsonError('That item was not found.', 404);

  const profile = await getProfile(supabase, user);
  const now = new Date();
  const action = typeof body.action === 'string' ? body.action : 'update';

  if (action === 'update') {
    const updates: Record<string, unknown> = {};
    const corrections: { field: string; before: string | null; after: string | null }[] = [];

    function track(field: string, dbField: string, before: unknown, after: unknown) {
      if (after === undefined) return;
      if (JSON.stringify(before ?? null) === JSON.stringify(after ?? null)) return;
      updates[dbField] = after;
      const beforeText = typeof before === 'string' ? before : before === null || before === undefined ? null : String(before);
      const afterText = typeof after === 'string' ? after : after === null || after === undefined ? null : String(after);
      corrections.push({ field, before: beforeText, after: afterText });
    }

    if (body.title !== undefined) {
      const title = typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH) : '';
      if (!title) return jsonError('An item needs a title.', 400);
      track('title', 'title', existing.title, title);
    }
    if (body.kind !== undefined) {
      if (typeof body.kind !== 'string' || !ITEM_KINDS.includes(body.kind as ItemKind)) {
        return jsonError('Unknown item kind.', 400);
      }
      track('kind', 'kind', existing.kind, body.kind);
    }
    if (body.dueAt !== undefined) {
      const dueAt = toIsoOrNull(body.dueAt);
      if (dueAt === undefined) return jsonError('That date was not valid.', 400);
      track('dueAt', 'due_at', existing.dueAt, dueAt);
    }
    if (body.endsAt !== undefined) {
      const endsAt = toIsoOrNull(body.endsAt);
      if (endsAt === undefined) return jsonError('That end date was not valid.', 400);
      track('endsAt', 'ends_at', existing.endsAt, endsAt);
    }
    if (body.location !== undefined) {
      const location = stringOrNull(body.location, 200);
      if (location === undefined) return jsonError('That location was not valid.', 400);
      track('location', 'location', existing.location, location);
    }
    if (body.notes !== undefined) {
      const notes = stringOrNull(body.notes, 2000);
      if (notes === undefined) return jsonError('That note was not valid.', 400);
      track('notes', 'notes', existing.notes, notes);
    }
    if (body.sourceUrl !== undefined) {
      const sourceUrl = stringOrNull(body.sourceUrl, 2000);
      if (sourceUrl === undefined) return jsonError('That source link was not valid.', 400);
      track('sourceUrl', 'source_url', existing.sourceUrl, sourceUrl);
    }
    if (body.amountCents !== undefined) {
      let amountCents: number | null | undefined;
      if (body.amountCents === null || body.amountCents === '') amountCents = null;
      else if (typeof body.amountCents === 'number' && Number.isFinite(body.amountCents) && body.amountCents >= 0) {
        amountCents = Math.round(body.amountCents);
      }
      if (amountCents === undefined) return jsonError('That amount was not valid.', 400);
      track('amountCents', 'amount_cents', existing.amountCents, amountCents);
    }
    if (body.effortMinutes !== undefined) {
      let effort: number | null | undefined;
      if (body.effortMinutes === null || body.effortMinutes === '') effort = null;
      else if (typeof body.effortMinutes === 'number' && Number.isInteger(body.effortMinutes) && body.effortMinutes >= 5 && body.effortMinutes <= 1440) {
        effort = body.effortMinutes;
      }
      if (effort === undefined) return jsonError('Effort must be 5 to 1440 minutes.', 400);
      track('effortMinutes', 'effort_minutes', existing.effortMinutes, effort);
    }
    if (body.personId !== undefined) {
      let personId: string | null | undefined;
      if (body.personId === null || body.personId === '') personId = null;
      else if (typeof body.personId === 'string' && UUID_RE.test(body.personId)) personId = body.personId;
      if (personId === undefined) return jsonError('That person was not found.', 400);
      track('personId', 'person_id', existing.personId, personId);
    }
    if (body.status !== undefined) {
      if (typeof body.status !== 'string' || !['proposed', 'open', 'snoozed', 'done', 'dismissed'].includes(body.status)) {
        return jsonError('Unknown status.', 400);
      }
      updates.status = body.status as ItemStatus;
    }

    if (Object.keys(updates).length > 0) {
      const { data, error } = await supabase
        .from('items')
        .update(updates)
        .eq('id', id)
        .eq('user_id', user.id)
        .select(ITEM_COLUMNS)
        .single();
      if (error || !data) {
        console.error('[margin] Item update failed:', error?.message);
        return jsonError('Could not save that item. Please try again.', 500);
      }

      if (corrections.length > 0) {
        await supabase.from('corrections').insert(
          corrections.map((c) => ({
            user_id: user.id,
            item_id: id,
            field: c.field,
            before: c.before,
            after: c.after,
          })),
        );
      }

      const updated = mapItem(data as never);
      if (
        (updated.status === 'open' || updated.status === 'snoozed') &&
        (updated.dueAt !== existing.dueAt ||
          updated.kind !== existing.kind ||
          updated.title !== existing.title ||
          updated.status !== existing.status)
      ) {
        try {
          await syncNudges(supabase, user.id, updated, profile, now);
        } catch (syncError) {
          console.error('[margin] Nudge sync failed:', syncError instanceof Error ? syncError.message : syncError);
        }
      }
      return NextResponse.json({ item: updated });
    }
    return NextResponse.json({ item: existing });
  }

  if (action === 'confirm' || action === 'reopen') {
    const { data, error } = await supabase
      .from('items')
      .update({ status: 'open' })
      .eq('id', id)
      .eq('user_id', user.id)
      .select(ITEM_COLUMNS)
      .single();
    if (error || !data) return jsonError('Could not update that item.', 500);
    const updated = mapItem(data as never);
    await syncNudges(supabase, user.id, updated, profile, now);
    return NextResponse.json({ item: updated });
  }

  if (action === 'done') {
    const { data, error } = await supabase
      .from('items')
      .update({ status: 'done' })
      .eq('id', id)
      .eq('user_id', user.id)
      .select(ITEM_COLUMNS)
      .single();
    if (error || !data) return jsonError('Could not update that item.', 500);
    await closePendingNudges(supabase, user.id, id, 'done');
    if (existing.personId) {
      await supabase
        .from('people')
        .update({ last_contacted_at: now.toISOString() })
        .eq('id', existing.personId)
        .eq('user_id', user.id);
    }
    return NextResponse.json({ item: mapItem(data as never) });
  }

  if (action === 'dismiss') {
    const { data, error } = await supabase
      .from('items')
      .update({ status: 'dismissed' })
      .eq('id', id)
      .eq('user_id', user.id)
      .select(ITEM_COLUMNS)
      .single();
    if (error || !data) return jsonError('Could not update that item.', 500);
    await closePendingNudges(supabase, user.id, id, 'dismiss');
    return NextResponse.json({ item: mapItem(data as never) });
  }

  if (action === 'snooze') {
    const choice =
      body.snooze === 'tonight' || body.snooze === 'next_week' ? body.snooze : 'tomorrow';
    const until = snoozeUntil(choice, now, profile.timezone);
    const { data, error } = await supabase
      .from('items')
      .update({ status: 'snoozed' })
      .eq('id', id)
      .eq('user_id', user.id)
      .select(ITEM_COLUMNS)
      .single();
    if (error || !data) return jsonError('Could not update that item.', 500);
    await closePendingNudges(supabase, user.id, id, 'snooze');
    await supabase
      .from('nudges')
      .delete()
      .eq('item_id', id)
      .eq('user_id', user.id)
      .is('sent_at', null);
    await supabase.from('nudges').insert({
      user_id: user.id,
      item_id: id,
      fire_at: until.toISOString(),
      text: `${existing.title} (snoozed)`,
      channel: 'push',
    });
    return NextResponse.json({ item: mapItem(data as never) });
  }

  return jsonError('Unknown action.', 400);
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError('That item was not found.', 404);

  const { error } = await supabase
    .from('items')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) return jsonError('Could not delete that item.', 500);
  return NextResponse.json({ ok: true });
}
