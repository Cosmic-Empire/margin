import { MAX_TEXT_LENGTH, MAX_TITLE_LENGTH } from '../constants';
import { clampText, isValidTimeZone, parseTimestamp } from '../dates';
import { cleanPersonName } from '../names';
import type { ExtractedItem } from '../types';
import { getLlmProvider, LlmError } from './provider';
import {
  buildExtractionSystemPrompt,
  buildExtractionUserMessage,
} from './prompt';
import { extractionResponseSchema, RESPONSE_JSON_SCHEMA } from './schema';

export interface ExtractItemsInput {
  text: string;
  title: string | null;
  url: string | null;
  now: Date;
  timezone: string;
  examples?: string[];
}

export interface ExtractItemsResult {
  items: ExtractedItem[];
  model: string;
  latencyMs: number;
}

/** Strips common page chrome and caps length before the model sees the text. */
export function preprocessPageText(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n');
  text = text.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  text = text.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  text = text.replace(/<[^>]+>/g, ' ');
  const lines = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => {
      if (!line) return false;
      // Drop obvious navigation rows and cookie banners.
      if (/^(accept all cookies|skip to (main )?content|sign in|log in)$/i.test(line)) {
        return false;
      }
      return true;
    });
  return clampText(lines.join('\n'), MAX_TEXT_LENGTH);
}

function extractJsonObject(raw: string): unknown {
  let text = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text);
  if (fenced) text = fenced[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new LlmError('The reader returned an unexpected answer. Please try again.', 502, 'invalid_output');
  }
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    // Fail closed: invalid JSON means no guesses.
    throw new LlmError('The reader returned an unexpected answer. Please try again.', 502, 'invalid_output');
  }
}

export async function extractItems(input: ExtractItemsInput): Promise<ExtractItemsResult> {
  if (!isValidTimeZone(input.timezone)) {
    throw new LlmError('Unknown timezone.', 400, 'bad_timezone');
  }

  const text = preprocessPageText(input.text);
  if (!text) return { items: [], model: 'none', latencyMs: 0 };

  const provider = getLlmProvider();
  const started = Date.now();
  const raw = await provider.generateJson({
    system: buildExtractionSystemPrompt({
      now: input.now,
      timezone: input.timezone,
      title: input.title,
      url: input.url,
      text,
      examples: input.examples,
    }),
    user: buildExtractionUserMessage(text),
    schema: RESPONSE_JSON_SCHEMA,
    maxOutputTokens: 2048,
  });
  const latencyMs = Date.now() - started;

  const parsed = extractionResponseSchema.safeParse(extractJsonObject(raw));
  if (!parsed.success) {
    throw new LlmError('The reader returned an unexpected answer. Please try again.', 502, 'invalid_output');
  }

  const items: ExtractedItem[] = [];
  for (const rawItem of parsed.data.items) {
    const title = clampText(rawItem.title, MAX_TITLE_LENGTH);
    if (!title) continue;
    const dueAt = rawItem.due_at
      ? parseTimestamp(rawItem.due_at, input.timezone)
      : null;
    const endsAt = rawItem.ends_at
      ? parseTimestamp(rawItem.ends_at, input.timezone)
      : null;
    items.push({
      kind: rawItem.kind,
      title,
      dueAt,
      endsAt,
      location: rawItem.location ? clampText(rawItem.location, 200) : null,
      amountCents:
        typeof rawItem.amount_cents === 'number' ? Math.round(rawItem.amount_cents) : null,
      personName: cleanPersonName(rawItem.person_name),
      notes: rawItem.notes ? clampText(rawItem.notes, 600) : null,
      confidence: Math.max(0, Math.min(1, rawItem.confidence)),
      effortMinutes:
        typeof rawItem.effort_minutes === 'number' ? rawItem.effort_minutes : null,
    });
  }

  return { items, model: provider.name, latencyMs };
}
