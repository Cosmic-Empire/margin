import type { Metadata } from 'next';
import Link from 'next/link';

import { BlockStatusButtons } from '@/components/PlanActions';
import { KindIcon, PageHeader, btnSecondary } from '@/components/ui';
import { formatTime } from '@/lib/dates';
import { getWeekData } from '@/lib/queries';
import { getProfile } from '@/lib/session';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Week' };

export default async function WeekPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.w) ? params.w[0] : params.w;
  const weekOffset = Math.max(-52, Math.min(52, Number.parseInt(raw ?? '0', 10) || 0));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await getProfile(supabase, user);
  const timezone = profile.timezone;
  const now = new Date();
  const week = await getWeekData(supabase, now, timezone, weekOffset);

  const label = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    month: 'short',
    day: 'numeric',
  });
  const rangeStart = week.days[0].date;
  const rangeEnd = week.days[6].date;

  return (
    <div>
      <PageHeader
        title="Week"
        subtitle={`${label.format(rangeStart)} – ${label.format(rangeEnd)}`}
        action={
          <div className="flex items-center gap-1">
            <Link href={`/week?w=${weekOffset - 1}`} className={btnSecondary} aria-label="Previous week">
              ←
            </Link>
            <Link href="/week" className={btnSecondary}>
              This week
            </Link>
            <Link href={`/week?w=${weekOffset + 1}`} className={btnSecondary} aria-label="Next week">
              →
            </Link>
          </div>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {week.days.map((day) => {
          const dayItems = week.itemsByDay.get(day.key) ?? [];
          const dayBlocks = week.blocksByDay.get(day.key) ?? [];
          const isToday =
            new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now) === day.key;
          return (
            <section
              key={day.key}
              className={`rounded-card border p-3 ${
                isToday ? 'border-2 border-ink' : 'border-line'
              }`}
            >
              <h2 className="mb-2 flex items-baseline justify-between">
                <span className="text-sm font-semibold">
                  {new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short' }).format(day.date)}
                </span>
                <span
                  className={`font-mono text-xs ${isToday ? 'font-semibold' : 'text-muted'}`}
                >
                  {new Intl.DateTimeFormat('en-US', {
                    timeZone: timezone,
                    month: 'short',
                    day: 'numeric',
                  }).format(day.date)}
                </span>
              </h2>

              {dayItems.length === 0 && dayBlocks.length === 0 && (
                <p className="text-xs text-muted">Nothing planned.</p>
              )}

              {dayItems.length > 0 && (
                <ul className="mb-3 space-y-2">
                  {dayItems.map((item) => (
                    <li key={item.id} className="flex items-start gap-1.5">
                      <KindIcon kind={item.kind} className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                      <div className="min-w-0">
                        <Link
                          href={`/items/${item.id}`}
                          className="block text-sm leading-snug underline-offset-2 hover:underline"
                        >
                          {item.title}
                        </Link>
                        {item.dueAt && (
                          <span className="font-mono text-2xs text-muted">
                            {formatTime(item.dueAt, timezone)}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {dayBlocks.length > 0 && (
                <div className="space-y-2 border-t border-line pt-2">
                  {dayBlocks.map((block) => {
                    const item = week.itemsById.get(block.itemId);
                    return (
                      <div key={block.id} className="rounded border border-line bg-surface p-2">
                        <p className="font-mono text-2xs text-muted">
                          {formatTime(block.startsAt, timezone)} · {block.minutes} min
                        </p>
                        <p className="text-xs font-medium leading-snug">
                          {item ? item.title : 'Work block'}
                        </p>
                        <div className="mt-1">
                          <BlockStatusButtons blockId={block.id} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
