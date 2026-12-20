import { NextResponse } from 'next/server';

import { jsonError, requireUser } from '@/lib/api';
import { planWork } from '@/lib/planner';
import { getPlanData } from '@/lib/queries';
import { getProfile } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Recomputes plan blocks for open items, keeping manual blocks in place. */
export async function POST() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const profile = await getProfile(supabase, user);
  const now = new Date();

  const { items, blocks } = await getPlanData(supabase);

  // Keep manual blocks; replace generated planned blocks on each recompute.
  const manualBlocks = blocks.filter((b) => b.manual);
  const { error: deleteError } = await supabase
    .from('plan_blocks')
    .delete()
    .eq('user_id', user.id)
    .eq('manual', false)
    .eq('status', 'planned');
  if (deleteError) return jsonError('Could not clear old blocks.', 500);

  const busy = manualBlocks.map((b) => ({ startsAt: b.startsAt, minutes: b.minutes }));
  for (const item of items) {
    if (item.kind === 'event' && item.dueAt) {
      const minutes = item.endsAt
        ? Math.max(15, Math.round((Date.parse(item.endsAt) - Date.parse(item.dueAt)) / 60_000))
        : 60;
      busy.push({ startsAt: item.dueAt, minutes: Math.min(minutes, 600) });
    }
  }

  const rows: {
    user_id: string;
    item_id: string;
    starts_at: string;
    minutes: number;
    status: string;
    manual: boolean;
  }[] = [];

  for (const item of items) {
    if (!item.dueAt) continue;
    if (item.status === 'done' || item.status === 'dismissed') continue;
    const planned = planWork(item, {
      timezone: profile.timezone,
      now,
      dailyCapacityMinutes: profile.dailyCapacityMinutes,
      busy,
    });
    for (const block of planned.blocks) {
      rows.push({
        user_id: user.id,
        item_id: item.id,
        starts_at: block.startsAt,
        minutes: block.minutes,
        status: 'planned',
        manual: false,
      });
      busy.push({ startsAt: block.startsAt, minutes: block.minutes });
    }
  }

  if (rows.length > 0) {
    const { error: insertError } = await supabase.from('plan_blocks').insert(rows);
    if (insertError) return jsonError('Could not save the plan.', 500);
  }

  return NextResponse.json({ ok: true, created: rows.length });
}

/** Clears generated planned blocks. Manual blocks stay. */
export async function DELETE() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { error } = await auth.supabase
    .from('plan_blocks')
    .delete()
    .eq('user_id', auth.user.id)
    .eq('manual', false);
  if (error) return jsonError('Could not clear the plan.', 500);
  return NextResponse.json({ ok: true });
}
