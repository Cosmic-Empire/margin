import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

import { getSupabaseEnv, hasSupabaseEnv } from '@/lib/env';

export const PUBLIC_PATHS = ['/', '/privacy', '/login', '/extension'];
const PROTECTED_PREFIXES = [
  '/today',
  '/inbox',
  '/items',
  '/week',
  '/plan',
  '/people',
  '/sources',
  '/settings',
];

const CACHE_HEADERS = ['cache-control', 'expires', 'pragma'] as const;

function redirectWithCookies(url: URL, source: NextResponse): NextResponse {
  const response = NextResponse.redirect(url);
  for (const cookie of source.cookies.getAll()) response.cookies.set(cookie);
  for (const header of CACHE_HEADERS) {
    const value = source.headers.get(header);
    if (value) response.headers.set(header, value);
  }
  return response;
}

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isLogin = pathname === '/login';
  const isAuthRoute = pathname.startsWith('/auth');

  if (!hasSupabaseEnv()) {
    if (PUBLIC_PATHS.includes(pathname) || isAuthRoute) {
      return NextResponse.next({ request });
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  let supabaseResponse = NextResponse.next({ request });
  const { url, key } = getSupabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      encode: 'tokens-only',
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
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

  let signedIn = false;
  try {
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims as { sub?: string } | undefined;
    signedIn = !error && Boolean(claims?.sub);
  } catch (error) {
    console.error(
      '[margin] Session check failed:',
      error instanceof Error ? error.message : 'Unknown error',
    );
  }

  if (isAuthRoute) return supabaseResponse;

  if (!signedIn && isProtected(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    loginUrl.searchParams.set('next', `${pathname}${request.nextUrl.search}`);
    return redirectWithCookies(loginUrl, supabaseResponse);
  }

  if (signedIn && isLogin) {
    return redirectWithCookies(new URL('/today', request.url), supabaseResponse);
  }

  return supabaseResponse;
}
