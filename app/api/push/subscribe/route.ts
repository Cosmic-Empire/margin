import { NextResponse } from 'next/server';

import { isValidTimeZone } from '@/lib/dates';
import { hasSupabaseEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ENDPOINT = 2048;
const MAX_KEY = 512;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

interface ParsedSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

function parseSubscription(value: unknown): ParsedSubscription | null {
  if (typeof value !== 'object' || value === null) return null;

  const record = value as { endpoint?: unknown; keys?: unknown };
  if (
    typeof record.endpoint !== 'string' ||
    record.endpoint.length > MAX_ENDPOINT ||
    !record.endpoint.startsWith('https://')
  ) {
    return null;
  }

  if (typeof record.keys !== 'object' || record.keys === null) return null;
  const keys = record.keys as { p256dh?: unknown; auth?: unknown };
  if (
    typeof keys.p256dh !== 'string' ||
    !keys.p256dh ||
    keys.p256dh.length > MAX_KEY ||
    typeof keys.auth !== 'string' ||
    !keys.auth ||
    keys.auth.length > MAX_KEY
  ) {
    return null;
  }

  return { endpoint: record.endpoint, p256dh: keys.p256dh, auth: keys.auth };
}

async function requireUser() {
  if (!hasSupabaseEnv()) {
    return { error: jsonError('Supabase is not set up yet.', 503) };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { error: jsonError('Please sign in again.', 401) };
  }

  return { supabase, user };
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return null;
    }
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const body = await readBody(request);
  if (!body) return jsonError('That request was not valid.', 400);

  const subscription = parseSubscription(body.subscription);
  if (!subscription) return jsonError('That notification device was not valid.', 400);

  let timezone = 'UTC';
  if (body.timezone !== undefined) {
    if (typeof body.timezone !== 'string' || !isValidTimeZone(body.timezone)) {
      return jsonError('Unknown timezone.', 400);
    }
    timezone = body.timezone;
  }

  const { error } = await auth.supabase.from('push_subscriptions').upsert(
    {
      user_id: auth.user.id,
      endpoint: subscription.endpoint,
      p256dh: subscription.p256dh,
      auth: subscription.auth,
      timezone,
    },
    { onConflict: 'endpoint' },
  );

  if (error) {
    console.error('[orbit] Push subscribe failed:', error.message);
    return jsonError(
      'Could not turn on reminders. Did you run supabase/migrations/0002_push.sql?',
      500,
    );
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const body = await readBody(request);
  if (!body) return jsonError('That request was not valid.', 400);

  const endpoint = body.endpoint;
  if (
    typeof endpoint !== 'string' ||
    !endpoint ||
    endpoint.length > MAX_ENDPOINT
  ) {
    return jsonError('That notification device was not valid.', 400);
  }

  const { error } = await auth.supabase
    .from('push_subscriptions')
    .delete()
    .eq('user_id', auth.user.id)
    .eq('endpoint', endpoint);

  if (error) {
    console.error('[orbit] Push unsubscribe failed:', error.message);
    return jsonError('Could not turn off reminders. Please try again.', 500);
  }

  return NextResponse.json({ ok: true });
}
