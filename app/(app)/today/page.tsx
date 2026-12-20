import type { Metadata } from 'next';
import { cookies } from 'next/headers';

import { TodayView } from '@/components/TodayView';
import { safeTimeZone } from '@/lib/dates';
import { getDueNudges } from '@/lib/queries';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Today',
};

export default async function TodayPage() {
  const supabase = await createClient();
  const cookieStore = await cookies();
  const timezone = safeTimeZone(cookieStore.get('orbit_tz')?.value);
  const now = new Date();
  const dueNudges = await getDueNudges(supabase, now, timezone);

  return (
    <TodayView
      initialNudges={dueNudges}
      nowIso={now.toISOString()}
      timezone={timezone}
    />
  );
}
