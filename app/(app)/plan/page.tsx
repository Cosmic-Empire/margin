import type { Metadata } from 'next';
import Link from 'next/link';

import { BlockStatusButtons, PlanActions } from '@/components/PlanActions';
import { EmptyState, KindIcon, PageHeader, btnSecondary } from '@/components/ui';
import { formatDateTime } from '@/lib/dates';
import { formatAmount } from '@/lib/format';
import { effortForItem } from '@/lib/planner';
import { getPlanData } from '@/lib/queries';
import { getProfile } from '@/lib/session';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Plan' };

export default async function PlanPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await getProfile(supabase, user);
  const timezone = profile.timezone;
  const now = new Date();
  const nowIso = now.toISOString();
  const { items, blocks } = await getPlanData(supabase);

  const blocksByItem = new Map<string, typeof blocks>();
  for (const block of blocks) {
    const list = blocksByItem.get(block.itemId) ?? [];
    list.push(block);
    blocksByItem.set(block.itemId, list);
  }

  const planned = items.filter((item) => Boolean(item.dueAt));
  const undated = items.filter((item) => !item.dueAt);
  const totalEffort = planned.reduce((sum, item) => sum + effortForItem(item), 0);

  return (
    <div>
      <PageHeader
        title="Plan"
        subtitle={`${planned.length} dated · ${Math.round(totalEffort / 60 * 10) / 10} h of work · capacity ${profile.dailyCapacityMinutes} min/day`}
      />

      <div className="mb-6 space-y-3 rounded-card border border-line p-4">
        <PlanActions />
        <p className="text-sm text-muted">
          Suggest blocks works backward from due dates with 45-minute sessions, around your events and
          existing blocks. Blocks you touch by hand stay put.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <a href="/api/plan/ical?download=1" className={btnSecondary}>
            Download .ics
          </a>
          <Link href="/sources" className="text-xs text-muted underline underline-offset-2 hover:text-ink">
            Subscribe from a calendar app with an API token
          </Link>
        </div>
      </div>

      {planned.length === 0 ? (
        <EmptyState title="No dated items to plan.">
          Confirm an item with a due date, then come back and suggest blocks.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {planned.map((item) => {
            const itemBlocks = blocksByItem.get(item.id) ?? [];
            const startBy = itemBlocks
              .map((b) => b.startsAt)
              .sort((a, b) => Date.parse(a) - Date.parse(b))[0];
            return (
              <li key={item.id} className="rounded-card border border-line p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <KindIcon kind={item.kind} className="mt-0.5 h-4 w-4 text-muted" />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/items/${item.id}`}
                      className="text-sm font-medium underline-offset-2 hover:underline"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-0.5 flex flex-wrap gap-x-3 font-mono text-xs text-muted">
                      <span>Due {item.dueAt ? formatDateTime(item.dueAt, timezone, now) : '—'}</span>
                      <span>{effortForItem(item)} min</span>
                      {item.amountCents !== null && <span>{formatAmount(item.amountCents)}</span>}
                    </p>
                  </div>
                  <div className="font-mono text-xs">
                    {startBy ? (
                      <span className="rounded border border-ink px-2 py-1">
                        Start by {formatDateTime(startBy, timezone, now)}
                      </span>
                    ) : (
                      <span className="text-muted">No blocks yet</span>
                    )}
                  </div>
                </div>

                {itemBlocks.length > 0 && (
                  <ul className="mt-3 space-y-2 border-t border-line pt-3">
                    {itemBlocks.map((block) => (
                      <li key={block.id} className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-mono text-xs">
                          {formatDateTime(block.startsAt, timezone, now)}
                        </span>
                        <span className="font-mono text-xs text-muted">
                          {block.minutes} min · {block.status}
                          {block.manual ? ' · manual' : ''}
                        </span>
                        <span className="ml-auto">
                          <BlockStatusButtons blockId={block.id} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {undated.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
            No date yet ({undated.length})
          </h2>
          <ul className="divide-y divide-line rounded-card border border-line">
            {undated.map((item) => (
              <li key={item.id} className="flex items-center gap-2 p-3">
                <KindIcon kind={item.kind} className="h-4 w-4 text-muted" />
                <Link
                  href={`/items/${item.id}`}
                  className="min-w-0 flex-1 truncate text-sm underline-offset-2 hover:underline"
                >
                  {item.title}
                </Link>
                <Link
                  href={`/items/${item.id}`}
                  className="font-mono text-2xs uppercase tracking-wider text-muted hover:text-ink"
                >
                  Add a date
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-6 font-mono text-2xs text-muted">Now: {formatDateTime(nowIso, timezone, now)}</p>
    </div>
  );
}
