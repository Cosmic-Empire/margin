import { NextResponse } from 'next/server';

import { jsonError, requireUser } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Full JSON export of the signed-in user's data. */
export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;

  const tables = [
    'profiles',
    'items',
    'captures',
    'people',
    'nudges',
    'plan_blocks',
    'sources',
    'corrections',
    'api_tokens',
    'push_subscriptions',
  ] as const;

  const result: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    account: { id: user.id, email: user.email ?? null },
  };

  for (const table of tables) {
    const { data, error } = await supabase.from(table).select('*');
    if (error) {
      return jsonError(`Could not export ${table}.`, 500);
    }
    if (table === 'api_tokens') {
      // Never export token hashes.
      result[table] = (data ?? []).map((row: Record<string, unknown>) => {
        const copy = { ...row };
        delete copy.token_hash;
        return copy;
      });
    } else if (table === 'push_subscriptions') {
      result[table] = (data ?? []).map((row: Record<string, unknown>) => {
        const copy = { ...row };
        delete copy.keys;
        return copy;
      });
    } else {
      result[table] = data ?? [];
    }
  }

  return new NextResponse(JSON.stringify(result, null, 2), {
    status: 200,
    headers: {
      'content-type': 'application/json',
      'content-disposition': 'attachment; filename="margin-export.json"',
    },
  });
}
