import { NextResponse } from 'next/server';

import { isRecord, jsonError, requireUser } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('That request was not valid.', 400);
  }
  if (!isRecord(body) || !isRecord(body.subscription)) {
    return jsonError('That request was not valid.', 400);
  }
  const sub = body.subscription;
  const endpoint = typeof sub.endpoint === 'string' ? sub.endpoint : '';
  const keys = isRecord(sub.keys) ? sub.keys : null;
  const p256dh = keys && typeof keys.p256dh === 'string' ? keys.p256dh : '';
  const authKey = keys && typeof keys.auth === 'string' ? keys.auth : '';
  if (!endpoint || !p256dh || !authKey) {
    return jsonError('That push subscription is not valid.', 400);
  }

  const deviceLabel =
    typeof body.deviceLabel === 'string' && body.deviceLabel.trim()
      ? body.deviceLabel.trim().slice(0, 80)
      : null;

  const { error } = await auth.supabase.from('push_subscriptions').upsert(
    {
      user_id: auth.user.id,
      endpoint,
      keys: { p256dh, auth: authKey },
      device_label: deviceLabel,
    },
    { onConflict: 'endpoint' },
  );
  if (error) return jsonError('Could not save that device.', 500);
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('That request was not valid.', 400);
  }
  if (!isRecord(body) || typeof body.endpoint !== 'string') {
    return jsonError('That request was not valid.', 400);
  }

  const { error } = await auth.supabase
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', body.endpoint)
    .eq('user_id', auth.user.id);
  if (error) return jsonError('Could not remove that device.', 500);
  return NextResponse.json({ ok: true });
}
