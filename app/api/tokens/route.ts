import { NextResponse } from 'next/server';

import { hashToken, isRecord, jsonError, newToken, requireUser } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const label =
    isRecord(body) && typeof body.label === 'string' && body.label.trim()
      ? body.label.trim().slice(0, 80)
      : 'API token';

  const token = newToken();
  const { data, error } = await auth.supabase
    .from('api_tokens')
    .insert({
      user_id: auth.user.id,
      token_hash: hashToken(token),
      label,
    })
    .select('id, label, last_used_at, created_at')
    .single();

  if (error || !data) return jsonError('Could not create that token.', 500);
  // The token is shown once and never stored in clear text.
  return NextResponse.json({ token, record: data }, { status: 201 });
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
    return jsonError('That token was not found.', 404);
  }

  const { error } = await auth.supabase
    .from('api_tokens')
    .delete()
    .eq('id', body.id)
    .eq('user_id', auth.user.id);
  if (error) return jsonError('Could not revoke that token.', 500);
  return NextResponse.json({ ok: true });
}
