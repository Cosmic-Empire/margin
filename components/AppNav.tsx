'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { createClient } from '@/lib/supabase/client';
import { Logo } from './Logo';
import { PushToggle } from './PushToggle';
import { SignOutIcon, Spinner, SunIcon, UsersIcon } from './icons';

function useSignOut() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    if (pending) return;
    setPending(true);

    try {
      // Remove this browser's reminder subscription so the next account on
      // this device does not receive the previous user's nudges.
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = registration
          ? await registration.pushManager.getSubscription()
          : null;
        if (subscription) {
          await fetch('/api/push/subscribe', {
            method: 'DELETE',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ endpoint: subscription.endpoint }),
          }).catch(() => {});
          await subscription.unsubscribe().catch(() => {});
        }
      }
    } catch {
      // Sign out even if push cleanup fails.
    }

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        setPending(false);
        return;
      }
      router.replace('/login');
      router.refresh();
    } catch {
      setPending(false);
    }
  }

  return { pending, signOut };
}

function desktopLinkClass(active: boolean): string {
  return `inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition ${
    active
      ? 'border-accent bg-accent text-on-accent shadow-soft'
      : 'border-transparent text-muted hover:bg-surface hover:text-ink'
  }`;
}

export function AppHeader({ email }: { email: string | null }) {
  const pathname = usePathname();
  const isToday = pathname === '/today' || pathname === '/';
  const isPeople = pathname.startsWith('/people');
  const { pending, signOut } = useSignOut();

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6 md:h-16">
        <Link
          href="/today"
          aria-label="Orbit home"
          className="shrink-0 rounded-full"
        >
          <Logo markClassName="h-6 w-6 md:h-7 md:w-7" wordClassName="text-xl md:text-2xl" />
        </Link>

        <div className="hidden flex-1 justify-center md:flex">
          <nav aria-label="Main" className="flex items-center gap-1.5">
            <Link
              href="/today"
              aria-current={isToday ? 'page' : undefined}
              className={desktopLinkClass(isToday)}
            >
              <SunIcon className="h-4 w-4" />
              Today
            </Link>
            <Link
              href="/people"
              aria-current={isPeople ? 'page' : undefined}
              className={desktopLinkClass(isPeople)}
            >
              <UsersIcon className="h-4 w-4" />
              People
            </Link>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {email && (
            <span
              className="hidden max-w-[11rem] truncate text-xs text-muted lg:block"
              title={email}
            >
              {email}
            </span>
          )}
          <PushToggle />
          <button
            type="button"
            onClick={signOut}
            disabled={pending}
            aria-label="Sign out"
            className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-sm font-medium text-muted shadow-soft transition hover:border-muted/40 hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? (
              <Spinner className="h-4 w-4" />
            ) : (
              <SignOutIcon className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function bottomLinkClass(active: boolean): string {
  return `flex flex-col items-center justify-center gap-1 text-[11px] transition ${
    active ? 'font-semibold text-ink' : 'font-medium text-muted'
  }`;
}

function bottomIconClass(active: boolean): string {
  return `flex h-8 w-12 items-center justify-center rounded-full transition ${
    active ? 'bg-accent text-on-accent' : 'text-muted'
  }`;
}

export function BottomNav() {
  const pathname = usePathname();
  const isToday = pathname === '/today' || pathname === '/';
  const isPeople = pathname.startsWith('/people');

  return (
    <nav
      aria-label="Main"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-2 px-6">
        <Link
          href="/today"
          aria-current={isToday ? 'page' : undefined}
          className={bottomLinkClass(isToday)}
        >
          <span className={bottomIconClass(isToday)}>
            <SunIcon className="h-5 w-5" />
          </span>
          Today
        </Link>
        <Link
          href="/people"
          aria-current={isPeople ? 'page' : undefined}
          className={bottomLinkClass(isPeople)}
        >
          <span className={bottomIconClass(isPeople)}>
            <UsersIcon className="h-5 w-5" />
          </span>
          People
        </Link>
      </div>
    </nav>
  );
}
