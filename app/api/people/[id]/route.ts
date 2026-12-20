import { NextResponse } from 'next/server';

import { isRecord, jsonError, requireUser } from '@/lib/api';
import { cleanPersonName } from '@/lib/names';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError('That person was not found.', 404);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('That request was not valid.', 400);
  }
  if (!isRecord(body)) return jsonError('That request was not valid.', 400);

  const updates: Record<string, unknown> = {};
  if (body.name !== undefined) {
    const name = cleanPersonName(body.name);
    if (!name) return jsonError('Enter a name.', 400);
    updates.name = name;
  }
  if (body.contacted === true) updates.last_contacted_at = new Date().toISOString();

  if (Object.keys(updates).length === 0) return jsonError('Nothing to update.', 400);

  const { error } = await supabase
    .from('people')
    .update(updates)
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) return jsonError('Could not update that person.', 500);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError('That person was not found.', 404);
  const { error } = await supabase.from('people').delete().eq('id', id).eq('user_id', user.id);
  if (error) return jsonError('Could not delete that person.', 500);
  return NextResponse.json({ ok: true });
}
