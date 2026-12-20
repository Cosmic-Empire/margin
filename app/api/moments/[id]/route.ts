import { NextResponse } from 'next/server';

import { isValidTimeZone, tomorrowMorningInTimeZone } from '@/lib/dates';
import { hasSupabaseEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import type { NudgeAction } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ACTIONS: NudgeAction[] = ['done', 'snooze', 'dismiss'];

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  if (!UUID_RE.test(id)) {
    return jsonError('That follow-up was not found.', 404);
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

  const data = body as Record<string, unknown>;
  const action = data.action;
  if (typeof action !== 'string' || !ACTIONS.includes(action as NudgeAction)) {
    return jsonError('Unknown action.', 400);
  }

  let timezone = 'UTC';
  if (data.timezone !== undefined) {
    if (typeof data.timezone !== 'string' || !isValidTimeZone(data.timezone)) {
      return jsonError('Unknown timezone.', 400);
    }
    timezone = data.timezone;
  }

  const { data: existing, error: fetchError } = await supabase
    .from('moments')
    .select('id, status, person_id')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (fetchError) {
    console.error('[orbit] Moment lookup failed:', fetchError.message);
    return jsonError('Could not update that follow-up. Please try again.', 500);
  }
  if (!existing) {
    return jsonError('That follow-up was not found.', 404);
  }
  if (existing.status !== 'open') {
    return jsonError('This follow-up is already cleared.', 409);
  }

  const now = new Date();
  const update =
    action === 'done'
      ? { status: 'done' as const }
      : action === 'dismiss'
        ? { status: 'dismissed' as const }
        : {
            nudge_at: tomorrowMorningInTimeZone(now, timezone).toISOString(),
          };

  const { data: updated, error: updateError } = await supabase
    .from('moments')
    .update(update)
    .eq('id', id)
    .eq('user_id', user.id)
    .eq('status', 'open')
    .select('id')
    .maybeSingle();

  if (updateError) {
    console.error('[orbit] Moment update failed:', updateError.message);
    return jsonError('Could not update that follow-up. Please try again.', 500);
  }
  if (!updated) {
    return jsonError('This follow-up is already cleared.', 409);
  }

  if (action === 'done') {
    const { error: contactError } = await supabase
      .from('people')
      .update({ last_contacted_at: now.toISOString() })
      .eq('id', existing.person_id)
      .eq('user_id', user.id);

    if (contactError) {
      // The follow-up is cleared. Log the missed contact timestamp and move on.
      console.error(
        '[orbit] Could not update last contacted:',
        contactError.message,
      );
    }
  }

  return NextResponse.json({ ok: true, action });
}
