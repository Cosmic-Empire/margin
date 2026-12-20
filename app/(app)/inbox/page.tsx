import type { Metadata } from 'next';

import { InboxList } from '@/components/InboxList';
import { PageHeader } from '@/components/ui';
import { getInboxItems } from '@/lib/queries';
import { getProfile } from '@/lib/session';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Inbox' };

export default async function InboxPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await getProfile(supabase, user);
  const items = await getInboxItems(supabase);

  return (
    <div>
      <PageHeader
        title="Inbox"
        subtitle={`${items.length} ${items.length === 1 ? 'item' : 'items'} to review`}
      />
      <InboxList items={items} timezone={profile.timezone} />
    </div>
  );
}
