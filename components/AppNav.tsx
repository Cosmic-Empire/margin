'use client';

import {
  CalendarDays,
  Inbox,
  List,
  Map as MapIcon,
  Plus,
  Settings,
  Sun,
  Users,
  Link2,
  LogOut,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { createClient } from '@/lib/supabase/client';
import { Logo } from './Logo';

const NAV = [
  { href: '/today', label: 'Today', icon: Sun },
  { href: '/inbox', label: 'Inbox', icon: Inbox },
  { href: '/items', label: 'Items', icon: List },
  { href: '/week', label: 'Week', icon: CalendarDays },
  { href: '/plan', label: 'Plan', icon: MapIcon },
  { href: '/people', label: 'People', icon: Users },
  { href: '/sources', label: 'Sources', icon: Link2 },
  { href: '/settings', label: 'Settings', icon: Settings },
];

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({
  email,
  reviewCount,
}: {
  email: string | null;
  reviewCount: number;
}) {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const router = useRouter();

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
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
      await createClient().auth.signOut();
      router.replace('/');
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-line bg-background md:flex">
      <div className="px-4 py-4">
        <Link href="/today" className="inline-flex rounded">
          <Logo />
        </Link>
      </div>
      <nav aria-label="Main" className="flex-1 space-y-0.5 px-2 py-2">
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center justify-between rounded px-3 py-2 text-sm transition-colors duration-150 ${
                active
                  ? 'bg-inverse font-medium text-inverse-ink'
                  : 'text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Icon className="h-4 w-4" strokeWidth={1.5} />
                {item.label}
              </span>
              {item.href === '/inbox' && reviewCount > 0 && (
                <span
                  className={`rounded px-1.5 font-mono text-2xs ${
                    active ? 'bg-inverse-ink text-inverse' : 'bg-inverse text-inverse-ink'
                  }`}
                >
                  {reviewCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-line px-4 py-3">
        {email && <p className="truncate text-xs text-muted">{email}</p>}
        <button
          type="button"
          onClick={signOut}
          disabled={signingOut}
          className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted transition-colors hover:text-ink disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </aside>
  );
}

export function MobileHeader({ reviewCount }: { reviewCount: number }) {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-line bg-background px-4 md:hidden">
      <Link href="/today" className="inline-flex rounded">
        <Logo markClassName="h-5 w-5" wordClassName="text-base" />
      </Link>
      <div className="flex items-center gap-2">
        <Link
          href="/inbox"
          aria-label="Inbox"
          className="relative inline-flex h-8 w-8 items-center justify-center rounded border border-line"
        >
          <Inbox className="h-4 w-4" strokeWidth={1.5} />
          {reviewCount > 0 && (
            <span className="absolute -right-1 -top-1 rounded bg-inverse px-1 font-mono text-[10px] leading-4 text-inverse-ink">
              {reviewCount}
            </span>
          )}
        </Link>
        <Link
          href={isActive(pathname, '/people') ? '/people' : '/people'}
          aria-label="People"
          className="inline-flex h-8 w-8 items-center justify-center rounded border border-line"
        >
          <Users className="h-4 w-4" strokeWidth={1.5} />
        </Link>
        <Link
          href="/sources"
          aria-label="Sources"
          className="inline-flex h-8 w-8 items-center justify-center rounded border border-line"
        >
          <Link2 className="h-4 w-4" strokeWidth={1.5} />
        </Link>
        <Link
          href="/settings"
          aria-label="Settings"
          className="inline-flex h-8 w-8 items-center justify-center rounded border border-line"
        >
          <Settings className="h-4 w-4" strokeWidth={1.5} />
        </Link>
      </div>
    </header>
  );
}

export function BottomNav({ onQuickAdd }: { onQuickAdd?: () => void }) {
  const pathname = usePathname();
  const tabs = NAV.slice(0, 5);

  return (
    <nav
      aria-label="Main"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-background md:hidden"
    >
      {tabs.slice(0, 2).map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] ${
              active ? 'font-semibold text-ink' : 'text-muted'
            }`}
          >
            <Icon className="h-5 w-5" strokeWidth={1.5} />
            {item.label}
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onQuickAdd}
        aria-label="Quick add"
        className="flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] text-muted"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded border border-inverse bg-inverse text-inverse-ink">
          <Plus className="h-4 w-4" strokeWidth={1.5} />
        </span>
      </button>
      {tabs.slice(2).map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] ${
              active ? 'font-semibold text-ink' : 'text-muted'
            }`}
          >
            <Icon className="h-5 w-5" strokeWidth={1.5} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
