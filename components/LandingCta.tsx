import Link from 'next/link';

import { btnPrimary, btnSecondary } from './ui';

export function LandingCta({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <a href={signedIn ? '/today' : '/login'} className={btnPrimary}>
        Open app
      </a>
      <Link href="/extension" className={btnSecondary}>
        Add to Chrome
      </Link>
    </div>
  );
}
