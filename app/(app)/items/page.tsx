import type { Metadata } from 'next';
import Link from 'next/link';

import { KindTag, PageHeader, btnPrimary, btnSecondary, inputClass, labelClass } from '@/components/ui';
import { ITEM_KINDS, ITEM_STATUSES, KIND_LABELS, STATUS_LABELS } from '@/lib/constants';
import { formatDateTime } from '@/lib/dates';
import { formatAmount, urgencyOf } from '@/lib/format';
import { listItems, type ItemFilters } from '@/lib/queries';
import { getProfile } from '@/lib/session';
import { createClient } from '@/lib/supabase/server';
import type { ItemKind, ItemStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Items' };

interface ItemsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export default async function ItemsPage({ searchParams }: ItemsPageProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await getProfile(supabase, user);
  const timezone = profile.timezone;
  const now = new Date();

  const q = first(params.q).trim();
  const kind = first(params.kind);
  const status = first(params.status);
  const source = first(params.source);
  const from = first(params.from);
  const to = first(params.to);

  const filters: ItemFilters = {
    search: q || undefined,
    kinds: ITEM_KINDS.includes(kind as ItemKind) ? [kind as ItemKind] : undefined,
    status: ITEM_STATUSES.includes(status as ItemStatus) ? [status as ItemStatus] : undefined,
    source: source === 'has' || source === 'none' ? source : undefined,
  };
  if (from) {
    const start = new Date(`${from}T00:00:00`);
    if (!Number.isNaN(start.getTime())) filters.from = start.toISOString();
  }
  if (to) {
    const end = new Date(`${to}T23:59:59`);
    if (!Number.isNaN(end.getTime())) filters.to = end.toISOString();
  }

  const items = await listItems(supabase, filters);

  return (
    <div>
      <PageHeader
        title="Items"
        subtitle={`${items.length} ${items.length === 1 ? 'item' : 'items'}`}
        action={
          <Link href="/inbox" className={btnSecondary}>
            Review inbox
          </Link>
        }
      />

      <form className="mb-6 grid gap-3 rounded-card border border-line p-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-1">
          <label htmlFor="filter-q" className={labelClass}>
            Search
          </label>
          <input
            id="filter-q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Title, notes, place"
            className={`${inputClass} mt-1`}
          />
        </div>
        <div>
          <label htmlFor="filter-kind" className={labelClass}>
            Kind
          </label>
          <select id="filter-kind" name="kind" defaultValue={kind} className={`${inputClass} mt-1`}>
            <option value="">All kinds</option>
            {ITEM_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-status" className={labelClass}>
            Status
          </label>
          <select id="filter-status" name="status" defaultValue={status} className={`${inputClass} mt-1`}>
            <option value="">All statuses</option>
            {ITEM_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-source" className={labelClass}>
            Source link
          </label>
          <select id="filter-source" name="source" defaultValue={source} className={`${inputClass} mt-1`}>
            <option value="">Any</option>
            <option value="has">Has a source link</option>
            <option value="none">No source link</option>
          </select>
        </div>
        <div>
          <label htmlFor="filter-from" className={labelClass}>
            Due from
          </label>
          <input
            id="filter-from"
            name="from"
            type="date"
            defaultValue={from}
            className={`${inputClass} mt-1 font-mono`}
          />
        </div>
        <div>
          <label htmlFor="filter-to" className={labelClass}>
            Due to
          </label>
          <input
            id="filter-to"
            name="to"
            type="date"
            defaultValue={to}
            className={`${inputClass} mt-1 font-mono`}
          />
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className={btnPrimary}>
            Apply
          </button>
          <Link href="/items" className="px-2 py-2 text-sm text-muted hover:text-ink">
            Reset
          </Link>
        </div>
      </form>

      {items.length === 0 ? (
        <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center">
          <p className="text-sm font-medium">No items match.</p>
          <p className="mt-1 text-sm text-muted">Try a different search or reset the filters.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line">
          {items.map((item) => {
            const urgency = urgencyOf(item, now, timezone);
            return (
              <li key={item.id} className="flex flex-wrap items-start gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <KindTag kind={item.kind} />
                    <span className="font-mono text-2xs uppercase tracking-wider text-muted">
                      {STATUS_LABELS[item.status]}
                    </span>
                    {urgency === 'overdue' && (
                      <span className="rounded bg-inverse px-1.5 py-0.5 font-mono text-2xs font-semibold uppercase tracking-wider text-inverse-ink">
                        Overdue
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/items/${item.id}`}
                    className={`mt-1.5 block text-sm underline-offset-4 hover:underline ${
                      item.status === 'done' ? 'text-muted line-through' : 'font-medium'
                    } ${urgency === 'today' ? 'font-semibold' : ''}`}
                  >
                    {item.title}
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted">
                    {item.dueAt ? (
                      <span>{formatDateTime(item.dueAt, timezone, now)}</span>
                    ) : (
                      <span>No date</span>
                    )}
                    {item.amountCents !== null && <span>{formatAmount(item.amountCents)}</span>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
