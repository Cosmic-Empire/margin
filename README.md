# Margin

**Never miss what you read.**

Margin turns whatever you are reading on the web into things you will actually do, then nudges
you at the right moment. One click on any page extracts the obligations in it: deadlines,
appointments, return windows, renewals, bills, RSVPs, promises. You confirm in one tap, and
Margin tracks them, plans around them, and reminds you before they bite.

Core loop: **capture → extract → confirm → track → nudge → plan.**

## What is in this cut (sections 4.1 and 4.2)

- `/` landing page with one sentence and the two buttons: **Open app** and **Add to Chrome**
- `/login` Google sign-in and magic link (Supabase Auth)
- `/today` overdue, due today, next 7 days, review queue, done today
- `/inbox` review queue: confirm, edit, or dismiss freshly extracted items
- `/items` all items with search and filters (kind, status, source, due range)
- `/items/[id]` detail: edit fields, source link, history (corrections), nudge schedule, plan blocks
- `/week` week view of items and planned work blocks
- `/plan` workload planner: "start by" dates, suggested blocks, iCal download/feed
- `/people` people and follow-ups, mark contacted
- `/sources` Canvas calendar feed (iCal), forwarding address, API tokens
- `/settings` notifications, quiet hours, timezone, theme, daily capacity, data export, delete account
- `/privacy` plain-language privacy page
- Global quick-add bar on every app page (`Ctrl/Cmd+K`)
- Web push nudges with quiet hours, digest collapse, and one escalation
- Black-and-white design system, Geist Sans and Geist Mono, light and dark themes

### Browser extension (section 4.2)

The extension lives in [`extension/`](extension/README.md) as a Manifest V3 Chrome/Edge extension
(load unpacked; no build step). The public `/extension` page explains how to install it and links
to `public/margin-extension.zip`. After you change files in `extension/`, rebuild the zip:

```powershell
Compress-Archive -Path 'extension\*' -DestinationPath 'public\margin-extension.zip' -Force
```

It has:

- Toolbar popup: quick text box, **Capture this page**, **Capture text**, and inline proposed items
  with **Confirm** and **Edit in Margin**
- Keyboard shortcut `Alt+Shift+M` to open the popup (editable in Chrome)
- Context menu **Add to Margin** for selected text
- Side panel with the review queue and Today list
- Badge with the count of items due today plus items awaiting review
- Site adapters for Gmail, Outlook web, Canvas, Google Classroom, and order confirmations, with a
  generic main-text fallback
- Token auth with a Margin API token, and no blanket host permissions (`activeTab`, `scripting`,
  `storage`, `contextMenus`, `sidePanel`, `notifications`)

Not yet in this cut: Tauri desktop (4.3), native mobile, server-side email intake, and Gmail OAuth.
The forwarding address is shown on `/sources` for the later step.

## Stack

- Next.js **16.5** (App Router) + React 19 + TypeScript + Tailwind CSS
- Supabase (Auth, Postgres, Row Level Security) with `@supabase/ssr`
- Gemini structured output through one provider abstraction in `lib/llm`
- Zod validation for model output, Lucide icons, `web-push` for VAPID push
- Vitest for dates, nudge rules, planner, dedupe, iCal and extraction
- Deploy target: Vercel

> Next.js 16 renamed `middleware.ts` to `proxy.ts`. Session refresh and route protection live in
> `proxy.ts` and `lib/supabase/proxy.ts`.

## Setup

### 1. Install

```bash
npm install
```

### 2. Create the database

