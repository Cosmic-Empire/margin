'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { BellIcon, BellOffIcon, Spinner } from './icons';

type ToggleState =
  | 'loading'
  | 'unsupported'
  | 'unconfigured'
  | 'off'
  | 'on'
  | 'pending';

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

async function getActiveRegistration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}

export function PushToggle() {
  const [state, setState] = useState<ToggleState>(() =>
    VAPID_PUBLIC_KEY ? 'loading' : 'unconfigured',
  );
  const [message, setMessage] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showMessage = useCallback((text: string) => {
    setMessage(text);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setMessage(null), 6000);
  }, []);

  useEffect(() => {
    if (!VAPID_PUBLIC_KEY) return;
    let cancelled = false;

    async function init() {
      if (
        !('serviceWorker' in navigator) ||
        !('PushManager' in window) ||
        !('Notification' in window)
      ) {
        if (!cancelled) setState('unsupported');
        return;
      }

      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = registration
          ? await registration.pushManager.getSubscription()
          : null;
        if (!cancelled) setState(subscription ? 'on' : 'off');
      } catch {
        if (!cancelled) setState('unsupported');
      }
    }

    void init();

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function enable() {
    setState('pending');
    setMessage(null);

    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState('off');
        showMessage(
          permission === 'denied'
            ? 'Notifications are blocked. Allow them for this site in your browser settings.'
            : 'Reminders need your permission to turn on.',
        );
        return;
      }

      const registration = await getActiveRegistration();
      const existing = await registration.pushManager.getSubscription();
      if (existing) await existing.unsubscribe();

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });

      const response = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          timezone: localTimeZone(),
        }),
      });

      if (!response.ok) {
        await subscription.unsubscribe().catch(() => {});
        setState('off');
        showMessage('Could not turn on reminders. Please try again.');
        return;
      }

      setState('on');

      const testResponse = await fetch('/api/push/test', {
        method: 'POST',
      }).catch(() => null);

      showMessage(
        testResponse && testResponse.ok
          ? 'Reminders are on. You will get a daily nudge at 9:00 when a follow-up is due.'
          : 'Reminders are on, but the test notification failed. Check the server push keys.',
      );
    } catch {
      setState('off');
      showMessage('Could not turn on reminders in this browser.');
    }
  }

  async function disable() {
    setState('pending');
    setMessage(null);

    try {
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

      setState('off');
      showMessage('Reminders are off.');
    } catch {
      setState('on');
      showMessage('Could not turn off reminders. Please try again.');
    }
  }

  if (state === 'unsupported') return null;

  if (state === 'unconfigured') {
    return (
      <button
        type="button"
        disabled
        aria-label="Push reminders are not set up on this server"
        title="Push reminders need VAPID keys on the server"
        className="inline-flex items-center justify-center rounded-full border border-line bg-surface p-2 text-muted opacity-60"
      >
        <BellOffIcon className="h-4 w-4" />
      </button>
    );
  }

  const enabled = state === 'on';
  const busy = state === 'pending' || state === 'loading';

  return (
    <>
      <button
        type="button"
        onClick={enabled ? disable : enable}
        disabled={busy}
        aria-pressed={enabled}
        aria-label={
          enabled ? 'Turn off daily reminders' : 'Turn on daily reminders'
        }
        title={
          enabled
            ? 'Daily reminders on. Click to turn off.'
            : 'Get a daily reminder at 9:00 when a follow-up is due'
        }
        className={`relative inline-flex items-center justify-center rounded-full border p-2 transition disabled:cursor-not-allowed disabled:opacity-60 ${
          enabled
            ? 'border-accent/50 bg-accent/10 text-accent'
            : 'border-line bg-surface text-muted shadow-soft hover:border-muted/40 hover:text-ink'
        }`}
      >
        {busy ? (
          <Spinner className="h-4 w-4" />
        ) : enabled ? (
          <BellIcon className="h-4 w-4" />
        ) : (
          <BellOffIcon className="h-4 w-4" />
        )}
        {enabled && (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-accent"
          />
        )}
      </button>

      {message && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-8"
        >
          <p className="max-w-sm rounded-2xl border border-line bg-surface px-4 py-2 text-center text-sm text-ink shadow-lift">
            {message}
          </p>
        </div>
      )}
    </>
  );
}
