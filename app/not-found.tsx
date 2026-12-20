import Link from 'next/link';

import { LogoMark } from '@/components/Logo';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-5 text-center text-ink">
      <LogoMark className="h-10 w-10" />
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Not here</h1>
      <p className="mt-2 max-w-xs text-sm text-muted">
        That page or item does not exist.
      </p>
      <Link
        href="/today"
        className="mt-6 rounded border border-inverse bg-inverse px-4 py-2 text-sm font-medium text-inverse-ink"
      >
        Back to Today
      </Link>
    </main>
  );
}
