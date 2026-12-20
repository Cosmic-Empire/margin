'use client';

import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import type { Profile } from '@/lib/types';
import { PushToggle } from './PushToggle';
import { btnPrimary, btnSecondary, inputClass, labelClass } from './ui';

const TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Australia/Sydney',
  'UTC',
];

export function SettingsView({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [timezone, setTimezone] = useState(profile.timezone);
  const [quietStart, setQuietStart] = useState(profile.quietStart);
  const [quietEnd, setQuietEnd] = useState(profile.quietEnd);
  const [digestEnabled, setDigestEnabled] = useState(profile.digestEnabled);
  const [theme, setTheme] = useState(profile.theme);
  const [capacity, setCapacity] = useState(String(profile.dailyCapacityMinutes));
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState('');

  const zones = TIMEZONES.includes(timezone) ? TIMEZONES : [timezone, ...TIMEZONES];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending('save');
    setError(null);
    setMessage(null);
    try {
      document.cookie =
        theme === 'system'
          ? 'margin_theme=; path=/; max-age=0; samesite=lax'
          : `margin_theme=${theme}; path=/; max-age=31536000; samesite=lax`;
      const response = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          timezone,
          quietStart,
          quietEnd,
          digestEnabled,
          theme,
          dailyCapacityMinutes: Number(capacity),
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(payload?.error ?? 'Could not save settings.');
        return;
      }
      setMessage('Settings saved.');
      router.refresh();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setPending(null);
    }
  }

  function useBrowserZone() {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) setTimezone(detected);
    } catch {
      // keep current
    }
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending('delete');
    setError(null);
    try {
      const response = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirm: confirmText }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(payload?.error ?? 'Could not delete the account.');
        return;
      }
      router.replace('/');
      router.refresh();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-8">
      {error && (
        <p role="alert" className="rounded border border-ink bg-surface px-3 py-2 text-sm">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="rounded border border-line bg-surface px-3 py-2 text-sm">
          {message}
        </p>
      )}

      <form onSubmit={save} className="space-y-4 rounded-card border border-line p-4">
        <h2 className="text-sm font-semibold">Preferences</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="settings-tz" className={labelClass}>
              Time zone
            </label>
            <select
              id="settings-tz"
              value={timezone}
              onChange={(event) => setTimezone(event.target.value)}
              className={`${inputClass} mt-1`}
            >
              {zones.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
            <button type="button" onClick={useBrowserZone} className="mt-1 text-xs text-muted underline underline-offset-2 hover:text-ink">
              Use this browser&apos;s time zone
            </button>
          </div>
          <div>
            <label htmlFor="settings-theme" className={labelClass}>
              Theme
            </label>
            <select
              id="settings-theme"
              value={theme}
              onChange={(event) => setTheme(event.target.value as Profile['theme'])}
              className={`${inputClass} mt-1`}
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
          <div>
            <label htmlFor="settings-quiet-start" className={labelClass}>
              Quiet hours start
            </label>
            <input
              id="settings-quiet-start"
              type="time"
              value={quietStart}
              onChange={(event) => setQuietStart(event.target.value)}
              className={`${inputClass} mt-1 font-mono`}
            />
          </div>
          <div>
            <label htmlFor="settings-quiet-end" className={labelClass}>
              Quiet hours end
            </label>
            <input
              id="settings-quiet-end"
              type="time"
              value={quietEnd}
              onChange={(event) => setQuietEnd(event.target.value)}
              className={`${inputClass} mt-1 font-mono`}
            />
          </div>
          <div>
            <label htmlFor="settings-capacity" className={labelClass}>
              Daily plan capacity (minutes)
            </label>
            <input
              id="settings-capacity"
              type="number"
              min="15"
              max="720"
              step="15"
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
              className={`${inputClass} mt-1 font-mono`}
            />
          </div>
          <div className="flex items-end">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={digestEnabled}
                onChange={(event) => setDigestEnabled(event.target.checked)}
                className="h-4 w-4 rounded border-line accent-black"
              />
              Turn on nudges and digests
            </label>
          </div>
        </div>
        <button type="submit" disabled={Boolean(pending)} className={btnPrimary}>
          {pending === 'save' && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
          Save settings
        </button>
      </form>

      <section className="space-y-2 rounded-card border border-line p-4">
        <h2 className="text-sm font-semibold">Notifications on this device</h2>
        <p className="text-sm text-muted">
          Nudges arrive before things are due. Quiet hours are respected.
        </p>
        <PushToggle />
      </section>

      <section className="flex flex-wrap items-center gap-3 rounded-card border border-line p-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Your data</h2>
          <p className="text-sm text-muted">Download everything Margin has stored for you as JSON.</p>
        </div>
        <a href="/api/export" className={btnSecondary}>
          Export data
        </a>
      </section>

      <form onSubmit={deleteAccount} className="space-y-3 rounded-card border border-line p-4">
        <h2 className="text-sm font-semibold">Delete account</h2>
        <p className="text-sm text-muted">
          This removes your account and every item, capture, and nudge for good. Type DELETE to confirm.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[10rem] flex-1">
            <label htmlFor="delete-confirm" className="sr-only">
              Type DELETE to confirm
            </label>
            <input
              id="delete-confirm"
              value={confirmText}
              onChange={(event) => setConfirmText(event.target.value)}
              placeholder="DELETE"
              className={`${inputClass} font-mono`}
            />
          </div>
          <button
            type="submit"
            disabled={pending === 'delete' || confirmText !== 'DELETE'}
            className={btnPrimary}
          >
            {pending === 'delete' && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
            Delete account
          </button>
        </div>
      </form>
    </div>
  );
}
