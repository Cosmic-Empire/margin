import { createBrowserClient } from '@supabase/ssr';

import { getSupabaseEnv } from '@/lib/env';

export function createClient() {
  const { url, key } = getSupabaseEnv();
  return createBrowserClient(url, key, {
    // Keep the large Google user profile out of auth cookies. Large session
    // cookies can make the next request fail with HTTP 431.
    cookies: { encode: 'tokens-only' },
  });
}
