import { NextResponse } from 'next/server';

import { jsonError, isRecord, resolveCaptureUser } from '@/lib/api';
import { MAX_EXCERPT_LENGTH, MAX_TEXT_LENGTH } from '@/lib/constants';
import { clampText, isValidTimeZone } from '@/lib/dates';
import { dedupeKey, isLikelyDuplicate } from '@/lib/dedupe';
import { extractItems } from '@/lib/llm/extract';
import { LlmError } from '@/lib/llm/provider';
import { normalizeNameKey } from '@/lib/names';
import { mapItem, ITEM_COLUMNS } from '@/lib/queries';
import { getProfile } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function hashContent(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export async function POST(request: Request) {
  const auth = await resolveCaptureUser(request);
  if (auth.error) return auth.error;
  const { supabase, userId } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('That request was not valid.', 400);
  }
  if (!isRecord(body)) return jsonError('That request was not valid.', 400);

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) return jsonError('Add some text to capture first.', 400);
  if (text.length > MAX_TEXT_LENGTH * 2) {
    return jsonError('That capture is too long. Try just the relevant part.', 400);
  }

  const url = typeof body.url === 'string' && body.url.trim() ? body.url.trim().slice(0, 2000) : null;
  const title =
    typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 300) : null;
  const sourceType =
    typeof body.source === 'string' && body.source.trim() ? body.source.trim() : auth.via === 'token' ? 'api' : 'web';

  let timezone = 'UTC';
  try {
    const profile = await getProfile(supabase, { id: userId } as never);
    timezone = profile.timezone;
  } catch {
    timezone = 'UTC';
  }
  if (typeof body.timezone === 'string' && isValidTimeZone(body.timezone)) {
    timezone = body.timezone;
  }

  const now = new Date();

  let sourceId: string | null = null;
  if (typeof body.sourceId === 'string') {
    const { data: source } = await supabase
      .from('sources')
      .select('id')
      .eq('id', body.sourceId)
      .eq('user_id', userId)
      .maybeSingle();
    if (source) sourceId = (source as { id: string }).id;
  } else {
    const { data: source } = await supabase
      .from('sources')
      .insert({ user_id: userId, type: sourceType, label: sourceType })
      .select('id')
      .single();
    if (source) sourceId = (source as { id: string }).id;
  }

  const { data: captureRow, error: captureError } = await supabase
    .from('captures')
    .insert({
      user_id: userId,
      source_id: sourceId,
      source_url: url,
      page_title: title,
      excerpt: clampText(text, MAX_EXCERPT_LENGTH),
      content_hash: hashContent(`${url ?? ''}|${text}`),
    })
    .select('id')
    .single();

  if (captureError || !captureRow) {
    console.error('[margin] Capture insert failed:', captureError?.message);
    return jsonError('Could not save that capture. Please try again.', 500);
  }
  const captureId = (captureRow as { id: string }).id;

  let examples: string[] = [];
  try {
    const { data } = await supabase
      .from('corrections')
      .select('field, before, after')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(8)
      .returns<{ field: string; before: string | null; after: string | null }[]>();
    examples = (data ?? [])
      .filter((row) => row.before && row.after)
      .map((row) => `Field ${row.field}: "${row.before}" should be "${row.after}"`);
  } catch {
    examples = [];
  }

  let extracted;
  try {
    extracted = await extractItems({
      text,
      title,
      url,
      now,
      timezone,
      examples,
    });
  } catch (error) {
    if (error instanceof LlmError) {
      return jsonError(error.message, error.status);
    }
    console.error('[margin] Extraction failed:', error instanceof Error ? error.message : 'unknown');
    return jsonError('Could not read that capture. Please try again.', 500);
  }

  if (extracted.items.length === 0) {
    return NextResponse.json({ captureId, items: [], saved: 0 }, { status: 201 });
  }

  // Match people by first name, ignoring case and accents.
  const { data: existingPeople } = await supabase
    .from('people')
    .select('id, name')
    .eq('user_id', userId)
    .returns<{ id: string; name: string }[]>();
  const peopleByKey = new Map<string, string>();
  for (const person of existingPeople ?? []) {
    const key = normalizeNameKey(person.name);
    if (key && !peopleByKey.has(key)) peopleByKey.set(key, person.id);
  }

  const { data: openItems } = await supabase
    .from('items')
    .select('title, kind, due_at')
    .eq('user_id', userId)
    .in('status', ['proposed', 'open', 'snoozed'])
    .returns<{ title: string; kind: string; due_at: string | null }[]>();
  const knownItems = (openItems ?? []).map((row) => ({
    title: row.title,
    kind: row.kind,
    dueAt: row.due_at,
  }));

  const createdIds: string[] = [];
  const skippedKeys: string[] = [];

  for (const item of extracted.items) {
    const key = dedupeKey({
      title: item.title,
      kind: item.kind,
      dueAt: item.dueAt,
      sourceUrl: url,
    });

    // The model can word the same obligation in different ways between captures.
    const duplicate = knownItems.some((existing) =>
      isLikelyDuplicate(existing, {
        title: item.title,
        kind: item.kind,
        dueAt: item.dueAt,
      }),
    );
    if (duplicate) {
      skippedKeys.push(key);
      continue;
    }

    let personId: string | null = null;
    if (item.personName) {
      const personKey = normalizeNameKey(item.personName);
      if (personKey) {
        const existing = peopleByKey.get(personKey);
        if (existing) {
          personId = existing;
        } else {
          const { data: created } = await supabase
            .from('people')
            .insert({ user_id: userId, name: item.personName })
            .select('id')
            .single();
          if (created) {
            personId = (created as { id: string }).id;
            peopleByKey.set(personKey, personId);
          }
        }
      }
    }

    const row = {
      user_id: userId,
      capture_id: captureId,
      person_id: personId,
      kind: item.kind,
      title: item.title,
      due_at: item.dueAt,
      ends_at: item.endsAt,
      location: item.location,
      amount_cents: item.amountCents,
      notes: item.notes,
      source_url: url,
      confidence: item.confidence,
      status: 'proposed',
      effort_minutes: item.effortMinutes,
      dedupe_key: key,
    };

    const { data: inserted, error: insertError } = await supabase
      .from('items')
      .upsert(row, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true })
      .select(ITEM_COLUMNS);

    if (insertError) {
      console.error('[margin] Item insert failed:', insertError.message);
      continue;
    }
    if (inserted && inserted.length > 0) {
      createdIds.push((inserted[0] as { id: string }).id);
      knownItems.push({ title: item.title, kind: item.kind, dueAt: item.dueAt });
    } else {
      skippedKeys.push(key);
    }
  }

  const { data: items } = await supabase
    .from('items')
    .select(ITEM_COLUMNS)
    .in('id', createdIds.length > 0 ? createdIds : ['00000000-0000-0000-0000-000000000000'])
    .returns<Record<string, unknown>[]>();

  return NextResponse.json(
    {
      captureId,
      items: (items ?? []).map((row) => mapItem(row as never)),
      saved: createdIds.length,
      duplicates: skippedKeys.length,
    },
    { status: 201 },
  );
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}
