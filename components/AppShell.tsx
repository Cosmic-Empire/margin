'use client';

import { useState, type ReactNode } from 'react';

import { BottomNav, MobileHeader, Sidebar } from './AppNav';
import { QuickAdd, useQuickAddShortcut } from './QuickAdd';

interface AppShellProps {
  email: string | null;
  reviewCount: number;
  children: ReactNode;
}

export function AppShell({ email, reviewCount, children }: AppShellProps) {
  const [quickOpen, setQuickOpen] = useState(false);
  useQuickAddShortcut(() => setQuickOpen(true));
  return (
    <div className="min-h-dvh bg-background text-ink">
      <Sidebar email={email} reviewCount={reviewCount} />
      <MobileHeader reviewCount={reviewCount} />
      <div className="md:pl-56">
        <main className="mx-auto w-full max-w-4xl px-4 pb-28 pt-6 sm:px-6 md:pb-16 md:pt-8">
          {children}
        </main>
      </div>
      <BottomNav onQuickAdd={() => setQuickOpen(true)} />
      <QuickAdd open={quickOpen} onClose={() => setQuickOpen(false)} />
    </div>
  );
}
