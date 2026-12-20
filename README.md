# Orbit

**Remember the people who matter.**

Jot a quick note about someone. Orbit files it under that person, works out when to nudge you, and shows the follow-up on the right day.

Example: type `Jake's interview is Friday, he's nervous`. Gemini extracts Jake, the interview and a nudge for Saturday. On Saturday, Today shows: **Ask Jake how the interview went.** Tap **Texted** and the card clears and is logged.

## What is in this cut

- **Login** (`/login`): Google sign-in and email magic link through Supabase Auth.
- **Daily push reminders**: tap the bell in the header to get a push at 9:00 local time when at least one follow-up is due. Works on Chrome, Edge, Firefox and Safari.
- **Today** (`/today`): due follow-ups, original note context, **Texted / Snooze / Dismiss**, pinned capture bar, confirmation chip with **Undo**.
- **People** (`/people`): search, last note snippet, last contacted, sorted by recent activity.
- **Person** (`/people/[id]`): open follow-ups at the top, scoped quick-add, timeline of notes and moments, rename and merge in the `⋯` menu.
- Warm light and dark themes from the system setting, mobile-first layout with a bottom tab bar on phones and a top bar on desktop.
- The `/upcoming` stretch screen is **not** in this cut.

## Stack

- Next.js **16.5** (App Router) + React 19 + TypeScript + Tailwind CSS
- Supabase (Auth, Postgres, Row Level Security) with `@supabase/ssr`
- Gemini API (`gemini-3.5-flash-lite` by default) through a Next.js route handler
- Vitest for the date, nudge and extraction rules
- Deploy target: Vercel

> Next.js 16 renamed `middleware.ts` to `proxy.ts`. Session refresh and route protection live in `proxy.ts` and `lib/supabase/proxy.ts`.

## Setup

### 1. Install

```bash
npm install
```

### 2. Create the database

Create a Supabase project, open **SQL Editor**, and run [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql), then [`supabase/migrations/0002_push.sql`](supabase/migrations/0002_push.sql). With the Supabase CLI you can also run `supabase db push`.

This creates:

- `people`, `notes`, `moments` with indexes
- `push_subscriptions`, one row per browser that turned on reminders
- one RLS policy per table: `user_id = auth.uid()` for read and write
- `merge_people(source, target)`, which moves notes and follow-ups and removes the source person in one transaction

### 3. Turn on sign-in (not needed for push, which uses the service worker)

In Supabase **Authentication → URL Configuration**:

- Site URL: `http://localhost:3000` for local development. Change it to `https://YOUR-VERCEL-DOMAIN` before you use the deployed site.
- Redirect URLs: `http://localhost:3000/auth/callback` and `https://YOUR-VERCEL-DOMAIN/auth/callback` (or `https://YOUR-VERCEL-DOMAIN/**` to allow any path on the deployed site).

Then:

- **Google**: enable the Google provider in Supabase and add your Google OAuth client ID and secret. Use the callback URL shown on the Supabase provider page in Google Cloud.
- **Email**: enable the Email provider so magic links work. Orbit uses the PKCE flow, so open the magic link in the same browser that asked for it.

### 4. Environment

