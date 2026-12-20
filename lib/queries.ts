import type { SupabaseClient } from '@supabase/supabase-js';

import { endOfDayInTimeZone } from './dates';
import { firstNameOf } from './names';
import type {
  MomentKind,
  MomentStatus,
  NudgeItem,
  PersonDetailData,
  PersonHeader,
  PersonLite,
  PersonListItem,
  TimelineEntry,
  TimelineMoment,
} from './types';

type Db = SupabaseClient;

const NUDGE_SELECT = `
  id,
  kind,
  summary,
  event_at,
  nudge_at,
  nudge_text,
  created_at,
  person:people!inner(id, name),
  note:notes(id, raw_text, created_at)
`;

interface RawNudgeRow {
  id: string;
  kind: MomentKind;
  summary: string;
  event_at: string | null;
  nudge_at: string;
  nudge_text: string | null;
  created_at: string;
  person: { id: string; name: string } | null;
  note: { id: string; raw_text: string; created_at: string } | null;
}

interface RawNoteRow {
  id: string;
  raw_text: string;
  created_at: string;
}

interface RawMomentRow {
  id: string;
  kind: MomentKind;
  summary: string;
  event_at: string | null;
  nudge_at: string | null;
  nudge_text: string | null;
  status: MomentStatus;
  note_id: string | null;
  created_at: string;
}

interface RawPersonRow {
  id: string;
  name: string;
  last_contacted_at: string | null;
  created_at: string;
}

interface RawPersonWithNotes extends RawPersonRow {
  notes: RawNoteRow[] | null;
}

function fallbackNudge(kind: MomentKind, firstName: string): string {
  const who = firstName || 'them';
  switch (kind) {
    case 'event':
      return `Ask ${who} how it went`;
    case 'status':
      return `Check in on ${who}`;
    case 'promise':
      return `Follow up with ${who}`;
    case 'fact':
      return `Wish ${who} a happy birthday`;
  }
}

function toNudgeItem(row: RawNudgeRow): NudgeItem | null {
  if (!row.person) return null;

  return {
    id: row.id,
    kind: row.kind,
    summary: row.summary,
    eventAt: row.event_at,
    nudgeAt: row.nudge_at,
    nudgeText:
      row.nudge_text?.trim() || fallbackNudge(row.kind, firstNameOf(row.person.name)),
    createdAt: row.created_at,
    person: { id: row.person.id, name: row.person.name },
    note: row.note
      ? {
          id: row.note.id,
          rawText: row.note.raw_text,
          createdAt: row.note.created_at,
        }
      : null,
  };
}

/**
 * Follow-ups that are due by the end of today in the user's time zone.
 * This includes overdue items and items scheduled for later today.
 */
export async function getDueNudges(
  supabase: Db,
  now: Date,
  timezone: string,
  userId?: string,
): Promise<NudgeItem[]> {
  const dueBefore = endOfDayInTimeZone(now, timezone).toISOString();

  let query = supabase
    .from('moments')
    .select(NUDGE_SELECT)
    .eq('status', 'open')
    .not('nudge_at', 'is', null)
    .lte('nudge_at', dueBefore)
    .order('nudge_at', { ascending: true });

  // The reminder job uses the service role key, so it scopes by user here.
  if (userId) {
    query = query.eq('user_id', userId);
  }

  const { data, error } = await query.returns<RawNudgeRow[]>();

  if (error) {
    throw new Error(`Could not load follow-ups: ${error.message}`);
  }

  return (data ?? [])
    .map(toNudgeItem)
    .filter((item): item is NudgeItem => item !== null);
}

function latestNote(notes: RawNoteRow[] | null): RawNoteRow | null {
  if (!notes || notes.length === 0) return null;
  return notes.reduce((latest, note) =>
    Date.parse(note.created_at) > Date.parse(latest.created_at) ? note : latest,
  );
}

/**
 * Everyone in the directory, sorted by most recent activity.
 */
