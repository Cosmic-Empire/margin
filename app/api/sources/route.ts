import { NextResponse } from 'next/server';

import { isRecord, jsonError, requireUser } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('That request was not valid.', 400);
  }
  if (!isRecord(body)) return jsonError('That request was not valid.', 400);

  const type = body.type;
  if (type !== 'canvas_feed' && type !== 'calendar') {
    return jsonError('Only Canvas feeds and calendar links can be added here.', 400);
  }
  if (typeof body.url !== 'string' || !body.url.trim()) {
    return jsonError('Paste the feed link first.', 400);
  }
  let feedUrl: URL;
  try {
    feedUrl = new URL(body.url.trim());
  } catch {
    return jsonError('That feed link is not valid.', 400);
  }
  if (feedUrl.protocol !== 'https:' && feedUrl.protocol !== 'http:') {
    return jsonError('The feed link must start with https://.', 400);
  }

  const label =
    typeof body.label === 'string' && body.label.trim()
      ? body.label.trim().slice(0, 80)
      : type === 'canvas_feed'
        ? 'Canvas calendar feed'
        : 'Calendar feed';

  const { data, error } = await auth.supabase
    .from('sources')
    .insert({
      user_id: auth.user.id,
      type,
      label,
      config: { url: feedUrl.toString() },
    })
    .select('id, type, label, config, last_synced_at, created_at')
    .single();
  if (error || !data) return jsonError('Could not add that source.', 500);
  return NextResponse.json({ source: data }, { status: 201 });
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
  if (!isRecord(body) || typeof body.id !== 'string' || !UUID_RE.test(body.id)) {
    return jsonError('That source was not found.', 404);
  }
  const { error } = await auth.supabase
    .from('sources')
    .delete()
    .eq('id', body.id)
    .eq('user_id', auth.user.id);
  if (error) return jsonError('Could not remove that source.', 500);
  return NextResponse.json({ ok: true });
}
