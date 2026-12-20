'use client';

import { Loader2 } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';

import { createClient } from '@/lib/supabase/client';
import { btnPrimary, btnSecondary, inputClass, labelClass } from './ui';
import { LogoMark } from './Logo';

interface LoginFormProps {
  configured: boolean;
  nextPath: string;
  initialError?: string | null;
}

function authErrorMessage(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('rate') || lower.includes('seconds') || lower.includes('too many')) {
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

export function LoginForm({ configured, nextPath, initialError }: LoginFormProps) {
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
        options: { emailRedirectTo: redirectTo, shouldCreateUser: true },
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

  return (
    <div className="w-full max-w-sm">
      <div className="mb-6 flex flex-col items-start">
        <LogoMark className="h-8 w-8" />
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Sign in to Margin</h1>
        <p className="mt-1 text-sm text-muted">Never miss what you read.</p>
      </div>

      {!configured ? (
        <div className="rounded-card border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">Finish setup to sign in</h2>
          <p className="mt-2 text-sm text-muted">
            Add these server settings, then run the SQL in{' '}
            <code className="rounded border border-line px-1 font-mono text-xs">
              supabase/migrations/0001_init.sql
            </code>
            .
          </p>
          <ul className="mt-3 space-y-1 font-mono text-xs">
            <li>NEXT_PUBLIC_SUPABASE_URL</li>
            <li>NEXT_PUBLIC_SUPABASE_ANON_KEY</li>
            <li>GEMINI_API_KEY</li>
          </ul>
        </div>
      ) : sentEmail ? (
        <div className="rounded-card border border-line bg-surface p-5">
          <h2 className="text-base font-semibold">Check your inbox</h2>
          <p className="mt-1 text-sm text-muted">
            We sent a sign-in link to <span className="font-medium text-ink">{sentEmail}</span>.
          </p>
          <button
            type="button"
            onClick={() => {
              setSentEmail('');
              setError(null);
            }}
            className="mt-4 text-sm font-medium underline underline-offset-4"
          >
            Use a different email
          </button>
        </div>
      ) : (
        <div className="rounded-card border border-line p-5">
          {error && (
            <p role="alert" className="mb-4 rounded border border-ink bg-surface px-3 py-2 text-sm">
              {error}
            </p>
          )}
          <button type="button" onClick={handleGoogle} disabled={busy} className={`${btnSecondary} w-full py-2.5`}>
            {googlePending && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
            {googlePending ? 'Opening Google…' : 'Continue with Google'}
          </button>

          <div className="my-4 flex items-center gap-3 text-2xs uppercase tracking-wider text-muted">
            <span className="h-px flex-1 bg-line" />
            or
            <span className="h-px flex-1 bg-line" />
          </div>

          <form onSubmit={handleEmail} className="space-y-2" noValidate>
            <label htmlFor="login-email" className={labelClass}>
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
              className={inputClass}
            />
            <button type="submit" disabled={busy} className={`${btnPrimary} w-full py-2.5`}>
              {emailPending && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
              {emailPending ? 'Sending…' : 'Email me a sign-in link'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
