import { NextResponse } from 'next/server';

import { MAX_NOTE_LENGTH } from '@/lib/constants';
import { isValidTimeZone } from '@/lib/dates';
import { hasSupabaseEnv } from '@/lib/env';
import { ExtractionError, extractPeople } from '@/lib/extract';
import { normalizeNameKey } from '@/lib/names';
import { createClient } from '@/lib/supabase/server';
import type {
  CaptureResponse,
  MomentKind,
  MomentStatus,
  PersonLite,
  SavedCapture,
  TimelineMoment,
} from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RawInsertedMoment {
  id: string;
  kind: MomentKind;
  summary: string;
  event_at: string | null;
  nudge_at: string | null;
  nudge_text: string | null;
  status: MomentStatus;
  created_at: string;
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nameKey(name: string): string {
  return normalizeNameKey(name) || name.trim().toLowerCase();
}

function stringArray(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .slice(0, limit);
}

export async function POST(request: Request) {
  if (!hasSupabaseEnv()) {
    return jsonError(
      'Supabase is not set up yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
      503,
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonError('Please sign in again.', 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('That request was not valid.', 400);
  }

  if (!isRecord(body)) {
    return jsonError('That request was not valid.', 400);
  }

  const text =
    typeof body.text === 'string'
      ? body.text.replace(/\r\n/g, '\n').trim()
      : '';

  if (!text) {
    return jsonError('Write a quick note first.', 400);
  }
  if (text.length > MAX_NOTE_LENGTH) {
    return jsonError(`Keep notes under ${MAX_NOTE_LENGTH} characters.`, 400);
  }

  let timezone = 'UTC';
  if (body.timezone !== undefined) {
    if (typeof body.timezone !== 'string' || !isValidTimeZone(body.timezone)) {
      return jsonError('Unknown timezone.', 400);
    }
    timezone = body.timezone;
  }

  let personId: string | null = null;
  if (body.personId !== undefined && body.personId !== null && body.personId !== '') {
    if (typeof body.personId !== 'string' || !UUID_RE.test(body.personId)) {
      return jsonError('That person was not found.', 404);
    }
    personId = body.personId;
  }

  let scopedPerson: PersonLite | null = null;
  if (personId) {
    const { data, error } = await supabase
      .from('people')
      .select('id, name')
      .eq('id', personId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) {
      console.error('[orbit] Person lookup failed:', error.message);
      return jsonError('Could not load that person. Please try again.', 500);
    }
    if (!data) {
      return jsonError('That person no longer exists.', 404);
    }
    scopedPerson = { id: data.id as string, name: data.name as string };
  }

  const now = new Date();
  let extractedPeople;
  try {
    extractedPeople = await extractPeople({
      text,
      now,
      timezone,
      scopedPersonName: scopedPerson?.name,
    });
  } catch (error) {
    if (error instanceof ExtractionError) {
      return jsonError(error.message, error.status);
    }
    console.error(
      '[orbit] Note extraction failed:',
      error instanceof Error ? error.message : 'Unknown error',
    );
    return jsonError('Could not read that note. Please try again.', 500);
  }

  // Match people by first name, ignoring case and accents.
  const { data: existingPeople, error: peopleError } = await supabase
    .from('people')
    .select('id, name')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true });

  if (peopleError) {
    console.error('[orbit] People lookup failed:', peopleError.message);
    return jsonError('Could not save that note. Please try again.', 500);
  }

  const peopleByKey = new Map<string, PersonLite>();
  for (const person of (existingPeople ?? []) as PersonLite[]) {
    const key = nameKey(person.name);
    if (!peopleByKey.has(key)) {
      peopleByKey.set(key, { id: person.id, name: person.name });
    }
  }

  const captures: SavedCapture[] = [];
  const noteIds: string[] = [];
  const newPersonIds: string[] = [];

  try {
    for (const extracted of extractedPeople) {
      let person: PersonLite;
      let newPerson = false;

      if (scopedPerson) {
        person = scopedPerson;
      } else {
        const key = nameKey(extracted.name);
        const existing = peopleByKey.get(key);
        if (existing) {
          person = existing;
        } else {
          const { data: created, error: createError } = await supabase
            .from('people')
            .insert({ user_id: user.id, name: extracted.name })
            .select('id, name')
            .single();

          if (createError || !created) {
            throw new Error(
              `Could not create person: ${createError?.message ?? 'no row returned'}`,
            );
          }

          person = { id: created.id as string, name: created.name as string };
          newPerson = true;
          newPersonIds.push(person.id);
          peopleByKey.set(key, person);
        }
      }

      const { data: noteRow, error: noteError } = await supabase
        .from('notes')
        .insert({
          user_id: user.id,
          person_id: person.id,
          raw_text: text,
        })
        .select('id')
        .single();

      if (noteError || !noteRow) {
        throw new Error(
          `Could not create note: ${noteError?.message ?? 'no row returned'}`,
        );
      }

      const noteId = noteRow.id as string;
      noteIds.push(noteId);

      const momentRows = extracted.moments.map((moment) => ({
        user_id: user.id,
        person_id: person.id,
        note_id: noteId,
        kind: moment.kind,
        summary: moment.summary,
        event_at: moment.eventAt,
        nudge_at: moment.nudgeAt,
        nudge_text: moment.nudgeText,
        status: 'open' as const,
      }));

      const { data: insertedMoments, error: momentsError } = await supabase
        .from('moments')
        .insert(momentRows)
        .select(
          'id, kind, summary, event_at, nudge_at, nudge_text, status, created_at',
        );

      if (momentsError || !insertedMoments || insertedMoments.length === 0) {
        throw new Error(
          `Could not create moments: ${momentsError?.message ?? 'no rows returned'}`,
        );
      }

      const moments: TimelineMoment[] = (
        insertedMoments as RawInsertedMoment[]
      ).map((moment) => ({
        id: moment.id,
        kind: moment.kind,
        summary: moment.summary,
        eventAt: moment.event_at,
        nudgeAt: moment.nudge_at,
        nudgeText: moment.nudge_text,
        status: moment.status,
        createdAt: moment.created_at,
      }));

      captures.push({ person, noteId, newPerson, moments });
    }
  } catch (error) {
    console.error(
      '[orbit] Capture write failed:',
      error instanceof Error ? error.message : 'Unknown error',
    );

    // Best-effort rollback so a partial save never stays behind.
    if (noteIds.length > 0) {
      await supabase
        .from('notes')
        .delete()
        .in('id', noteIds)
        .eq('user_id', user.id);
    }
    if (newPersonIds.length > 0) {
      await supabase
        .from('people')
        .delete()
        .in('id', newPersonIds)
        .eq('user_id', user.id);
    }

    return jsonError('Could not save that note. Please try again.', 500);
  }

  const response: CaptureResponse = {
    captures,
    undo: { noteIds, newPersonIds },
  };

  return NextResponse.json(response, { status: 201 });
}

export async function DELETE(request: Request) {
  if (!hasSupabaseEnv()) {
    return jsonError('Supabase is not set up yet.', 503);
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonError('Please sign in again.', 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError('That request was not valid.', 400);
  }

  if (!isRecord(body)) {
    return jsonError('That request was not valid.', 400);
  }

  const noteIds = stringArray(body.noteIds, 25).filter((id) => UUID_RE.test(id));
  const newPersonIds = stringArray(body.newPersonIds, 25).filter((id) =>
    UUID_RE.test(id),
  );

  if (noteIds.length === 0) {
    return jsonError('Nothing to undo.', 400);
  }

  const { error: deleteError } = await supabase
    .from('notes')
    .delete()
    .in('id', noteIds)
    .eq('user_id', user.id);

  if (deleteError) {
    console.error('[orbit] Undo failed:', deleteError.message);
    return jsonError('Could not undo that note. Please try again.', 500);
  }

  // A person created by this capture should disappear too, but only when no
  // other notes were added to them in the meantime.
  for (const personId of newPersonIds) {
    const { count, error: countError } = await supabase
      .from('notes')
      .select('id', { count: 'exact', head: true })
      .eq('person_id', personId)
      .eq('user_id', user.id);

    if (!countError && count === 0) {
      await supabase
        .from('people')
        .delete()
        .eq('id', personId)
        .eq('user_id', user.id);
    }
  }

  return NextResponse.json({ ok: true });
}
