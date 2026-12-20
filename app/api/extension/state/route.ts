import { NextResponse } from 'next/server';

import { resolveCaptureUser } from '@/lib/api';
import { endOfDayInTimeZone, startOfDayInTimeZone } from '@/lib/dates';
import { getProfile } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ItemLite {
  id: string;
  title: string;
  kind: string;
  due_at: string | null;
  confidence: number | null;
}

function mapLite(row: ItemLite) {
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    dueAt: row.due_at,
    confidence: row.confidence,
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

/** Counts and short lists for the extension popup, side panel, and badge. */
export async function GET(request: Request) {
  const auth = await resolveCaptureUser(request);
  if (auth.error) return auth.error;
  const { supabase, userId } = auth;

  let timezone = 'UTC';
  try {
    const profile = await getProfile(supabase, { id: userId });
    timezone = profile.timezone;
  } catch {
    timezone = 'UTC';
  }

  const now = new Date();
  const start = startOfDayInTimeZone(now, timezone).toISOString();
  const end = endOfDayInTimeZone(now, timezone).toISOString();

  const [reviewRes, todayRes, reviewCountRes, dueTodayCountRes] = await Promise.all([
    supabase
      .from('items')
      .select('id, title, kind, due_at, confidence')
      .eq('user_id', userId)
      .eq('status', 'proposed')
      .order('created_at', { ascending: false })
      .limit(25)
      .returns<ItemLite[]>(),
    supabase
      .from('items')
      .select('id, title, kind, due_at, confidence')
      .eq('user_id', userId)
      .in('status', ['open', 'snoozed'])
      .not('due_at', 'is', null)
      .gte('due_at', start)
      .lt('due_at', end)
      .order('due_at', { ascending: true })
      .limit(25)
      .returns<ItemLite[]>(),
    supabase
      .from('items')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('status', 'proposed'),
    supabase
      .from('items')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .in('status', ['open', 'snoozed'])
      .gte('due_at', start)
      .lt('due_at', end),
  ]);

  return NextResponse.json({
    reviewCount: reviewCountRes.count ?? 0,
    dueTodayCount: dueTodayCountRes.count ?? 0,
    review: (reviewRes.data ?? []).map(mapLite),
    today: (todayRes.data ?? []).map(mapLite),
  });
}
