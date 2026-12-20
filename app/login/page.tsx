import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { LoginForm } from '@/components/LoginForm';
import { hasSupabaseEnv } from '@/lib/env';
import { safeNextPath } from '@/lib/redirect';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Sign in' };

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function first(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const configured = hasSupabaseEnv();

  if (configured) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) redirect('/today');
  }

  const nextPath = safeNextPath(first(params.next));
  const initialError = params.error
    ? 'That sign-in link did not work. It may have expired. Please try again.'
    : null;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-12 text-ink">
      <LoginForm configured={configured} nextPath={nextPath} initialError={initialError} />
    </main>
  );
}
