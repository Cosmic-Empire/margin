import { NextResponse } from 'next/server';

import { isRecord, jsonError, requireUser } from '@/lib/api';
import { MAX_EXCERPT_LENGTH } from '@/lib/constants';
import { clampText } from '@/lib/dates';
import { parseIcsFeed } from '@/lib/canvas';
import { dedupeKey } from '@/lib/dedupe';
import { getProfile } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Pulls an iCal feed (Canvas calendar) and proposes the events as items. */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return jsonError('That source was not found.', 404);

  const { data: sourceRow, error: sourceError } = await supabase
    .from('sources')
    .select('id, type, label, config')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (sourceError) return jsonError('Could not load that source.', 500);
  if (!sourceRow) return jsonError('That source was not found.', 404);

  const source = sourceRow as { id: string; type: string; label: string | null; config: Record<string, unknown> | null };
  const feedUrl = isRecord(source.config) && typeof source.config.url === 'string' ? source.config.url : null;
  if (!feedUrl) return jsonError('That source has no feed link.', 400);

  let feedText: string;
  try {
    const response = await fetch(feedUrl, {
      signal: AbortSignal.timeout(20_000),
      headers: { accept: 'text/calendar, */*' },
      cache: 'no-store',
    });
    if (!response.ok) return jsonError(`The feed answered with status ${response.status}.`, 502);
    feedText = await response.text();
  } catch {
    return jsonError('Could not reach that feed. Check the link and try again.', 502);
  }

  const profile = await getProfile(supabase, user);
  const events = parseIcsFeed(feedText, profile.timezone);

  const { data: captureRow } = await supabase
    .from('captures')
    .insert({
      user_id: user.id,
      source_id: source.id,
      source_url: feedUrl,
      page_title: source.label ?? 'Calendar feed',
      excerpt: clampText(`${events.length} events from feed`, MAX_EXCERPT_LENGTH),
      content_hash: `feed-${events.length}-${new Date().toISOString().slice(0, 10)}`,
    })
    .select('id')
    .single();
  const captureId = captureRow ? (captureRow as { id: string }).id : null;

  let added = 0;
  let skipped = 0;
  for (const event of events) {
    const hasTime = event.startsAt ? !event.startsAt.includes('T14:00:00.000Z') : false;
    const kind = event.endsAt || hasTime ? 'event' : 'deadline';
    const key = dedupeKey({
      title: event.title,
      kind,
      dueAt: event.startsAt,
      sourceUrl: `uid:${event.uid}`,
    });
    const { data: inserted, error } = await supabase
      .from('items')
      .upsert(
        {
          user_id: user.id,
          capture_id: captureId,
          kind,
          title: event.title.slice(0, 160),
          due_at: event.startsAt,
          ends_at: event.endsAt,
          location: event.location,
          notes: event.notes,
          source_url: feedUrl,
          confidence: 0.85,
          status: 'proposed',
          dedupe_key: key,
        },
        { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true },
      )
      .select('id');
    if (error) continue;
    if (inserted && inserted.length > 0) added += 1;
    else skipped += 1;
  }

  await supabase
    .from('sources')
    .update({ last_synced_at: new Date().toISOString() })
    .eq('id', source.id)
    .eq('user_id', user.id);

  return NextResponse.json({ ok: true, added, skipped, total: events.length });
}
