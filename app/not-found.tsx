import Link from 'next/link';

import { LogoMark } from '@/components/Logo';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-5 text-center text-ink">
      <LogoMark className="h-16 w-16 text-accent" />
      <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight">
        This page has drifted off.
      </h1>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted">
        The person or page you’re looking for isn’t here.
      </p>
      <Link
        href="/today"
        className="mt-6 inline-flex items-center rounded-full bg-accent px-5 py-3 text-sm font-semibold text-on-accent shadow-soft transition hover:brightness-95 active:scale-[0.98]"
      >
        Back to Today
      </Link>
    </main>
  );
}
