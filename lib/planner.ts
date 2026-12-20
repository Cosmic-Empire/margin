import { DEFAULT_EFFORT_BY_KIND } from './constants';
import { atLocalTime, startOfDayInTimeZone } from './dates';
import type { ItemKind } from './types';

export interface PlannerItem {
  id: string;
  kind: ItemKind;
  title: string;
  dueAt: string | null;
  effortMinutes: number | null;
}

export interface BusyBlock {
  startsAt: string;
  minutes: number;
}

export interface SuggestedBlock {
  itemId: string;
  startsAt: string;
  minutes: number;
}

export interface PlannedItem {
  itemId: string;
  effortMinutes: number;
  startBy: string | null;
  blocks: SuggestedBlock[];
}

export function effortForItem(item: PlannerItem): number {
  if (item.effortMinutes && item.effortMinutes > 0) return item.effortMinutes;
  return DEFAULT_EFFORT_BY_KIND[item.kind];
}

function overlaps(
  startMs: number,
  endMs: number,
  busy: { startMs: number; endMs: number }[],
): boolean {
  return busy.some((block) => startMs < block.endMs && endMs > block.startMs);
}

/**
 * Works backward from a due date and places sessions on earlier days, spread
 * around busy blocks and the daily capacity. Sessions are 45 minutes or less.
 */
export function planWork(
  item: PlannerItem,
  options: {
    timezone: string;
    now: Date;
    dailyCapacityMinutes: number;
    busy: BusyBlock[];
  },
): PlannedItem {
  const effort = effortForItem(item);
  if (!item.dueAt) {
    return { itemId: item.id, effortMinutes: effort, startBy: null, blocks: [] };
  }

  const due = new Date(item.dueAt);
  if (Number.isNaN(due.getTime())) {
    return { itemId: item.id, effortMinutes: effort, startBy: null, blocks: [] };
  }

  const busy = options.busy
    .map((block) => {
      const startMs = new Date(block.startsAt).getTime();
      return { startMs, endMs: startMs + block.minutes * 60_000 };
    })
    .filter((block) => Number.isFinite(block.startMs));

  const capacity = Math.max(15, Math.min(720, options.dailyCapacityMinutes));
  const sessionLength = Math.min(45, effort);
  const blocks: SuggestedBlock[] = [];
  let remaining = effort;
  let cursorDay = startOfDayInTimeZone(due, options.timezone);
  // Start one day before the due date so work lands ahead of the deadline.
  cursorDay = new Date(cursorDay.getTime() - 86_400_000);
  let guard = 0;

  while (remaining > 0 && guard < 60) {
    guard += 1;
    const dayStart = cursorDay.getTime();
    if (dayStart + 86_400_000 <= options.now.getTime()) break;

    // Evening study window: 5:00 PM to 10:00 PM local time.
    let slot = atLocalTime(cursorDay, options.timezone, 17, 0).getTime();
    const windowEnd = atLocalTime(cursorDay, options.timezone, 22, 0).getTime();
    let usedToday = 0;

    while (remaining > 0 && usedToday < capacity && slot + sessionLength * 60_000 <= windowEnd) {
      const minutes = Math.min(sessionLength, remaining);
      const endMs = slot + minutes * 60_000;
      if (slot < options.now.getTime() || overlaps(slot, endMs, busy)) {
        slot += 30 * 60_000;
        continue;
      }
      blocks.push({
        itemId: item.id,
        startsAt: new Date(slot).toISOString(),
        minutes,
      });
      busy.push({ startMs: slot, endMs });
      remaining -= minutes;
      usedToday += minutes;
      slot = endMs + 15 * 60_000;
    }

    cursorDay = new Date(cursorDay.getTime() - 86_400_000);
  }

  blocks.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  return {
    itemId: item.id,
    effortMinutes: effort,
    startBy: blocks[0]?.startsAt ?? null,
    blocks,
  };
}
