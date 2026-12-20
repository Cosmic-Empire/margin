'use client';

import { useRef, useState, type FormEvent } from 'react';

import { createClient } from '@/lib/supabase/client';
import { GoogleIcon, Spinner } from './icons';
import { LogoMark } from './Logo';

interface LoginFormProps {
  configured: boolean;
  nextPath: string;
  initialError?: string | null;
}

function authErrorMessage(message: string): string {
  const lower = message.toLowerCase();
  if (
    lower.includes('rate') ||
    lower.includes('seconds') ||
    lower.includes('too many')
  ) {
    return 'Please wait a moment before asking for another link.';
  }
  if (lower.includes('invalid') && lower.includes('email')) {
    return 'Enter a valid email address.';
  }
  if (lower.includes('provider') && lower.includes('enabled')) {
    return 'Google sign-in is not enabled yet. Use the email link below.';
  }
  return 'Could not reach the sign-in service. Please try again.';
}

export function LoginForm({
  configured,
  nextPath,
  initialError,
}: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [sentEmail, setSentEmail] = useState('');
  const [emailPending, setEmailPending] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const emailInputRef = useRef<HTMLInputElement>(null);

  const busy = emailPending || googlePending;

  async function handleGoogle() {
    if (busy) return;
    setError(null);
    setGooglePending(true);

    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });

      if (oauthError) {
        setError(authErrorMessage(oauthError.message));
        setGooglePending(false);
      }
      // On success the browser redirects to Google, so the button stays busy.
    } catch {
      setError('Could not reach the sign-in service. Please try again.');
      setGooglePending(false);
    }
  }

  async function handleEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const clean = email.trim();
    if (!clean) {
      setError('Enter your email address.');
      emailInputRef.current?.focus();
      return;
    }

    setError(null);
    setEmailPending(true);

    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: clean,
        options: {
          emailRedirectTo: redirectTo,
          shouldCreateUser: true,
        },
      });

      if (otpError) {
        setError(authErrorMessage(otpError.message));
        setEmailPending(false);
        return;
      }

      setSentEmail(clean);
      setEmailPending(false);
    } catch {
      setError('Could not reach the sign-in service. Please try again.');
      setEmailPending(false);
    }
  }

  function useDifferentEmail() {
    setSentEmail('');
    setError(null);
    window.requestAnimationFrame(() => emailInputRef.current?.focus());
  }

  return (
    <div className="flex w-full flex-col items-center">
      <div className="mb-8 flex flex-col items-center text-center">
        <LogoMark className="h-16 w-16 text-accent" />
        <h1 className="mt-4 font-display text-5xl font-semibold tracking-tight text-ink">
          Orbit
        </h1>
        <p className="mt-2 text-base text-muted">
          Remember the people who matter.
        </p>
      </div>

      {!configured ? (
        <div
          role="status"
          className="w-full max-w-sm rounded-card border border-line bg-surface p-6 text-left shadow-soft"
        >
          <h2 className="font-display text-xl font-semibold text-ink">
            Finish setup to sign in
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Add these server settings, then run the SQL in{' '}
            <code className="rounded bg-background px-1.5 py-0.5 text-xs text-ink">
              supabase/migrations/0001_init.sql
            </code>
            .
          </p>
          <ul className="mt-4 space-y-2 text-sm text-ink">
            <li>
              <code className="rounded bg-background px-1.5 py-0.5 text-xs">
                NEXT_PUBLIC_SUPABASE_URL
              </code>
            </li>
            <li>
              <code className="rounded bg-background px-1.5 py-0.5 text-xs">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>
            </li>
            <li>
              <code className="rounded bg-background px-1.5 py-0.5 text-xs">
                GEMINI_API_KEY
              </code>
            </li>
          </ul>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            See README.md for the full steps.
          </p>
        </div>
      ) : sentEmail ? (
        <div
          role="status"
          className="w-full max-w-sm animate-fade-up rounded-card border border-line bg-surface p-6 text-center shadow-soft"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success/20 text-ink">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-6 w-6"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="14" rx="3" />
              <path d="m4 7 8 6 8-6" />
            </svg>
          </div>
          <h2 className="mt-4 font-display text-2xl font-semibold text-ink">
            Check your inbox
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            We sent a sign-in link to{' '}
            <span className="font-medium text-ink">{sentEmail}</span>.
          </p>
          <button
            type="button"
            onClick={useDifferentEmail}
            className="mt-5 rounded-full px-3 py-2 text-sm font-semibold text-ink underline decoration-accent decoration-2 underline-offset-4 transition hover:bg-background"
          >
            Use a different email
          </button>
        </div>
      ) : (
        <div className="w-full max-w-sm rounded-card border border-line bg-surface p-5 shadow-soft sm:p-6">
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-2xl border border-danger/25 bg-danger/10 px-4 py-3 text-sm leading-relaxed text-danger"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogle}
            disabled={busy}
            className="flex w-full items-center justify-center gap-3 rounded-full border border-line bg-background px-5 py-3 text-sm font-semibold text-ink transition hover:border-muted/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {googlePending ? (
              <Spinner className="h-5 w-5" />
            ) : (
              <GoogleIcon className="h-5 w-5" />
            )}
            {googlePending ? 'Opening Google…' : 'Continue with Google'}
          </button>

          <div className="my-5 flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-muted">
            <span className="h-px flex-1 bg-line" />
            or
            <span className="h-px flex-1 bg-line" />
          </div>

          <form onSubmit={handleEmail} className="space-y-3" noValidate>
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-ink"
            >
              Email
            </label>
            <input
              ref={emailInputRef}
              id="login-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (error) setError(null);
              }}
              disabled={busy}
              className="w-full rounded-2xl border border-line bg-background px-4 py-3 text-base text-ink placeholder:text-muted/70 transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-on-accent shadow-soft transition hover:brightness-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {emailPending ? (
                <>
                  <Spinner className="h-4 w-4" />
                  Sending…
                </>
              ) : (
                'Email me a sign-in link'
              )}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
