import { NextResponse } from 'next/server';

import { isRecord, jsonError, requireUser } from '@/lib/api';
import { isValidTimeZone } from '@/lib/dates';
import { getProfile } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function validTime(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${match[1]}:${match[2]}`;
}

export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const profile = await getProfile(auth.supabase, auth.user);
  return NextResponse.json({ profile });
}

export async function PATCH(request: Request) {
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

  await getProfile(supabase, user);
  const updates: Record<string, unknown> = {};

  if (body.timezone !== undefined) {
    if (typeof body.timezone !== 'string' || !isValidTimeZone(body.timezone)) {
      return jsonError('Unknown timezone.', 400);
    }
    updates.timezone = body.timezone;
  }
  if (body.quietStart !== undefined) {
    const value = validTime(body.quietStart);
    if (!value) return jsonError('Quiet start must be HH:MM.', 400);
    updates.quiet_start = value;
  }
  if (body.quietEnd !== undefined) {
    const value = validTime(body.quietEnd);
    if (!value) return jsonError('Quiet end must be HH:MM.', 400);
    updates.quiet_end = value;
  }
  if (body.digestEnabled !== undefined) {
    if (typeof body.digestEnabled !== 'boolean') return jsonError('Invalid digest setting.', 400);
    updates.digest_enabled = body.digestEnabled;
  }
  if (body.theme !== undefined) {
    if (body.theme !== 'system' && body.theme !== 'light' && body.theme !== 'dark') {
      return jsonError('Invalid theme.', 400);
    }
    updates.theme = body.theme;
  }
  if (body.dailyCapacityMinutes !== undefined) {
    if (
      typeof body.dailyCapacityMinutes !== 'number' ||
      !Number.isInteger(body.dailyCapacityMinutes) ||
      body.dailyCapacityMinutes < 15 ||
      body.dailyCapacityMinutes > 720
    ) {
      return jsonError('Daily capacity must be 15 to 720 minutes.', 400);
    }
    updates.daily_capacity_minutes = body.dailyCapacityMinutes;
  }

  if (Object.keys(updates).length === 0) {
    const profile = await getProfile(supabase, user);
    return NextResponse.json({ profile });
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', user.id)
    .select('id, timezone, quiet_start, quiet_end, digest_enabled, theme, daily_capacity_minutes')
    .single();
  if (error || !data) return jsonError('Could not save settings.', 500);
  return NextResponse.json({ profile: data });
}
