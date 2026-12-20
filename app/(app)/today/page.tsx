import type { Metadata } from 'next';
import Link from 'next/link';

import { ItemCard } from '@/components/ItemCard';
import { EmptyState, PageHeader, SectionTitle } from '@/components/ui';
import { formatTodayDate } from '@/lib/dates';
import { getTodayData } from '@/lib/queries';
import { getProfile } from '@/lib/session';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Today' };

export default async function TodayPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await getProfile(supabase, user);
  const now = new Date();
  const data = await getTodayData(supabase, now, profile.timezone);
  const nowIso = now.toISOString();
  const timezone = profile.timezone;

  const nothing =
    data.overdue.length === 0 && data.dueToday.length === 0 && data.nextSevenDays.length === 0;

  return (
    <div>
      <PageHeader
        title="Today"
        subtitle={formatTodayDate(now, timezone)}
        action={
          data.reviewCount > 0 ? (
            <Link
              href="/inbox"
              className="inline-flex items-center gap-2 rounded border border-inverse bg-inverse px-3 py-1.5 text-sm font-medium text-inverse-ink"
            >
              Review {data.reviewCount}
            </Link>
          ) : undefined
        }
      />

      {nothing && data.reviewCount === 0 && (
        <EmptyState title="Nothing due today or this week.">
          Press Ctrl/Cmd+K to capture a page, or add a Canvas feed in Sources.
        </EmptyState>
      )}

      {data.overdue.length > 0 && (
        <section className="mb-8">
          <SectionTitle title="Overdue" count={data.overdue.length} />
          <div className="space-y-3">
            {data.overdue.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                timezone={timezone}
                nowIso={nowIso}
                urgency="overdue"
              />
            ))}
          </div>
        </section>
      )}

      {data.dueToday.length > 0 && (
        <section className="mb-8">
          <SectionTitle title="Due today" count={data.dueToday.length} />
          <div className="space-y-3">
            {data.dueToday.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                timezone={timezone}
                nowIso={nowIso}
                urgency="today"
              />
            ))}
          </div>
        </section>
      )}

      {data.nextSevenDays.length > 0 && (
        <section className="mb-8">
          <SectionTitle title="Next 7 days" count={data.nextSevenDays.length} />
          <div className="space-y-3">
            {data.nextSevenDays.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                timezone={timezone}
                nowIso={nowIso}
                urgency="upcoming"
              />
            ))}
          </div>
        </section>
      )}

      {data.reviewCount > 0 && (
        <section className="mb-8">
          <SectionTitle title="Review queue" />
          <Link
            href="/inbox"
            className="flex items-center justify-between rounded-card border border-dashed border-muted bg-surface px-4 py-3 transition-colors hover:border-ink"
          >
            <span className="text-sm">
              {data.reviewCount} {data.reviewCount === 1 ? 'item is' : 'items are'} waiting for
              your confirm.
            </span>
            <span className="font-mono text-xs uppercase tracking-wider">Open inbox →</span>
          </Link>
        </section>
      )}

      {data.doneToday.length > 0 && (
        <section className="mb-8">
          <SectionTitle title="Done today" count={data.doneToday.length} />
          <div className="space-y-3">
            {data.doneToday.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                timezone={timezone}
                nowIso={nowIso}
                urgency="done"
                showActions={false}
              />
            ))}
          </div>
        </section>
      )}

      <p className="mt-6 font-mono text-2xs uppercase tracking-wider text-muted">
        Quick add: Ctrl/Cmd + K
      </p>
    </div>
  );
}
