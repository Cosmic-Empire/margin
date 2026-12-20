import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { LoginForm } from '@/components/LoginForm';
import { hasSupabaseEnv } from '@/lib/env';
import { safeNextPath } from '@/lib/redirect';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sign in',
};

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string | null {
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

  const nextPath = safeNextPath(firstParam(params.next));
  const initialError = params.error
    ? 'That sign-in link did not work. It may have expired. Please try again.'
    : null;

  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-background px-5 py-12 text-ink">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute left-1/2 top-1/2 h-[24rem] w-[24rem] -translate-x-1/2 -translate-y-[62%] rounded-full bg-accent/10 blur-3xl" />
        <div className="absolute left-1/2 top-1/2 h-[32rem] w-[32rem] -translate-x-1/2 -translate-y-[58%] rounded-full border border-line/70" />
        <div className="absolute left-1/2 top-1/2 h-[48rem] w-[48rem] -translate-x-1/2 -translate-y-[56%] rounded-full border border-line/40" />
      </div>

      <div className="relative z-10 flex w-full justify-center">
        <LoginForm
          configured={configured}
          nextPath={nextPath}
          initialError={initialError}
        />
      </div>
    </main>
  );
}
