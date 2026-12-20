import Link from 'next/link';

import { LandingCta } from '@/components/LandingCta';
import { Logo } from '@/components/Logo';
import { hasSupabaseEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

async function isSignedIn(): Promise<boolean> {
  if (!hasSupabaseEnv()) return false;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return Boolean(user);
  } catch {
    return false;
  }
}

export default async function LandingPage() {
  const signedIn = await isSignedIn();

  return (
    <main className="min-h-dvh bg-background text-ink">
      <header className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-5">
        <Logo />
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/privacy" className="text-muted hover:text-ink">
            Privacy
          </Link>
          <Link href={signedIn ? '/today' : '/login'} className="font-medium underline-offset-4 hover:underline">
            {signedIn ? 'Today' : 'Sign in'}
          </Link>
        </nav>
      </header>

      <section className="mx-auto grid w-full max-w-5xl items-center gap-10 px-5 py-12 md:grid-cols-2 md:py-20">
        <div>
          <h1 className="text-balance text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            Turn whatever you read into what you actually do.
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-muted">
            One click on any page pulls out deadlines, appointments, returns, renewals, bills, and
            promises. You confirm in one tap. Margin tracks them and nudges you before they bite.
          </p>
          <div className="mt-6">
            <LandingCta signedIn={signedIn} />
          </div>
          <p className="mt-4 font-mono text-2xs uppercase tracking-wider text-muted">
            Never miss what you read.
          </p>
        </div>

        <div
          aria-label="Preview of the Margin Today screen"
          className="rounded-card border border-line bg-surface p-4"
        >
          <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
            <span className="font-mono text-2xs uppercase tracking-wider text-muted">Today</span>
            <span className="font-mono text-2xs text-muted">Thu, Dec 24</span>
          </div>
          <div className="space-y-3">
            <div className="rounded-card bg-inverse p-3 text-inverse-ink">
              <div className="flex items-center gap-2">
                <span className="rounded bg-inverse-ink px-1.5 py-0.5 font-mono text-2xs font-semibold uppercase tracking-wider text-inverse">
                  Overdue
                </span>
                <span className="font-mono text-2xs uppercase tracking-wider">Return</span>
              </div>
              <p className="mt-2 text-sm font-medium">Return lab coat to bookstore</p>
              <p className="mt-1 font-mono text-2xs text-inverse-ink/70">Yesterday · 5:00 PM</p>
            </div>
            <div className="rounded-card border-2 border-ink p-3">
              <div className="flex items-center gap-2">
                <span className="rounded border border-ink px-1.5 py-0.5 font-mono text-2xs font-semibold uppercase tracking-wider">
                  Today
                </span>
                <span className="font-mono text-2xs uppercase tracking-wider text-muted">Deadline</span>
              </div>
              <p className="mt-2 text-sm font-semibold">Bio quiz Thursday. Start tonight.</p>
              <p className="mt-1 font-mono text-2xs text-muted">Today · 9:00 AM</p>
            </div>
            <div className="rounded-card border border-line bg-background p-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-2xs uppercase tracking-wider text-muted">Payment</span>
              </div>
              <p className="mt-2 text-sm font-medium">Tuition installment</p>
              <p className="mt-1 font-mono text-2xs text-muted">Jan 5 · $450.00</p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto grid w-full max-w-5xl gap-6 px-5 py-10 sm:grid-cols-3">
          <div>
            <h2 className="text-sm font-semibold">Capture on click</h2>
            <p className="mt-1 text-sm text-muted">
              Margin reads a page only when you ask. No background reading, no tracking, no ads.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold">Confirm in one tap</h2>
            <p className="mt-1 text-sm text-muted">
              Every extracted item waits for your review with a confidence score. Nothing is filed
              silently.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold">Nudged at the right time</h2>
            <p className="mt-1 text-sm text-muted">
              Quiet hours are respected. Nudges arrive before the deadline, then stop.
            </p>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-5 py-8 text-xs text-muted">
        <span>Margin</span>
        <Link href="/privacy" className="underline-offset-2 hover:underline">
          Plain-language privacy
        </Link>
      </footer>
    </main>
  );
}