Create a Supabase project, open **SQL Editor**, and run
[`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql). With the Supabase CLI
run `supabase db push`.

The migration replaces the old Orbit tables and creates: `profiles`, `sources`, `captures`,
`people`, `items`, `nudges`, `plan_blocks`, `push_subscriptions`, `api_tokens`, `corrections`,
one RLS policy per table, and a trigger that creates a profile on sign-up.

### 3. Turn on sign-in

In Supabase **Authentication → URL Configuration**:

- Site URL: `http://localhost:3000` for local development; change it to your deployed URL later.
- Redirect URLs: `http://localhost:3000/auth/callback` and
  `https://YOUR-VERCEL-DOMAIN/auth/callback`.

Then enable **Google** (add your OAuth client ID and secret) and **Email** (magic links use PKCE,
so open the link in the same browser that asked for it).

### 4. Environment

Copy `.env.example` to `.env.local` and fill it in:

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Anon or publishable key |
| `GEMINI_API_KEY` | Yes | Server only. Create one at [Google AI Studio](https://aistudio.google.com/apikey) |
| `GEMINI_MODEL` | No | Defaults to `gemini-3.5-flash-lite` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | For push | Web Push public key |
| `VAPID_PRIVATE_KEY` | For push | Web Push private key. Must pair with the public key above. Changing either key needs a new build and a fresh browser subscription |
| `CRON_SECRET` | For nudges | Bearer secret for the nudge job |
| `SUPABASE_SERVICE_ROLE_KEY` | For nudges, API tokens, delete account | Server only |
| `FORWARDING_DOMAIN` | No | Domain shown in the forwarding address |

Generate the VAPID key pair once:

```bash
npx web-push generate-vapid-keys
```

### 5. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Sign in, then press **Ctrl/Cmd+K** and paste
anything with a deadline, like a Canvas announcement or an order confirmation.

## How capture works

`POST /api/capture` accepts `{ text, url?, title?, timezone? }` with either a signed-in session or
`Authorization: Bearer <api token>`.

1. The text is cleaned (tags, scripts and page chrome removed) and capped.
2. `lib/llm` builds a structured-output prompt with the current date, timezone, page title/URL,
   item kinds, and recent corrections as few-shot examples.
3. The model returns JSON, validated with Zod. Invalid JSON fails closed: no items, no guesses.
4. Each item gets a confidence score. Below 0.7 it stays `proposed` with a `Check` tag.
5. The same item from the same page merges through `dedupe_key` (`user_id`, `dedupe_key` unique).
   A loose title match also merges open items the model worded differently, such as "Return lab
   coat" and "Return lab coat to bookstore".
6. Items wait in `/inbox` as `proposed`. Confirm opens the item and schedules nudges.

Edits are stored in `corrections`, which feed back into future prompts.

## How nudges work

Default lead times by kind follow the spec (`lib/nudges.ts`): deadlines 3 days / 1 day / morning
of; events 1 day / 2 hours; payments 3 days / day of; returns 3 days before close; renewals
7 days / 1 day; follow-ups, promises and read-later next morning. Quiet hours move a nudge to the
quiet-end hour in the user's timezone.

`GET /api/cron/nudges` (header `Authorization: Bearer <CRON_SECRET>`) runs on a schedule. It:

- finds nudges with `sent_at is null` and `fire_at <= now`
- defers nudges that land in quiet hours
- claims due rows atomically (`sent_at is null` guard), so retries never double-send
- collapses all due nudges for a user into one digest push
- reopens snoozed items whose reminder fires
- adds one `Still open:` escalation for nudges unacted after 24 hours, then stops

Vercel Hobby cron runs once a day, so this project ships
[`.github/workflows/reminders.yml`](.github/workflows/reminders.yml), which calls the job every
5 minutes. Add a repository secret `CRON_SECRET` and a repository variable `MARGIN_URL`.

## Planner

Each item has an optional effort estimate (model-suggested or edited by you). "Suggest blocks" on
`/plan` works backward from due dates, placing 45-minute sessions, or less, in evening windows
around events and manual blocks, capped by the daily capacity in Settings. Blocks you mark, move
or edit become `manual` and are not rescheduled. Export or subscribe with
`/api/plan/ical` (session cookie or `?token=` personal API token).

## API routes

| Route | Method | Job |
| --- | --- | --- |
| `/api/capture` | `POST` | Extract items from text; proposes them for review |
| `/api/items/[id]` | `PATCH` / `DELETE` | Edit fields, confirm, done, snooze, dismiss, reopen, delete |
| `/api/people` | `POST` | Add a person |
| `/api/people/[id]` | `PATCH` / `DELETE` | Rename, mark contacted, delete |
| `/api/plan` | `POST` / `DELETE` | Suggest work blocks / clear generated blocks |
| `/api/plan/blocks/[id]` | `PATCH` / `DELETE` | Mark done/skip, move, delete a block |
| `/api/plan/ical` | `GET` | iCal feed of items and plan blocks |
| `/api/profile` | `GET` / `PATCH` | Read or update settings |
| `/api/sources` | `POST` / `DELETE` | Add or remove a Canvas/calendar feed |
| `/api/sources/[id]/sync` | `POST` | Parse the iCal feed into proposed items |
| `/api/tokens` | `POST` / `DELETE` | Create (shown once) or revoke an API token |
| `/api/extension/state` | `GET` | Counts and short lists for the extension badge, popup, and side panel |
| `/api/push/subscribe` | `POST` / `DELETE` | Save or remove a browser push subscription |
| `/api/push/test` | `POST` | Send a test notification |
| `/api/export` | `GET` | Download all your data as JSON |
| `/api/account` | `DELETE` | Hard delete your account |
| `/api/cron/nudges` | `GET` | Send due nudges (Bearer `CRON_SECRET`) |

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
  page.tsx                 landing page (public)
  extension/page.tsx       extension install steps and download (public)
  privacy/page.tsx         plain-language privacy page
  login/page.tsx           Google + magic link
  auth/callback/route.ts   code exchange
  (app)/
    layout.tsx             auth guard + shell (sidebar, bottom tabs, quick add)
    today/ inbox/ items/ items/[id]/ week/ plan/ people/ sources/ settings/
  api/                     capture, items, people, plan, sources, tokens, profile,
                           push, export, account, cron/nudges
  manifest.ts              web app manifest
components/                AppShell, AppNav, QuickAdd, ItemCard, InboxList,
                           ItemDetail, SettingsView, SourcesView, PeopleView,
                           PlanActions, PushToggle, LoginForm, Logo, ui
lib/
  llm/                     provider abstraction, prompt, Zod schema, extraction
  supabase/                client, server, proxy helpers
  dates.ts nudges.ts planner.ts dedupe.ts ical.ts canvas.ts
  queries.ts session.ts items.ts api.ts format.ts types.ts constants.ts
supabase/migrations/0001_init.sql
extension/                 Manifest V3 Chrome/Edge extension (popup, side panel, background, adapters)
public/sw.js               push service worker
public/icon-*.png          PWA and notification icons
proxy.ts                   session refresh + route protection
.github/workflows/reminders.yml
tests/
```

## Privacy and security notes

- Capture only on click. No background page reading.
- Store the minimum: items, source URL, title, and a short excerpt.
- RLS on every table; one policy each (`user_id = auth.uid()`).
- API tokens are stored hashed and shown once. Account delete requires typing `DELETE`.
- Extracted text is sent to the model provider. Move to a paid, no-training tier before real users.
- See `/privacy` for the plain-language version shown to users.
