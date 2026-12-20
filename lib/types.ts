export type MomentKind = 'event' | 'status' | 'fact' | 'promise';

export type MomentStatus = 'open' | 'done' | 'dismissed';

export type NudgeAction = 'done' | 'snooze' | 'dismiss';

export interface PersonLite {
  id: string;
  name: string;
}

export interface ExtractedMoment {
  kind: MomentKind;
  summary: string;
  eventAt: string | null;
  nudgeAt: string | null;
  nudgeText: string | null;
}

export interface ExtractedPerson {
  name: string;
  moments: ExtractedMoment[];
}

export interface NudgeItem {
  id: string;
  kind: MomentKind;
  summary: string;
  eventAt: string | null;
  nudgeAt: string;
  nudgeText: string;
  createdAt: string;
  person: PersonLite;
  note: {
    id: string;
    rawText: string;
    createdAt: string;
  } | null;
}

export interface PersonListItem {
  id: string;
  name: string;
  lastContactedAt: string | null;
  createdAt: string;
  lastNoteText: string | null;
  lastNoteAt: string | null;
  lastActivityAt: string;
}

export interface TimelineMoment {
  id: string;
  kind: MomentKind;
  summary: string;
  eventAt: string | null;
  nudgeAt: string | null;
  nudgeText: string | null;
  status: MomentStatus;
  createdAt: string;
}

export interface TimelineEntry {
  id: string;
  rawText: string;
  createdAt: string;
  moments: TimelineMoment[];
}

export interface PersonHeader {
  id: string;
  name: string;
  lastContactedAt: string | null;
  createdAt: string;
}

export interface PersonDetailData {
  person: PersonHeader;
  openFollowUps: NudgeItem[];
  timeline: TimelineEntry[];
  allPeople: PersonLite[];
}

export interface SavedCapture {
  person: PersonLite;
  noteId: string;
  newPerson: boolean;
  moments: TimelineMoment[];
}

export interface CaptureResponse {
  captures: SavedCapture[];
  undo: {
    noteIds: string[];
    newPersonIds: string[];
  };
}
