import { friendlyDayLabel } from './dates';
import { firstNameOf } from './names';
import type { SavedCapture } from './types';

/**
 * Builds the confirmation chip text, for example "Saved under Jake · nudge Sat".
 */
export function buildSavedLabel(
  captures: SavedCapture[],
  now: Date,
  timeZone: string,
): string {
  if (captures.length === 0) return 'Saved';

  const names: string[] = [];
  const seen = new Set<string>();
  for (const capture of captures) {
    const short = firstNameOf(capture.person.name) || capture.person.name;
    const key = short.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(short);
    }
  }

  let who: string;
  if (names.length === 1) {
    who = names[0];
  } else if (names.length === 2) {
    who = `${names[0]} and ${names[1]}`;
  } else {
    who = `${names[0]} and ${names.length - 1} others`;
  }

  const nudges = captures
    .flatMap((capture) => capture.moments)
    .map((moment) => moment.nudgeAt)
    .filter((value): value is string => Boolean(value))
    .sort((a, b) => Date.parse(a) - Date.parse(b));

  if (nudges.length === 0) {
    return `Saved under ${who}`;
  }

  const day = friendlyDayLabel(nudges[0], now, timeZone);
  const prefix = captures.length === 1 ? 'nudge' : 'next nudge';
  return `Saved under ${who} · ${prefix} ${day}`;
}
