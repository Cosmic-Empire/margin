import { NextResponse } from 'next/server';

import { jsonError, requireUser } from '@/lib/api';
import { hasPushConfig, sendPush } from '@/lib/push';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  if (!hasPushConfig()) {
    return jsonError('Push is not set up on the server. Check the VAPID keys.', 503);
  }

  const { data, error } = await auth.supabase
    .from('push_subscriptions')
    .select('id, endpoint, keys')
    .eq('user_id', auth.user.id)
    .returns<{ id: string; endpoint: string; keys: { p256dh?: string; auth?: string } }[]>();
  if (error) return jsonError('Could not load your devices.', 500);

  const subs = data ?? [];
  if (subs.length === 0) return jsonError('Turn on notifications on this device first.', 400);

  let sent = 0;
  for (const sub of subs) {
    if (!sub.keys?.p256dh || !sub.keys?.auth) continue;
    const result = await sendPush(
      { endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
      {
        title: 'Margin test',
        body: 'Nudges will arrive here before things are due.',
        url: '/today',
        tag: 'margin-test',
      },
    );
    if (result === 'sent') sent += 1;
    if (result === 'gone') {
      await auth.supabase.from('push_subscriptions').delete().eq('id', sub.id);
    }
  }

  if (sent === 0) return jsonError('Could not send the test notification. Check the server push keys.', 500);
  return NextResponse.json({ ok: true, sent });
}
