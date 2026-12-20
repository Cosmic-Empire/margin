'use client';

import { useEffect } from 'react';

import { LogoMark } from '@/components/Logo';
import { btnPrimary } from '@/components/ui';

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
      <LogoMark className="h-10 w-10" />
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Something went wrong.</h1>
      <p className="mt-2 max-w-xs text-sm text-muted">
        Margin hit a snag. Your items are safe.
      </p>
      <button type="button" onClick={reset} className={`${btnPrimary} mt-6`}>
        Try again
      </button>
    </div>
  );
}
