import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { AppShell } from '@/components/AppShell';
import { hasSupabaseEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export default async function AppLayout({ children }: { children: ReactNode }) {
  if (!hasSupabaseEnv()) redirect('/login');

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) redirect('/login');

  const { count } = await supabase
    .from('items')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'proposed');

  return (
    <AppShell email={user.email ?? null} reviewCount={count ?? 0}>
      {children}
    </AppShell>
  );
}
