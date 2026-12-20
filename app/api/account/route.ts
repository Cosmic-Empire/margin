import { NextResponse } from 'next/server';

import { getAdminClient, jsonError, requireUser } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Hard delete: removes the auth user, which cascades every row. */
export async function DELETE(request: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const confirm =
    typeof body === 'object' && body !== null && 'confirm' in body
      ? (body as { confirm?: unknown }).confirm
      : undefined;
  if (confirm !== 'DELETE') {
    return jsonError('Type DELETE to confirm account removal.', 400);
  }

  const admin = getAdminClient();
  if (!admin) {
    return jsonError(
      'Account deletion needs SUPABASE_SERVICE_ROLE_KEY on the server.',
      503,
    );
  }

  const { error } = await admin.auth.admin.deleteUser(auth.user.id);
  if (error) {
    console.error('[margin] Account delete failed:', error.message);
    return jsonError('Could not delete the account. Please try again.', 500);
  }
  return NextResponse.json({ ok: true });
}
