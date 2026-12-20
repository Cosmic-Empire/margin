'use client';

import { Bell, BellOff, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { btnSecondary } from './ui';

type ToggleState = 'loading' | 'unsupported' | 'unconfigured' | 'off' | 'on' | 'pending';

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function deviceLabel(): string {
  return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Phone' : 'Computer';
}

/** Registers the service worker and picks up a new copy right away. */
async function getActiveRegistration(): Promise<ServiceWorkerRegistration> {
  const registration = await navigator.serviceWorker.register('/sw.js', {
    updateViaCache: 'none',
  });
  await registration.update().catch(() => {});
  return navigator.serviceWorker.ready;
}

async function saveSubscription(subscription: PushSubscription): Promise<boolean> {
  const response = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ subscription: subscription.toJSON(), deviceLabel: deviceLabel() }),
  }).catch(() => null);
  return Boolean(response && response.ok);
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
    timerRef.current = setTimeout(() => setMessage(null), 8000);
  }, []);

  useEffect(() => {
    if (!VAPID_PUBLIC_KEY) return;
    let cancelled = false;
    async function init() {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        if (!cancelled) setState('unsupported');
        return;
      }
      try {
        // Register on every visit so a new service worker replaces an old one.
        const registration = await navigator.serviceWorker
          .register('/sw.js', { updateViaCache: 'none' })
          .catch(() => navigator.serviceWorker.getRegistration());
        if (registration) await registration.update().catch(() => {});
        const ready = await navigator.serviceWorker.ready;
        const subscription = await ready.pushManager.getSubscription();
        if (subscription) {
          // Keep the server copy fresh so the endpoint and keys match this browser.
          const saved = await saveSubscription(subscription);
          if (!cancelled) setState(saved ? 'on' : 'off');
        } else if (!cancelled) {
          setState('off');
        }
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
            ? 'Notifications are blocked. Allow them for this site in browser settings.'
            : 'Notifications need your permission to turn on.',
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
      const saved = await saveSubscription(subscription);
      if (!saved) {
        await subscription.unsubscribe().catch(() => {});
        setState('off');
        showMessage('Could not turn on notifications. Please try again.');
        return;
      }
      setState('on');
      showMessage('Notifications are on for this device.');
    } catch {
      setState('off');
      showMessage('Could not turn on notifications in this browser.');
    }
  }

  async function disable() {
    setState('pending');
    setMessage(null);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = registration ? await registration.pushManager.getSubscription() : null;
      if (subscription) {
        await fetch('/api/push/subscribe', {
          method: 'DELETE',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        }).catch(() => {});
        await subscription.unsubscribe().catch(() => {});
      }
      setState('off');
      showMessage('Notifications are off for this device.');
    } catch {
      setState('on');
      showMessage('Could not turn off notifications. Please try again.');
    }
  }

  async function sendTest() {
    const response = await fetch('/api/push/test', { method: 'POST' }).catch(() => null);
    if (!response) {
      showMessage('Could not reach the server. Check your connection.');
      return;
    }
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    if (response.ok) {
      showMessage(
        'Test sent. If no notification shows, check browser and system notification settings for this site.',
      );
      return;
    }
    showMessage(
      payload?.error ??
        `Test failed (HTTP ${response.status}). Check the server push keys.`,
    );
  }

  if (state === 'unsupported') {
    return <p className="text-sm text-muted">This browser does not support web notifications.</p>;
  }
  if (state === 'unconfigured') {
    return (
      <p className="text-sm text-muted">
        Add VAPID keys on the server to turn on push nudges.
      </p>
    );
  }

  const enabled = state === 'on';
  const busy = state === 'pending' || state === 'loading';

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={enabled ? disable : enable}
          disabled={busy}
          className={btnSecondary}
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
          ) : enabled ? (
            <Bell className="h-4 w-4" strokeWidth={1.5} />
          ) : (
            <BellOff className="h-4 w-4" strokeWidth={1.5} />
          )}
          {enabled ? 'Turn off on this device' : 'Turn on on this device'}
        </button>
        {enabled && (
          <button
            type="button"
            onClick={sendTest}
            className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            Send test
          </button>
        )}
      </div>
      {message && (
        <p role="status" className="mt-2 text-xs text-muted">
          {message}
        </p>
      )}
    </div>
  );
}
