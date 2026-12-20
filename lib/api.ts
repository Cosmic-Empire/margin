import { createHash } from 'node:crypto';
import { createClient as createSupabaseClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

import { hasSupabaseEnv } from './env';
import { createClient } from './supabase/server';

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function base64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function newToken(): string {
  return `mrg_${base64Url(crypto.getRandomValues(new Uint8Array(24)))}`;
}

export function getAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireUser(): Promise<
  | { supabase: SupabaseClient; user: User; error: null }
  | { supabase: null; user: null; error: NextResponse }
> {
  if (!hasSupabaseEnv()) {
    return {
      supabase: null,
      user: null,
      error: jsonError('Supabase is not set up yet.', 503),
    };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { supabase: null, user: null, error: jsonError('Please sign in again.', 401) };
  }
  return { supabase, user, error: null };
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

/**
 * Auth for capture endpoints: a signed-in session, or a personal API token
 * (hashed in api_tokens) used with the service-role client scoped by user_id.
 */
export async function resolveCaptureUser(request: Request): Promise<
  | { supabase: SupabaseClient; userId: string; via: 'session' | 'token'; error: null }
  | { supabase: null; userId: null; via: null; error: NextResponse }
> {
  const token = bearerToken(request);
  if (token && hasSupabaseEnv()) {
    const admin = getAdminClient();
    if (admin) {
      const { data, error } = await admin
        .from('api_tokens')
        .select('id, user_id')
        .eq('token_hash', hashToken(token))
        .maybeSingle();
      if (!error && data) {
        await admin
          .from('api_tokens')
          .update({ last_used_at: new Date().toISOString() })
          .eq('id', (data as { id: string }).id);
        return {
          supabase: admin,
          userId: (data as { user_id: string }).user_id,
          via: 'token',
          error: null,
        };
      }
      return {
        supabase: null,
        userId: null,
        via: null,
        error: jsonError('That API token is not valid.', 401),
      };
    }
  }

  const result = await requireUser();
  if (result.error) {
    return { supabase: null, userId: null, via: null, error: result.error };
  }
  return { supabase: result.supabase, userId: result.user.id, via: 'session', error: null };
}
