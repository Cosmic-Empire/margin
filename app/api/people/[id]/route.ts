import { NextResponse } from 'next/server';

import { hasSupabaseEnv } from '@/lib/env';
import { firstNameOf, normalizeNameKey } from '@/lib/names';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function PATCH(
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

  const rawName = (body as Record<string, unknown>).name;
  const name =
    typeof rawName === 'string' ? rawName.replace(/\s+/g, ' ').trim() : '';

  if (!name) {
    return jsonError('Enter a name.', 400);
  }
  if (name.length > 80) {
    return jsonError('Keep names under 80 characters.', 400);
  }

  const newKey = normalizeNameKey(name);
  if (!newKey) {
    return jsonError('Enter a name with at least one letter or number.', 400);
  }

  const { data: person, error: personError } = await supabase
    .from('people')
    .select('id')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (personError) {
    console.error('[orbit] Person lookup failed:', personError.message);
    return jsonError('Could not rename that person. Please try again.', 500);
  }
  if (!person) {
    return jsonError('That person was not found.', 404);
  }

  const { data: others, error: othersError } = await supabase
    .from('people')
    .select('id, name')
    .eq('user_id', user.id)
    .neq('id', id);

  if (othersError) {
    console.error('[orbit] People lookup failed:', othersError.message);
    return jsonError('Could not rename that person. Please try again.', 500);
  }

  const duplicate = (others ?? []).find(
    (other: { id: string; name: string }) => normalizeNameKey(other.name) === newKey,
  );
  if (duplicate) {
    return jsonError(
      `You already have ${firstNameOf(duplicate.name)}. Merge the two people instead.`,
      409,
    );
  }

  const { data: updated, error: updateError } = await supabase
    .from('people')
    .update({ name })
    .eq('id', id)
    .eq('user_id', user.id)
    .select('id, name')
    .single();

  if (updateError || !updated) {
    console.error(
      '[orbit] Rename failed:',
      updateError?.message ?? 'no row returned',
    );
    return jsonError('Could not rename that person. Please try again.', 500);
  }

  return NextResponse.json({
    person: { id: updated.id as string, name: updated.name as string },
  });
}
