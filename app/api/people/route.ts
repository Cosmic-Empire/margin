import { NextResponse } from 'next/server';

import { isRecord, jsonError, requireUser } from '@/lib/api';
import { cleanPersonName, normalizeNameKey } from '@/lib/names';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('That request was not valid.', 400);
  }
  if (!isRecord(body)) return jsonError('That request was not valid.', 400);

  const name = cleanPersonName(body.name);
  if (!name) return jsonError('Enter a name.', 400);

  const { data: existing } = await supabase
    .from('people')
    .select('id, name')
    .eq('user_id', user.id)
    .returns<{ id: string; name: string }[]>();
  const key = normalizeNameKey(name);
  const match = (existing ?? []).find((p) => normalizeNameKey(p.name) === key);
  if (match) return NextResponse.json({ person: match });

  const { data, error } = await supabase
    .from('people')
    .insert({ user_id: user.id, name })
    .select('id, name')
    .single();
  if (error || !data) return jsonError('Could not add that person.', 500);
  return NextResponse.json({ person: data }, { status: 201 });
}
