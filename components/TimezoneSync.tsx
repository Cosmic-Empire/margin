'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { isValidTimeZone } from '@/lib/dates';

/**
 * Stores the browser's time zone in a cookie so server-rendered dates match
 * the user's local day. Refreshes once when the cookie changes.
 */
export function TimezoneSync({ timezone }: { timezone: string }) {
  const router = useRouter();

  useEffect(() => {
    let detected = '';
    try {
      detected = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    } catch {
      return;
    }

    if (!detected || !isValidTimeZone(detected) || detected === timezone) {
      return;
    }

    document.cookie = `orbit_tz=${detected}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }, [timezone, router]);

  return null;
}
