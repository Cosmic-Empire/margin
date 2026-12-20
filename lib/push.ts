import { sendNotification, setVapidDetails } from 'web-push';

import type { ReminderPayload } from './reminders';

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type PushResult = 'sent' | 'gone' | 'failed';

const DEFAULT_VAPID_SUBJECT = 'https://github.com/Cosmic-Empire/orbit';

export function hasPushConfig(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
      process.env.VAPID_PRIVATE_KEY,
  );
}

/**
 * Sends one notification. "gone" means the browser dropped the subscription
 * (for example after the user cleared site data), so the row can be removed.
 */
export async function sendPush(
  target: PushTarget,
  payload: ReminderPayload,
): Promise<PushResult> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;

  if (!publicKey || !privateKey) {
    throw new Error('Push is not configured.');
  }

  setVapidDetails(
    process.env.VAPID_SUBJECT || DEFAULT_VAPID_SUBJECT,
    publicKey,
    privateKey,
  );

  try {
    await sendNotification(
      {
        endpoint: target.endpoint,
        keys: { p256dh: target.p256dh, auth: target.auth },
      },
      JSON.stringify(payload),
      { TTL: 6 * 60 * 60, urgency: 'normal' },
    );
    return 'sent';
  } catch (error) {
    const statusCode = (error as { statusCode?: number }).statusCode;
    if (statusCode === 404 || statusCode === 410) return 'gone';
    console.error(
      '[orbit] Push send failed:',
      statusCode ?? (error instanceof Error ? error.message : 'Unknown error'),
    );
    return 'failed';
  }
}
