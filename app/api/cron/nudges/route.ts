import { NextResponse } from 'next/server';

import { getAdminClient, jsonError } from '@/lib/api';
import { getZonedParts } from '@/lib/dates';
import { moveOutOfQuietHours } from '@/lib/nudges';
import { hasPushConfig, sendPush } from '@/lib/push';
import { getProfile } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface NudgeRow {
  id: string;
  user_id: string;
  item_id: string;
  fire_at: string;
  text: string;
  sent_at: string | null;
  acted_at: string | null;
}

interface SubRow {
  id: string;
  user_id: string;
  endpoint: string;
  keys: { p256dh?: string; auth?: string };
}

interface ItemRow {
  id: string;
  title: string;
  status: string;
  person_id: string | null;
}

/**
 * Nudge job. Run every minute with a scheduler and `Authorization: Bearer <CRON_SECRET>`.
 * Claims due nudges with sent_at null, collapses them into one digest per user,
 * respects quiet hours, and escalates once for unacted nudges.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return jsonError('Nudge job is not configured.', 503);
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return jsonError('Not allowed.', 401);
  }

  const supabase = getAdminClient();
  if (!supabase) {
    return jsonError('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.', 503);
  }
  if (!hasPushConfig()) return jsonError('Push is not configured.', 503);

  const now = new Date();
  const nowIso = now.toISOString();

  const { data: due, error: dueError } = await supabase
    .from('nudges')
    .select('id, user_id, item_id, fire_at, text, sent_at, acted_at')
    .is('sent_at', null)
    .lte('fire_at', nowIso)
    .order('fire_at', { ascending: true })
    .limit(500)
    .returns<NudgeRow[]>();
  if (dueError) {
    console.error('[margin] Nudge job could not load nudges:', dueError.message);
    return jsonError('Could not load nudges.', 500);
  }

  const byUser = new Map<string, NudgeRow[]>();
  for (const nudge of due ?? []) {
    const list = byUser.get(nudge.user_id) ?? [];
    list.push(nudge);
    byUser.set(nudge.user_id, list);
  }

  let yielded = 0;
  let claimedTotal = 0;
  let sent = 0;
  let removed = 0;

  for (const [userId, nudges] of byUser) {
    let profile;
    try {
      profile = await getProfile(supabase, { id: userId });
    } catch {
      continue;
    }

    // Respect quiet hours: push due nudges to the quiet-end hour.
    const parts = getZonedParts(now, profile.timezone);
    const minuteOfDay = parts.hour * 60 + parts.minute;
    const moved = nudges.map((nudge) => ({
      nudge,
      fireAt: moveOutOfQuietHours(new Date(nudge.fire_at), profile.timezone, profile.quietStart, profile.quietEnd),
    }));
    const quietNow = moved.some((entry) => entry.fireAt.getTime() > now.getTime());
    if (quietNow) {
      for (const entry of moved) {
        if (entry.fireAt.getTime() > now.getTime()) {
          await supabase
            .from('nudges')
            .update({ fire_at: entry.fireAt.toISOString() })
            .eq('id', entry.nudge.id)
            .is('sent_at', null);
          yielded += 1;
        }
      }
      // Continue with nudges that are still due now outside quiet time.
      const stillDue = moved.filter((entry) => entry.fireAt.getTime() <= now.getTime());
      if (stillDue.length === 0) continue;
      nudges.length = 0;
      nudges.push(...stillDue.map((entry) => entry.nudge));
    }

    // Claim rows atomically: only rows with sent_at null are updated.
    const ids = nudges.map((n) => n.id);
    const { data: claimed, error: claimError } = await supabase
      .from('nudges')
      .update({ sent_at: nowIso })
      .in('id', ids)
      .is('sent_at', null)
      .select('id, user_id, item_id, fire_at, text, sent_at, acted_at')
      .returns<NudgeRow[]>();
    if (claimError) {
      console.error('[margin] Nudge claim failed:', claimError.message);
      continue;
    }
    const claimedRows = claimed ?? [];
    if (claimedRows.length === 0) continue;
    claimedTotal += claimedRows.length;

    // Re-open snoozed items whose reminder is firing now.
    const itemIds = Array.from(new Set(claimedRows.map((n) => n.item_id)));
    await supabase
      .from('items')
      .update({ status: 'open' })
      .in('id', itemIds)
      .eq('user_id', userId)
      .eq('status', 'snoozed');

    const texts = claimedRows.map((n) => n.text).filter(Boolean);
    if (texts.length === 0) continue;
    const title = texts.length === 1 ? 'Margin' : `${texts.length} things need you`;
    const body = texts.length === 1 ? texts[0] : `${texts[0]} · +${texts.length - 1} more`;

    const { data: subs } = await supabase
      .from('push_subscriptions')
      .select('id, user_id, endpoint, keys')
      .eq('user_id', userId)
      .returns<SubRow[]>();

    let anySent = false;
    for (const sub of subs ?? []) {
      if (!sub.keys?.p256dh || !sub.keys?.auth) continue;
      const result = await sendPush(
        { endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
        {
          title,
          body: body.slice(0, 180),
          url: '/today',
          tag: `margin-${nudges[0]?.id ?? 'nudge'}`,
        },
      );
      if (result === 'sent') {
        sent += 1;
        anySent = true;
      } else if (result === 'gone') {
        const { error: deleteError } = await supabase
          .from('push_subscriptions')
          .delete()
          .eq('id', sub.id);
        if (!deleteError) removed += 1;
      }
    }
    void anySent;

    // Escalate once for unacted nudges older than 24 hours.
    if (profile.digestEnabled) {
      const cutoff = new Date(now.getTime() - 86_400_000).toISOString();
      const { data: stale } = await supabase
        .from('nudges')
        .select('id, item_id, text')
        .eq('user_id', userId)
        .eq('sent_at', nowIso)
        .is('acted_at', null)
        .lt('fire_at', cutoff)
        .limit(50)
        .returns<{ id: string; item_id: string; text: string }[]>();

      for (const nudge of stale ?? []) {
        const { data: item } = await supabase
          .from('items')
          .select('id, title, status, person_id')
          .eq('id', nudge.item_id)
          .eq('user_id', userId)
          .maybeSingle();
        const itemRow = item as ItemRow | null;
        if (!itemRow || (itemRow.status !== 'open' && itemRow.status !== 'snoozed')) continue;

        const { data: later } = await supabase
          .from('nudges')
          .select('id')
          .eq('item_id', nudge.item_id)
          .eq('user_id', userId)
          .like('text', 'Still open:%')
          .limit(1);
        if (later && later.length > 0) continue;

        const fireAt = moveOutOfQuietHours(
          new Date(now.getTime() + 60_000),
          profile.timezone,
          profile.quietStart,
          profile.quietEnd,
        );
        await supabase.from('nudges').insert({
          user_id: userId,
          item_id: nudge.item_id,
          fire_at: fireAt.toISOString(),
          text: `Still open: ${nudge.text}`.slice(0, 180),
          channel: 'push',
        });
      }
    }
    void minuteOfDay;
  }

  return NextResponse.json({ ok: true, yielded, claimed: claimedTotal, sent, removed });
}
