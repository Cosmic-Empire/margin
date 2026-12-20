import { NextResponse } from 'next/server';

import { hasSupabaseEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  if (!UUID_RE.test(id)) {
    return jsonError('That person was not found.', 404);
  }

  if (!hasSupabaseEnv()) {
    return jsonError('Supabase is not set up yet.', 503);
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonError('Please sign in again.', 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('That request was not valid.', 400);
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return jsonError('That request was not valid.', 400);
  }

  const targetId = (body as Record<string, unknown>).targetId;
  if (typeof targetId !== 'string' || !UUID_RE.test(targetId)) {
    return jsonError('Choose a person to merge with.', 400);
  }
  if (targetId === id) {
    return jsonError('Choose someone else to merge with.', 400);
  }

  // The database function moves notes and follow-ups in one transaction, under RLS.
  const { error } = await supabase.rpc('merge_people', {
    p_source_id: id,
    p_target_id: targetId,
  });

  if (error) {
    console.error('[orbit] Merge failed:', error.message);
    if (/not found/i.test(error.message)) {
      return jsonError('One of those people no longer exists.', 404);
    }
    return jsonError('Could not merge those people. Please try again.', 500);
  }

  return NextResponse.json({ ok: true, targetId });
}
