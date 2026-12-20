import type { Metadata } from 'next';
import { cookies } from 'next/headers';

import { PeopleDirectory } from '@/components/PeopleDirectory';
import { safeTimeZone } from '@/lib/dates';
import { getPeopleDirectory } from '@/lib/queries';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'People',
};

export default async function PeoplePage() {
  const supabase = await createClient();
  const cookieStore = await cookies();
  const timezone = safeTimeZone(cookieStore.get('orbit_tz')?.value);
  const now = new Date();
  const people = await getPeopleDirectory(supabase);

  return (
    <PeopleDirectory
      people={people}
      nowIso={now.toISOString()}
      timezone={timezone}
    />
  );
}
