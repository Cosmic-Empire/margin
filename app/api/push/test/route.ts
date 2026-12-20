import { NextResponse } from 'next/server';

import { hasSupabaseEnv } from '@/lib/env';
import { hasPushConfig, sendPush } from '@/lib/push';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface SubRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

/** Sends a confirmation notification to the signed-in user's devices. */
export async function POST() {
  if (!hasSupabaseEnv()) {
    return jsonError('Supabase is not set up yet.', 503);
  }
  if (!hasPushConfig()) {
    return jsonError('Push is not set up on this server.', 503);
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonError('Please sign in again.', 401);
  }

  const { data, error } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', user.id)
    .returns<SubRow[]>();

  if (error) {
    console.error('[orbit] Push test lookup failed:', error.message);
    return jsonError('Could not send a test notification.', 500);
  }

  const subs = data ?? [];
  if (subs.length === 0) {
    return jsonError('No notification device is connected.', 404);
  }

  const payload = {
    title: 'Orbit reminders are on',
    body: 'You will get a daily nudge at 9:00 when a follow-up is due.',
    url: '/today',
    tag: 'orbit-test',
  };

  let sent = 0;
  let removed = 0;

  for (const sub of subs) {
    const result = await sendPush(
      { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
      payload,
    );
    if (result === 'sent') {
      sent += 1;
    } else if (result === 'gone') {
      const { error: deleteError } = await supabase
        .from('push_subscriptions')
        .delete()
        .eq('id', sub.id)
        .eq('user_id', user.id);
      if (!deleteError) removed += 1;
    }
  }

  return NextResponse.json({ ok: sent > 0, sent, removed });
}
