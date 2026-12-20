import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { AppHeader, BottomNav } from '@/components/AppNav';
import { TimezoneSync } from '@/components/TimezoneSync';
import { safeTimeZone } from '@/lib/dates';
import { hasSupabaseEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export default async function AppLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (!hasSupabaseEnv()) {
    redirect('/login');
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect('/login');
  }

  const cookieStore = await cookies();
  const timezone = safeTimeZone(cookieStore.get('orbit_tz')?.value);

  return (
    <div className="min-h-dvh bg-background text-ink">
      <TimezoneSync timezone={timezone} />
      <AppHeader email={user.email ?? null} />
      <main className="mx-auto w-full max-w-2xl px-4 pb-32 pt-6 sm:px-6 md:pb-24 md:pt-10">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
