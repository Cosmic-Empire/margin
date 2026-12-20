import type { Metadata } from 'next';
import Link from 'next/link';

import { Logo } from '@/components/Logo';

export const metadata: Metadata = { title: 'Add to Chrome' };

export default function ExtensionPage() {
  return (
    <main className="min-h-dvh bg-background text-ink">
      <div className="mx-auto w-full max-w-2xl px-5 py-10">
        <Link href="/" className="inline-flex rounded">
          <Logo />
        </Link>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight">Add Margin to Chrome</h1>
        <p className="mt-2 text-sm text-muted">
          The extension is not on the Chrome Web Store yet. Load it unpacked in a few steps.
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed">
          <section>
            <h2 className="text-base font-semibold">1. Download the extension</h2>
            <p className="mt-1 text-muted">
              Download the zip file, then unzip it into a folder you keep. Do not delete the folder
              after you install it.
            </p>
            <a
              href="/margin-extension.zip"
              download
              className="mt-3 inline-flex h-9 items-center rounded-card border border-ink bg-inverse px-3 text-sm font-medium text-inverse-ink"
            >
              Download margin-extension.zip
            </a>
          </section>

          <section>
            <h2 className="text-base font-semibold">2. Load it in Chrome or Edge</h2>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted">
              <li>
                Open <span className="font-mono text-xs text-ink">chrome://extensions</span> (or{' '}
                <span className="font-mono text-xs text-ink">edge://extensions</span>).
              </li>
              <li>Turn on Developer mode.</li>
              <li>Click Load unpacked and pick the unzipped folder.</li>
              <li>Pin Margin to the toolbar.</li>
            </ol>
          </section>

          <section>
            <h2 className="text-base font-semibold">3. Connect it to your account</h2>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted">
              <li>
                In Margin, open{' '}
                <Link href="/sources" className="text-ink underline underline-offset-2">
                  Sources
                </Link>{' '}
                and create an API token. Copy it now; it is shown once.
              </li>
              <li>Click the Margin toolbar icon, paste this site&apos;s URL and the token, then Save.</li>
              <li>Open any page and click Capture this page. Or select text and right-click Add to Margin.</li>
            </ol>
          </section>

          <section>
            <h2 className="text-base font-semibold">Shortcut and side panel</h2>
            <p className="mt-1 text-muted">
              Press <span className="font-mono text-xs text-ink">Alt+Shift+M</span> to open the
              popup. Open the side panel from the Chrome side panel menu to see your review queue
              and Today list. Change the shortcut at{' '}
              <span className="font-mono text-xs text-ink">chrome://extensions/shortcuts</span>.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold">If capture fails</h2>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
              <li>Check the URL in the extension Settings: it must start with https:// and match the site you use.</li>
              <li>Check the token: create a new one on Sources if the old one was revoked.</li>
              <li>Open Sources and confirm you are signed in to the same account.</li>
            </ul>
          </section>
        </div>

        <Link href="/" className="mt-10 inline-block text-sm underline underline-offset-4">
          Back to Margin
        </Link>
      </div>
    </main>
  );
}
