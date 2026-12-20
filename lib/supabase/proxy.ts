import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

import { getSupabaseEnv, hasSupabaseEnv } from '@/lib/env';

const CACHE_HEADERS = ['cache-control', 'expires', 'pragma'] as const;

function redirectWithCookies(
  url: URL,
  source: NextResponse,
): NextResponse {
  const response = NextResponse.redirect(url);
  for (const cookie of source.cookies.getAll()) {
    response.cookies.set(cookie);
  }

  for (const header of CACHE_HEADERS) {
    const value = source.headers.get(header);
    if (value) response.headers.set(header, value);
  }

  return response;
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isLogin = pathname === '/login';
  const isAuthRoute = pathname.startsWith('/auth');

  if (!hasSupabaseEnv()) {
    if (isLogin || isAuthRoute) {
      return NextResponse.next({ request });
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  let supabaseResponse = NextResponse.next({ request });
  const { url, key } = getSupabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      // Must match the browser client so both read the same cookie format.
      encode: 'tokens-only',
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([header, value]) =>
          supabaseResponse.headers.set(header, value),
        );
      },
    },
  });

  // Keep this call directly after createServerClient. It refreshes the session
  // and verifies the token before any routing decision.
  let signedIn = false;
  try {
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims as { sub?: string } | undefined;
    signedIn = !error && Boolean(claims?.sub);
  } catch (error) {
    console.error(
      '[orbit] Session check failed:',
      error instanceof Error ? error.message : 'Unknown error',
    );
  }

  if (isAuthRoute) {
    return supabaseResponse;
  }

  if (!signedIn && !isLogin) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', `${pathname}${request.nextUrl.search}`);
    }
    return redirectWithCookies(loginUrl, supabaseResponse);
  }

  if (signedIn && (isLogin || pathname === '/')) {
    return redirectWithCookies(new URL('/today', request.url), supabaseResponse);
  }

  return supabaseResponse;
}
