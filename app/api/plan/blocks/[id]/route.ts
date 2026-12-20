import { NextResponse } from 'next/server';

import { isRecord, jsonError, requireUser } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError('That block was not found.', 404);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('That request was not valid.', 400);
  }
  if (!isRecord(body)) return jsonError('That request was not valid.', 400);

  const updates: Record<string, unknown> = { manual: true };
  if (body.status !== undefined) {
    if (body.status !== 'planned' && body.status !== 'done' && body.status !== 'skipped') {
      return jsonError('Unknown block status.', 400);
    }
    updates.status = body.status;
  }
  if (body.startsAt !== undefined) {
    if (typeof body.startsAt !== 'string') return jsonError('Invalid start time.', 400);
    const date = new Date(body.startsAt);
    if (Number.isNaN(date.getTime())) return jsonError('Invalid start time.', 400);
    updates.starts_at = date.toISOString();
  }
  if (body.minutes !== undefined) {
    if (
      typeof body.minutes !== 'number' ||
      !Number.isInteger(body.minutes) ||
      body.minutes < 5 ||
      body.minutes > 480
    ) {
      return jsonError('Block length must be 5 to 480 minutes.', 400);
    }
    updates.minutes = body.minutes;
  }

  const { error } = await supabase
    .from('plan_blocks')
    .update(updates)
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) return jsonError('Could not update that block.', 500);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError('That block was not found.', 404);
  const { error } = await auth.supabase
    .from('plan_blocks')
    .delete()
    .eq('id', id)
    .eq('user_id', auth.user.id);
  if (error) return jsonError('Could not delete that block.', 500);
  return NextResponse.json({ ok: true });
}
