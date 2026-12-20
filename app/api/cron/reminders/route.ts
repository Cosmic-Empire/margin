import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

import { hasPushConfig, sendPush } from '@/lib/push';
import { getDueNudges } from '@/lib/queries';
import {
  buildReminderPayload,
  isReminderDue,
  localDateKey,
} from '@/lib/reminders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface SubRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  timezone: string;
  reminder_hour: number;
  last_sent_on: string | null;
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Hourly reminder job. Run it with a scheduler (GitHub Actions or Vercel Pro
 * cron) and the header `Authorization: Bearer <CRON_SECRET>`.
 *
 * Sends one push per user per local day when it is at or after 9:00 in their
 * time zone and at least one follow-up is due today. Stale subscriptions are
 * removed.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return jsonError('Reminder job is not configured.', 503);
  }
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return jsonError('Not allowed.', 401);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonError(
      'Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the reminder job.',
      503,
    );
  }
  if (!hasPushConfig()) {
    return jsonError('Push is not configured.', 503);
  }

  // The job runs for all users, so it bypasses RLS with the service role key.
  // This key is only used here on the server.
  const supabase = createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const now = new Date();
  const { data, error } = await supabase
    .from('push_subscriptions')
    .select(
      'id, user_id, endpoint, p256dh, auth, timezone, reminder_hour, last_sent_on',
    )
    .returns<SubRow[]>();

  if (error) {
    console.error('[orbit] Reminder job could not load subscriptions:', error.message);
    return jsonError('Could not load subscriptions.', 500);
  }

  const byUser = new Map<string, SubRow[]>();
  for (const row of data ?? []) {
    const list = byUser.get(row.user_id) ?? [];
    list.push(row);
    byUser.set(row.user_id, list);
  }

  let sent = 0;
  let removed = 0;
  let usersNotified = 0;

  for (const [userId, subs] of byUser) {
    const dueSchedule = subs.find((sub) =>
      isReminderDue(
        {
          timezone: sub.timezone,
          reminderHour: sub.reminder_hour,
          lastSentOn: sub.last_sent_on,
        },
        now,
      ),
    );
    if (!dueSchedule) continue;

    const timezone = dueSchedule.timezone;

    let nudges;
    try {
      nudges = await getDueNudges(supabase, now, timezone, userId);
    } catch (nudgeError) {
      console.error(
        '[orbit] Reminder job could not load follow-ups:',
        nudgeError instanceof Error ? nudgeError.message : 'Unknown error',
      );
      continue;
    }

    const payload = buildReminderPayload(nudges, now, timezone);
    if (!payload) continue;

    let anySent = false;
    for (const sub of subs) {
      const result = await sendPush(
        { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
        payload,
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

    if (anySent) {
      usersNotified += 1;
      const { error: markError } = await supabase
        .from('push_subscriptions')
        .update({ last_sent_on: localDateKey(now, timezone) })
        .eq('user_id', userId);

      if (markError) {
        console.error(
          '[orbit] Reminder job could not mark the day:',
          markError.message,
        );
      }
    }
  }

  return NextResponse.json({ ok: true, sent, removed, usersNotified });
}
