import { createECDH } from 'node:crypto';
import { sendNotification, setVapidDetails } from 'web-push';

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export type PushResult = 'sent' | 'gone' | 'failed';

export interface PushSendDetail {
  result: PushResult;
  statusCode?: number;
  message?: string;
}

export type PushConfigStatus =
  | { ok: true }
  | { ok: false; reason: 'missing' | 'format' | 'mismatch' };

const DEFAULT_VAPID_SUBJECT = 'https://margin.vercel.app';
const PUBLIC_KEY_RE = /^[A-Za-z0-9_-]{80,90}$/;
const PRIVATE_KEY_RE = /^[A-Za-z0-9_-]{40,50}$/;

function base64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

/**
 * Checks the server VAPID keys: present, well formed, and a matching pair.
 * The public key is baked into the browser bundle at build time, so a change
 * to either key needs a new build and a fresh browser subscription.
 */
export function checkPushConfig(): PushConfigStatus {
  const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY ?? '').trim();
  if (!publicKey || !privateKey) return { ok: false, reason: 'missing' };
  if (!PUBLIC_KEY_RE.test(publicKey) || !PRIVATE_KEY_RE.test(privateKey)) {
    return { ok: false, reason: 'format' };
  }
  try {
    const ecdh = createECDH('prime256v1');
    ecdh.setPrivateKey(Buffer.from(privateKey, 'base64url'));
    if (base64Url(ecdh.getPublicKey()) !== publicKey) {
      return { ok: false, reason: 'mismatch' };
    }
  } catch {
    return { ok: false, reason: 'format' };
  }
  return { ok: true };
}

export function hasPushConfig(): boolean {
  return checkPushConfig().ok;
}

/** Sends one notification and keeps the push service status for diagnostics. */
export async function sendPushDetailed(
  target: PushTarget,
  payload: PushPayload,
): Promise<PushSendDetail> {
  const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY ?? '').trim();
  if (!publicKey || !privateKey) throw new Error('Push is not configured.');

  try {
    setVapidDetails(process.env.VAPID_SUBJECT || DEFAULT_VAPID_SUBJECT, publicKey, privateKey);
    await sendNotification(
      {
        endpoint: target.endpoint,
        keys: { p256dh: target.p256dh, auth: target.auth },
      },
      JSON.stringify(payload),
      { TTL: 6 * 60 * 60, urgency: 'normal' },
    );
    return { result: 'sent' };
  } catch (error) {
    const statusCode = (error as { statusCode?: number }).statusCode;
    const message = error instanceof Error ? error.message : 'Unknown error';
    if (statusCode === 404 || statusCode === 410) {
      return { result: 'gone', statusCode, message };
    }
    console.error('[margin] Push send failed:', statusCode ?? message);
    return { result: 'failed', statusCode, message };
  }
}

/** Sends one notification. "gone" means the browser dropped the subscription. */
export async function sendPush(
  target: PushTarget,
  payload: PushPayload,
): Promise<PushResult> {
  return (await sendPushDetailed(target, payload)).result;
}