export async function getPeopleDirectory(supabase: Db): Promise<PersonListItem[]> {
  const { data, error } = await supabase
    .from('people')
    .select('id, name, last_contacted_at, created_at, notes(id, raw_text, created_at)')
    .returns<RawPersonWithNotes[]>();

  if (error) {
    throw new Error(`Could not load people: ${error.message}`);
  }

  const items = (data ?? []).map((person): PersonListItem => {
    const note = latestNote(person.notes);
    const activityCandidates = [
      person.created_at,
      person.last_contacted_at,
      note?.created_at,
    ].filter((value): value is string => Boolean(value));
    const lastActivityAt = activityCandidates.reduce((latest, value) =>
      Date.parse(value) > Date.parse(latest) ? value : latest,
    );

    return {
      id: person.id,
      name: person.name,
      lastContactedAt: person.last_contacted_at,
      createdAt: person.created_at,
      lastNoteText: note?.raw_text ?? null,
      lastNoteAt: note?.created_at ?? null,
      lastActivityAt,
    };
  });

  return items.sort((a, b) => {
    const byActivity = Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt);
    return byActivity !== 0 ? byActivity : a.name.localeCompare(b.name);
  });
}

/**
 * One person, their open follow-ups, notes timeline and the names needed for merging.
 * Returns null when the person does not exist or belongs to another user.
 */
export async function getPersonDetail(
  supabase: Db,
  personId: string,
): Promise<PersonDetailData | null> {
  const [personRes, notesRes, momentsRes, peopleRes] = await Promise.all([
    supabase
      .from('people')
      .select('id, name, last_contacted_at, created_at')
      .eq('id', personId)
      .maybeSingle(),
    supabase
      .from('notes')
      .select('id, raw_text, created_at')
      .eq('person_id', personId)
      .order('created_at', { ascending: false })
      .returns<RawNoteRow[]>(),
    supabase
      .from('moments')
      .select(
        'id, kind, summary, event_at, nudge_at, nudge_text, status, note_id, created_at',
      )
      .eq('person_id', personId)
      .order('created_at', { ascending: false })
      .returns<RawMomentRow[]>(),
    supabase
      .from('people')
      .select('id, name')
      .order('name', { ascending: true })
      .returns<PersonLite[]>(),
  ]);

  if (personRes.error) {
    throw new Error(`Could not load person: ${personRes.error.message}`);
  }
  if (notesRes.error) {
    throw new Error(`Could not load notes: ${notesRes.error.message}`);
  }
  if (momentsRes.error) {
    throw new Error(`Could not load moments: ${momentsRes.error.message}`);
  }
  if (peopleRes.error) {
    throw new Error(`Could not load people: ${peopleRes.error.message}`);
  }

  const personRow = personRes.data as RawPersonRow | null;
  if (!personRow) return null;

  const person: PersonHeader = {
    id: personRow.id,
    name: personRow.name,
    lastContactedAt: personRow.last_contacted_at,
    createdAt: personRow.created_at,
  };

  const noteRows = notesRes.data ?? [];
  const momentRows = momentsRes.data ?? [];

  const notesById = new Map<string, RawNoteRow>();
  for (const note of noteRows) notesById.set(note.id, note);

  const momentsByNote = new Map<string, TimelineMoment[]>();
  const openFollowUps: NudgeItem[] = [];

  for (const row of momentRows) {
    const moment: TimelineMoment = {
      id: row.id,
      kind: row.kind,
      summary: row.summary,
      eventAt: row.event_at,
      nudgeAt: row.nudge_at,
      nudgeText: row.nudge_text,
      status: row.status,
      createdAt: row.created_at,
    };

    if (row.note_id && notesById.has(row.note_id)) {
      const list = momentsByNote.get(row.note_id) ?? [];
      list.push(moment);
      momentsByNote.set(row.note_id, list);
    }

    if (row.status === 'open' && row.nudge_at) {
      const note = row.note_id ? notesById.get(row.note_id) : undefined;
      openFollowUps.push({
        id: row.id,
        kind: row.kind,
        summary: row.summary,
        eventAt: row.event_at,
        nudgeAt: row.nudge_at,
        nudgeText:
          row.nudge_text?.trim() ||
          fallbackNudge(row.kind, firstNameOf(personRow.name)),
        createdAt: row.created_at,
        person: { id: personRow.id, name: personRow.name },
        note: note
          ? { id: note.id, rawText: note.raw_text, createdAt: note.created_at }
          : null,
      });
    }
  }

  openFollowUps.sort((a, b) => Date.parse(a.nudgeAt) - Date.parse(b.nudgeAt));

  const timeline: TimelineEntry[] = noteRows.map((note) => ({
    id: note.id,
    rawText: note.raw_text,
    createdAt: note.created_at,
    moments: momentsByNote.get(note.id) ?? [],
  }));

  return {
    person,
    openFollowUps,
    timeline,
    allPeople: peopleRes.data ?? [],
  };
}
