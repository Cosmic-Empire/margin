import { NextResponse } from 'next/server';

import { hasSupabaseEnv } from '@/lib/env';
import { safeNextPath } from '@/lib/redirect';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const nextPath = safeNextPath(url.searchParams.get('next'));

  const failureUrl = new URL('/login', url.origin);
  failureUrl.searchParams.set('error', 'link');

  if (!code || !hasSupabaseEnv()) {
    return NextResponse.redirect(failureUrl);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error('[margin] Auth callback failed:', error.message);
    return NextResponse.redirect(failureUrl);
  }

  return NextResponse.redirect(new URL(nextPath, url.origin));
}
