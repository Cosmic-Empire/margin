'use client';

import { useEffect } from 'react';

import { LogoMark } from '@/components/Logo';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-2 text-center">
      <LogoMark className="h-14 w-14 text-accent" />
      <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight">
        Something went sideways.
      </h1>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted">
        Orbit hit a snag. Your notes are safe.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 inline-flex items-center rounded-full bg-accent px-5 py-3 text-sm font-semibold text-on-accent shadow-soft transition hover:brightness-95 active:scale-[0.98]"
      >
        Try again
      </button>
    </div>
  );
}
