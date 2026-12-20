import { NextResponse } from 'next/server';

import { getAdminClient, hashToken, bearerToken, jsonError } from '@/lib/api';
import { buildIcs, type IcsEvent } from '@/lib/ical';
import { createClient } from '@/lib/supabase/server';
import { hasSupabaseEnv } from '@/lib/env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * iCal feed of plan blocks and dated open items.
 * Works with a session cookie or a personal API token (?token= or Bearer).
 */
export async function GET(request: Request) {
  if (!hasSupabaseEnv()) return jsonError('Supabase is not set up yet.', 503);
  const url = new URL(request.url);
  const token = url.searchParams.get('token') ?? bearerToken(request);

  let supabase;
  let userId: string | null = null;

  if (token) {
    const admin = getAdminClient();
    if (!admin) return jsonError('Token feeds need SUPABASE_SERVICE_ROLE_KEY.', 503);
    const { data } = await admin
      .from('api_tokens')
      .select('user_id')
      .eq('token_hash', hashToken(token))
      .maybeSingle();
    if (!data) return jsonError('That API token is not valid.', 401);
    userId = (data as { user_id: string }).user_id;
    supabase = admin;
  } else {
    supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return jsonError('Please sign in again.', 401);
    userId = user.id;
  }

  const [itemsRes, blocksRes] = await Promise.all([
    supabase
      .from('items')
      .select('id, title, due_at, ends_at, effort_minutes, source_url, status, notes')
      .eq('user_id', userId)
      .in('status', ['open', 'snoozed'])
      .not('due_at', 'is', null)
      .returns<
        {
          id: string;
          title: string;
          due_at: string | null;
          ends_at: string | null;
          effort_minutes: number | null;
          source_url: string | null;
          status: string;
          notes: string | null;
        }[]
      >(),
    supabase
      .from('plan_blocks')
      .select('id, item_id, starts_at, minutes, status')
      .eq('user_id', userId)
      .eq('status', 'planned')
      .returns<{ id: string; item_id: string; starts_at: string; minutes: number; status: string }[]>(),
  ]);

  if (itemsRes.error) return jsonError('Could not build the calendar feed.', 500);
  if (blocksRes.error) return jsonError('Could not build the calendar feed.', 500);

  const items = itemsRes.data ?? [];
  const titleById = new Map(items.map((item) => [item.id, item.title]));
  const events: IcsEvent[] = items.map((item) => ({
    uid: `item-${item.id}@margin`,
    title: item.title,
    startsAt: item.due_at!,
    endsAt: item.ends_at,
    minutes: item.effort_minutes ?? 30,
    url: item.source_url,
    description: item.notes,
  }));

  for (const block of blocksRes.data ?? []) {
    const title = titleById.get(block.item_id);
    events.push({
      uid: `block-${block.id}@margin`,
      title: title ? `Work: ${title}` : 'Work block',
      startsAt: block.starts_at,
      minutes: block.minutes,
      description: 'Planned work block from Margin',
    });
  }

  const ics = buildIcs(events, 'Margin');
  const download = url.searchParams.get('download') === '1';
  return new NextResponse(ics, {
    status: 200,
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'cache-control': 'no-store',
      ...(download
        ? { 'content-disposition': 'attachment; filename="margin.ics"' }
        : {}),
    },
  });
}
