import type { Metadata } from 'next';
import Link from 'next/link';

import { Logo } from '@/components/Logo';

export const metadata: Metadata = { title: 'Privacy' };

export default function PrivacyPage() {
  return (
    <main className="min-h-dvh bg-background text-ink">
      <div className="mx-auto w-full max-w-2xl px-5 py-10">
        <Link href="/" className="inline-flex rounded">
          <Logo />
        </Link>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight">Privacy in plain words</h1>
        <p className="mt-2 text-sm text-muted">Last updated: December 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed">
          <section>
            <h2 className="text-base font-semibold">We only read what you give us</h2>
            <p className="mt-1 text-muted">
              Margin captures text when you click capture, paste it, sync a feed, or forward an
              email. It never reads pages in the background and never stores your full page.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold">We keep the minimum</h2>
            <p className="mt-1 text-muted">
              For each capture we store a short excerpt, the source link and title, and the items
              we extract from it. Items hold the fields you see in the app: title, kind, dates,
              amount, place, notes, person, and confidence.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold">Extracted text goes to a model provider</h2>
            <p className="mt-1 text-muted">
              To pull out obligations, the capture text is sent to a model provider. Use a paid,
              no-training tier before real users. Free tiers may train on prompts. We do not send
              your account email or your other items to the model.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold">No selling, no sharing, no ads</h2>
            <p className="mt-1 text-muted">
              We do not sell or share your data. There are no ads and no behavioral tracking. Your
              edits stay in your account to make extraction better for you.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold">You are in control</h2>
            <p className="mt-1 text-muted">
              Delete any item at any time. Export everything as JSON in Settings. Delete your
              account in Settings and every row we hold is removed for good. API tokens are stored
              only as hashes, and you can revoke them at any time.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold">For younger users</h2>
            <p className="mt-1 text-muted">
              Margin is built with students in mind. It has calm defaults, no ads, and no tracking.
              A parent or guardian should review this page with younger students.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold">Security</h2>
            <p className="mt-1 text-muted">
              Every database table has row-level security so you can only read and change your own
              rows. Tokens and cron jobs use server-only keys. We rate limit and scope API tokens.
            </p>
          </section>
        </div>

        <Link href="/" className="mt-10 inline-block text-sm underline underline-offset-4">
          Back to Margin
        </Link>
      </div>
    </main>
  );
}
