import type { Metadata } from 'next';

import { SourcesView } from '@/components/SourcesView';
import { PageHeader } from '@/components/ui';
import { getSourcesData } from '@/lib/queries';
import { getProfile } from '@/lib/session';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Sources' };

export default async function SourcesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await getProfile(supabase, user);
  const data = await getSourcesData(supabase, user.id);

  return (
    <div>
      <PageHeader title="Sources" subtitle="Where obligations come from" />
      <SourcesView
        sources={data.sources}
        tokens={data.tokens}
        forwardingAddress={data.forwardingAddress}
        timezone={profile.timezone}
      />
    </div>
  );
}
