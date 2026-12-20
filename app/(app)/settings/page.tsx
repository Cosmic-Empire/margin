import type { Metadata } from 'next';

import { SettingsView } from '@/components/SettingsView';
import { PageHeader } from '@/components/ui';
import { getProfile } from '@/lib/session';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await getProfile(supabase, user);

  return (
    <div>
      <PageHeader title="Settings" subtitle="Notifications, quiet hours, time zone, data" />
      <SettingsView profile={profile} />
    </div>
  );
}
