import { NextResponse } from 'next/server';

import { jsonError, requireUser } from '@/lib/api';
import { checkPushConfig, sendPushDetailed } from '@/lib/push';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CONFIG_ERRORS: Record<string, string> = {
  missing:
    'Push is not set up on the server. Add NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, then redeploy.',
  format:
    'The server push keys are in the wrong format. Copy the VAPID keys again with no quotes or spaces, then redeploy.',
  mismatch:
    'The server VAPID keys do not match. Put a matching public and private key in the server settings, then redeploy.',
};

export async function POST() {
  try {
    const auth = await requireUser();
    if (auth.error) return auth.error;

    const config = checkPushConfig();
    if (!config.ok) return jsonError(CONFIG_ERRORS[config.reason], 503);

    const { data, error } = await auth.supabase
      .from('push_subscriptions')
      .select('id, endpoint, keys')
      .eq('user_id', auth.user.id)
      .returns<{ id: string; endpoint: string; keys: { p256dh?: string; auth?: string } }[]>();
    if (error) return jsonError('Could not load your devices.', 500);

    const subs = data ?? [];
    if (subs.length === 0) return jsonError('Turn on notifications on this device first.', 400);

    let sent = 0;
    let gone = 0;
    let last: { statusCode?: number; message?: string } | null = null;

    for (const sub of subs) {
      if (!sub.keys?.p256dh || !sub.keys?.auth) continue;
      const detail = await sendPushDetailed(
        { endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
        {
          title: 'Margin test',
          body: 'Nudges will arrive here before things are due.',
          url: '/today',
          tag: 'margin-test',
        },
      );
      if (detail.result === 'sent') {
        sent += 1;
      } else if (detail.result === 'gone') {
        gone += 1;
        await auth.supabase.from('push_subscriptions').delete().eq('id', sub.id);
      } else {
        last = { statusCode: detail.statusCode, message: detail.message };
      }
    }

    if (sent > 0) return NextResponse.json({ ok: true, sent });

    if (gone > 0 && !last) {
      return jsonError(
        'This browser is no longer subscribed to push. Turn notifications off, then on again on this device.',
        410,
      );
    }
    if (last?.statusCode === 401 || last?.statusCode === 403) {
      return jsonError(
        `The push service rejected the server keys (HTTP ${last.statusCode}). Make sure the site was rebuilt with the same VAPID public key that matches VAPID_PRIVATE_KEY, then turn notifications off and on again.`,
        500,
      );
    }
    if (last?.statusCode === 400) {
      return jsonError(
        'The push service refused this browser subscription. Turn notifications off, then on again on this device.',
        500,
      );
    }
    const code = last?.statusCode ? ` (HTTP ${last.statusCode})` : '';
    const reason = last?.message ? `: ${last.message.slice(0, 160)}` : '';
    return jsonError(`Could not send the test notification${code}${reason}`, 500);
  } catch (error) {
    console.error(
      '[margin] Push test crashed:',
      error instanceof Error ? error.message : 'Unknown error',
    );
    return jsonError('The push test crashed on the server. Check the server logs for the reason.', 500);
  }
}
