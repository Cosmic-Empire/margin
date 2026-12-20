import type { Metadata } from 'next';

import { PeopleView } from '@/components/PeopleView';
import { PageHeader } from '@/components/ui';
import { getPeople } from '@/lib/queries';
import { getProfile } from '@/lib/session';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'People' };

export default async function PeoplePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await getProfile(supabase, user);
  const people = await getPeople(supabase);

  return (
    <div>
      <PageHeader title="People" subtitle="Follow-ups and who you owe a reply" />
      <PeopleView
        people={people}
        timezone={profile.timezone}
        nowIso={new Date().toISOString()}
      />
    </div>
  );
}
