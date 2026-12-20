'use client';

import { useState } from 'react';

import { btnPrimary, btnSecondary } from './ui';

export function LandingCta({ signedIn }: { signedIn: boolean }) {
  const [note, setNote] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <a href={signedIn ? '/today' : '/login'} className={btnPrimary}>
        Open app
      </a>
      <button type="button" onClick={() => setNote(true)} className={btnSecondary}>
        Add to Chrome
      </button>
      {note && (
        <p className="w-full text-sm text-muted">
          The Chrome extension is step 3 in the build. Capture works on the web right now.
        </p>
      )}
    </div>
  );
}