Copy `.env.example` to `.env.local` and fill it in:

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon key or new publishable key (`sb_publishable_...`) |
| `GEMINI_API_KEY` | Yes | Used only on the server by `/api/capture`. Create one at [Google AI Studio](https://aistudio.google.com/apikey) |
| `GEMINI_MODEL` | No | Defaults to `gemini-3.5-flash-lite` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Yes for reminders | Web Push public key |
| `VAPID_PRIVATE_KEY` | Yes for reminders | Web Push private key. Keep it on the server |
| `VAPID_SUBJECT` | No | Contact for push services. Defaults to the project URL |
| `CRON_SECRET` | Yes for reminders | Long random value. The reminder job sends it as a Bearer token |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes for reminders | From **Supabase → Project Settings → API Keys**. Used only by the reminder job, never in the browser |

Generate the VAPID key pair once:

```bash
npx web-push generate-vapid-keys
```

Copy `Public Key` to `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `Private Key` to `VAPID_PRIVATE_KEY`. Make any long random string for `CRON_SECRET` (for example 32 random bytes as hex).

Without the Supabase variables, `/login` shows setup steps instead of crashing. Without the VAPID keys, the bell button in the header is disabled.

### 5. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Sign in, then try a note such as `Jake's interview is Friday, he's nervous`.

## Deploy to Vercel

1. Push the project to a Git repository and import it in Vercel.
2. Add the environment variables from the table above in **Project Settings → Environment Variables**. `NEXT_PUBLIC_VAPID_PUBLIC_KEY` must be set at build time, so set it before the first deploy.
3. Deploy, then set **Supabase → Authentication → URL Configuration**:
   - Site URL: `https://YOUR-VERCEL-DOMAIN`
   - Add `https://YOUR-VERCEL-DOMAIN/**` to Redirect URLs (keep the localhost entries for local development).
4. Open the Vercel URL and sign in. Changes to the Supabase URL settings apply at once, with no redeploy.
5. Schedule the hourly reminder job (see **How reminders work** below).

### Schedule the reminder job

Vercel **Hobby** cron jobs can run only once per day, so this project ships a GitHub Actions workflow instead: [`.github/workflows/reminders.yml`](.github/workflows/reminders.yml). It calls `GET /api/cron/reminders` every hour.

1. In the GitHub repository, open **Settings → Secrets and variables → Actions**.
2. Add a repository **secret** named `CRON_SECRET` with the same value as the Vercel env var `CRON_SECRET`.
3. Add a repository **variable** named `ORBIT_URL` with your deployed address, for example `https://orbit.vercel.app` (no trailing slash).
4. The workflow runs every hour. Run it once by hand from the **Actions** tab (`Orbit reminders` → **Run workflow**) to check it.

If you use Vercel **Pro**, you can instead add this `vercel.json` and drop the GitHub workflow:

```json
{
  "crons": [{ "path": "/api/cron/reminders", "schedule": "0 * * * *" }]
}
```

No `SUPABASE_SERVICE_ROLE_KEY` is needed. Every query runs as the signed-in user under RLS.

## How capture works

`POST /api/capture` receives `{ text, timezone, personId? }`.

1. The server checks the session and adds the current date and time zone.
2. Gemini receives a system prompt with the date, time zone, JSON shape and nudge rules, plus a response schema. It returns JSON only:
   ```json
   {
     "people": [{
       "name": "Jake",
       "moments": [{
         "kind": "event",
         "summary": "Job interview, feeling nervous",
         "event_at": "2026-12-25T00:00:00-05:00",
         "nudge_at": "2026-12-26T10:00:00-05:00",
         "nudge_text": "Ask Jake how the interview went"
       }]
     }]
   }
   ```
3. The server parses and validates the JSON, then applies the nudge rules **again in code** as a safety net.
4. Each name is matched to an existing person by first name, ignoring case and accents. A new person is created when no match exists. A note and its moments are inserted.
5. The response lists what was saved, so the UI can show `Saved under Jake · nudge Sat` with **Undo**.

When `personId` is present (quick-add on a person page), every moment is attached to that person. If Gemini returns no usable people for a person-scoped note, Orbit still saves the note as a quiet detail.

**Undo** (`DELETE /api/capture`) deletes the note; its moments cascade. A person created by that capture is removed too, unless another note was added to them in the meantime.

### Nudge rules

| Kind | Examples | Rule |
| --- | --- | --- |
| `event` | Interview, exam, trip, meeting | Nudge the day after the event, 10:00 local time |
| `status` | Sick, stressed, grieving | Nudge 3 days after the note, 10:00 local time |
| `promise` | "I told Mia I'd send her that link" | Nudge 1 day after the note, 10:00 local time |
| `fact` | Likes sushi, has a dog, birthday | No nudge; a birthday gets a day-of nudge at 09:00 local time |
| No event date | "Jake has something big coming up" | Default to 2 days after the note, 10:00 local time |

A "day" runs from midnight to midnight in the user's time zone. The browser stores that time zone in an `orbit_tz` cookie; the server uses it for Today's due list, nudge defaults and date labels. If the cookie is missing, Orbit uses UTC and refreshes once with the browser's zone.

**Texted** marks the moment `done` and sets the person's `last_contacted_at`. **Snooze** moves the nudge to tomorrow at 09:00 local time. **Dismiss** marks it `dismissed`.

## How reminders work

Tap the **bell** in the header to turn daily reminders on for that browser. The first time, the browser asks for notification permission. Orbit then sends a test notification.

- The subscription is stored in `push_subscriptions` with the browser's time zone.
- The reminder job (`GET /api/cron/reminders`, protected by `CRON_SECRET`) runs every hour. For each user, it checks if it is at or after 9:00 in their time zone and if it already sent a reminder today (once per local day).
- If at least one follow-up is due today, it sends one push per subscribed device, for example **One follow-up due** — *Ask Jake how the interview went*. With more items: **3 follow-ups due** — *Ask Jake how the interview went · +2 more*.
- Tapping the notification opens `/today`. If nothing is due, no notification is sent.
- Subscriptions that the browser dropped (404 or 410) are deleted. Signing out removes this browser's subscription.
- The job uses `SUPABASE_SERVICE_ROLE_KEY` on the server only, and scopes every query by the subscription's user. It returns 401 without the right `CRON_SECRET`.
- To test the job locally, run the app and call it with the header `Authorization: Bearer <CRON_SECRET>`. The push itself still goes to the real browser subscription.

### Safari

Safari uses the same standard Web Push API, so no extra code or Apple developer account is needed:

- **macOS 13 (Ventura) or later**: works in Safari directly. macOS 11–12 need the older Apple push package, which Orbit does not use.
- **iOS / iPadOS 16.4 or later**: push works only after the user adds Orbit to the Home Screen (**Share → Add to Home Screen**) and opens it from that icon. The web app manifest and `appleWebApp` metadata are included for this.
- Notifications must be allowed in **Settings → Notifications → Orbit** on iPhone, or in Safari's website settings on Mac.

## API routes

| Route | Method | Job |
| --- | --- | --- |
| `/api/capture` | `POST` | Extract, match people, save note and moments |
| `/api/capture` | `DELETE` | Undo a capture |
| `/api/moments/[id]` | `PATCH` | `done`, `snooze` or `dismiss` |
| `/api/people/[id]` | `PATCH` | Rename a person (rejects a duplicate first name and suggests merging) |
| `/api/people/[id]/merge` | `POST` | Merge one person into another through `merge_people` |
| `/api/push/subscribe` | `POST` / `DELETE` | Save or remove a browser push subscription |
| `/api/push/test` | `POST` | Send a test notification to the signed-in user |
| `/api/cron/reminders` | `GET` | Hourly job: send daily reminders, remove stale subscriptions |

All API routes check the session, check input, filter by `user_id`, and rely on RLS.

## Scripts

```bash
npm run dev        # local dev server
npm run typecheck  # tsc --noEmit
npm run lint       # eslint .
npm run test       # vitest run
npm run build      # production build
```

## Project layout

```text
app/
  layout.tsx              fonts, theme, metadata
  login/page.tsx          logo, tagline, Google + magic link
  auth/callback/route.ts  code exchange after sign-in
  (app)/
    layout.tsx            auth guard + nav + time zone sync
    today/page.tsx
    people/page.tsx
    people/[id]/page.tsx
  api/
    capture/route.ts      Gemini extraction + DB writes + undo
    moments/[id]/route.ts done / snooze / dismiss
    people/[id]/route.ts  rename
    people/[id]/merge/route.ts
    push/subscribe/route.ts   save or remove a push subscription
    push/test/route.ts        test notification
    cron/reminders/route.ts   hourly reminder job
  manifest.ts             web app manifest for Home Screen install
components/
  CaptureBar.tsx  NudgeCard.tsx  PersonAvatar.tsx  PeopleDirectory.tsx
  PushToggle.tsx  TodayView.tsx  PersonView.tsx  PersonDialogs.tsx  AppNav.tsx ...
lib/
  supabase/client.ts  supabase/server.ts  supabase/proxy.ts
  extract.ts  dates.ts  queries.ts  names.ts  saved.ts  reminders.ts  push.ts
public/sw.js              service worker for push notifications
proxy.ts                  Next.js 16 session refresh + route guard
.github/workflows/reminders.yml  hourly reminder trigger
supabase/migrations/0001_init.sql
supabase/migrations/0002_push.sql
tests/
```

## Troubleshooting

### The bell button is disabled or no test notification arrives

- **Bell is greyed out:** `NEXT_PUBLIC_VAPID_PUBLIC_KEY` was missing when the app was built. Set it in Vercel, redeploy, and hard-refresh the page.
- **“Check the server push keys” message:** `VAPID_PRIVATE_KEY` is missing or does not match the public key. Generate one pair with `npx web-push generate-vapid-keys` and use both halves.
- **No notification on iPhone:** open Orbit from the Home Screen icon (not Safari), and allow notifications for Orbit in iOS Settings.
- **Reminders never fire:** make sure the GitHub Actions workflow has the `CRON_SECRET` secret and `ORBIT_URL` variable, run it by hand, and check the run log. The reminder is sent only when a follow-up is due today and it is at or after 9:00 in your time zone.

### Google sign-in on the deployed site says “could not connect to localhost:3000”

Supabase sends users to its **Site URL** when the return URL is not in the Redirect URLs list. If Site URL is still `http://localhost:3000`, a deployed login tries to open your computer, not the deployed site. In Supabase **Authentication → URL Configuration**, set Site URL to your deployed address (for example `https://orbit.vercel.app`) and add `https://YOUR-VERCEL-DOMAIN/**` to Redirect URLs.

### Google sign-in ends on `HTTP ERROR 431`

431 means the browser sent request headers larger than the server allows. A Google session cookie can hold the full user profile and grow past that limit. Orbit sets `encode: 'tokens-only'` on all Supabase clients, so auth cookies hold only the access and refresh tokens.

If you already hit 431, clear cookies for `http://localhost:3000` in your browser, then sign in again. Cookies are shared across all `localhost` ports, so old cookies from other local apps can add to the same limit. Remove stale `sb-*-auth-token*` cookies if the error returns.

## Not in this cut

- `/upcoming` (30-day view) — stretch item, left out on purpose
- In-app microphone button — dictation works through the phone keyboard's built-in mic
- Push or email reminders — nudges appear when you open Today
- Rate limiting on `/api/capture` — add it before opening the app to untrusted users, since each note calls Gemini
- Real-time sync between open tabs
#   o r b i t  
 