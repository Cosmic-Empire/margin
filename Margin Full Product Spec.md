# Margin: Full Product Spec

By Alexander · December 2026

## 1. What Margin is

Margin turns whatever you’re reading on the web into things you’ll actually do, then nudges you at the right moment. One click on any page (an email, an assignment, an order confirmation, an event) extracts the obligations in it: deadlines, appointments, return windows, renewals, bills, RSVPs, promises. You confirm in one tap, and Margin tracks them, plans around them, and reminds you before they bite.

**Tagline:** Never miss what you read.

**Core loop:** capture → extract → confirm → track → nudge → plan.

**Who it’s for:** students first (deadlines everywhere, no system), then anyone whose obligations arrive through a browser.

**What makes it different:** Gmail, Notion clippers, and to-do apps each cover a slice. Margin is one place for obligations from anywhere on the web, with proactive timing instead of a list you have to check.

## 2. Name and brand

- **Name:** Margin (things you’d jot in the margin of what you read). Alternates if the name or domain is taken: Ledger, Tally, Marginal.
- **Voice:** plain, short, calm. No exclamation points, no hype. “Bio quiz Thursday. Start tonight.”
- **Logo:** a thin vertical line with a solid dot beside it, like a margin rule. Pure SVG, works at 16px for the extension icon.

## 3. Design system (black and white only)

No accent color. Hierarchy comes from weight, size, borders, and inversion.

| Token | Light | Dark |
| --- | --- | --- |
| Background | #FFFFFF | #000000 |
| Surface | #FAFAFA | #0D0D0D |
| Border | #E4E4E4 | #262626 |
| Muted text | #6B6B6B | #8A8A8A |
| Text | #0A0A0A | #FAFAFA |
| Inverse (fill) | #0A0A0A | #FAFAFA |

**Fonts:** Geist Sans for UI, Geist Mono for dates and times (via `next/font`).\
**Shape:** 8px radius, 1px borders, no shadows, no gradients.\
**Motion:** 150ms fades and slides only. Respect reduced-motion.

**Encoding urgency without color:**

- Overdue: solid inverted card with an OVERDUE label.
- Due today: 2px border, bold title.
- Upcoming: normal 1px border.
- Done: muted text, strikethrough, collapses after 5s.
- Needs review (low confidence): dashed border with a small “check” tag.

**Icons:** Lucide, 1.5px stroke, monochrome. One icon per item kind.

## 4. Product surfaces

### 4.1 Website (Next.js PWA), the home base

| Route | Purpose |
| --- | --- |
| `/` | Landing page: one demo GIF, one sentence, “Add to Chrome” and “Open app” |
| `/login` | Google sign-in and magic link |
| `/today` | Main screen: overdue, due today, next 7 days, plus the review queue |
| `/inbox` | Review queue: freshly extracted items awaiting confirm or edit |
| `/items` | All items with search and filters (kind, source, status, date range) |
| `/items/[id]` | Detail: fields, source link, history, nudge schedule, edit |
| `/week` | Week view of items and planned work blocks |
| `/plan` | Workload planner: “start by” dates and suggested blocks |
| `/people` | People and follow-ups (carried over from Orbit) |
| `/sources` | Connected sources: Canvas feed, calendar, forwarding address, API tokens |
| `/settings` | Notifications, quiet hours, timezone, theme, data export, delete account |
| `/privacy` | Plain-language privacy page |

Nav: left sidebar on desktop, bottom tab bar on mobile. A global quick-add bar (`Cmd/Ctrl+K`) is present on every page.

### 4.2 Browser extension (Manifest V3), the capture layer

- **Toolbar popup:** one text box and a “Capture this page” button. Opens with the keyboard shortcut (`Alt+Shift+M` by default, user-editable).
- **Capture this page:** sends page text, title, URL, and structured data to extraction. Shows proposed items inline for confirm or edit.
- **Context menu:** select text, right-click, “Add to Margin”.
- **Side panel (optional):** persistent review queue and Today list while browsing.
- **Badge:** count of items due today or awaiting review.
- **Site adapters:** cleaner extraction for Gmail, Outlook web, Canvas, Google Classroom, and common order-confirmation layouts. Falls back to generic page text elsewhere.
- **Permissions:** `activeTab`, `scripting`, `storage`, `contextMenus`, `sidePanel`, `notifications`. No blanket host permissions, so access exists only when the user clicks.
- **Browsers:** Chrome and Edge first. Firefox via WebExtension port later.

### 4.3 Desktop app (Tauri), phase 2

A small tray app that adds what a browser can’t: a **global hotkey** that works in any app, a tray icon with today’s count, and native OS notifications even when the browser is closed. It shares the same API and UI components as the website.

### 4.4 Mobile

- **Now:** the website installed as a PWA on iPhone and Android for the Today feed and web push nudges.
- **Capture on mobile:** a personal forwarding email address and an iOS Shortcut that POSTs to the API (user-triggered, so no confirmation-prompt issue).
- **Later:** a native iOS app (Siri, Action Button, Share Sheet, widgets) once a Mac is available.

## 5. Item model

**Kinds:** `deadline`, `event`, `payment`, `return`, `renewal`, `followup`, `promise`, `errand`, `read_later`.

**Per item:** title, kind, due or start time, optional end time, location, amount (for payments), person (for follow-ups), notes, source link, confidence, status, nudge schedule.

**Status:** `proposed` (awaiting review), `open`, `snoozed`, `done`, `dismissed`.

## 6. Database (Supabase Postgres)

```sql
create table profiles (
  id uuid primary key references auth.users,
  timezone text not null default 'America/New_York',
  quiet_start time default '22:00',
  quiet_end time default '07:00',
  digest_enabled boolean default true,
  created_at timestamptz default now()
);

create table sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null default auth.uid(),
  type text check (type in ('extension','web','canvas_feed','email_forward','api','calendar')) not null,
  label text,
  config jsonb default '{}',
  last_synced_at timestamptz,
  created_at timestamptz default now()
);

create table captures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null default auth.uid(),
  source_id uuid references sources,
  source_url text,
  page_title text,
  excerpt text,            -- short excerpt only, not the full page
  content_hash text,       -- for dedupe
  created_at timestamptz default now()
);

create table people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null default auth.uid(),
  name text not null,
  last_contacted_at timestamptz,
  created_at timestamptz default now()
);

create table items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null default auth.uid(),
  capture_id uuid references captures on delete set null,
  person_id uuid references people on delete set null,
  kind text not null check (kind in ('deadline','event','payment','return','renewal','followup','promise','errand','read_later')),
  title text not null,
  due_at timestamptz,
  ends_at timestamptz,
  location text,
  amount_cents integer,
  notes text,
  source_url text,
  confidence real,
  status text not null default 'proposed' check (status in ('proposed','open','snoozed','done','dismissed')),
  dedupe_key text,
  created_at timestamptz default now(),
  unique (user_id, dedupe_key)
);

create table nudges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null default auth.uid(),
  item_id uuid references items on delete cascade not null,
  fire_at timestamptz not null,
  text text not null,
  channel text not null default 'push',
  sent_at timestamptz,
  acted_at timestamptz,
  action text check (action in ('done','snooze','dismiss'))
);

create table plan_blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null default auth.uid(),
  item_id uuid references items on delete cascade not null,
  starts_at timestamptz not null,
  minutes integer not null,
  status text default 'planned' check (status in ('planned','done','skipped'))
);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null default auth.uid(),
  endpoint text not null unique,
  keys jsonb not null,
  device_label text,
  created_at timestamptz default now()
);

create table api_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null default auth.uid(),
  token_hash text not null unique,
  label text,
  last_used_at timestamptz,
  created_at timestamptz default now()
);

create table corrections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null default auth.uid(),
  item_id uuid references items on delete cascade,
  field text not null,
  before text,
  after text,
  created_at timestamptz default now()
);
```

**RLS:** enabled on every table, with one policy each (`user_id = auth.uid()`). Webhook and cron code uses the service-role client server-side only.

## 7. Extraction pipeline

1. **Input types:** typed text, selected text, page text, email thread (via Gmail adapter), PDF text, image or screenshot (vision model), Canvas calendar feed (parsed iCal, no LLM needed).
2. **Pre-processing:** strip navigation and ads with a readability-style extractor, cap length, and pass the page title, URL, and the user’s timezone and current date.
3. **LLM call:** a structured-output prompt that returns an array of items matching a strict schema (validated with Zod). Low temperature. Fails closed: invalid JSON means no items, not guessed items.
4. **Confidence:** each item gets a score. Below a threshold the item is marked `proposed` with a needs-review tag. Above it, it’s still `proposed` but pre-checked for one-tap confirm.
5. **Dedupe and entity resolution:** `dedupe_key` is a hash of normalized title, kind, and date, plus the source URL. The same appointment found in an email and a calendar entry merges into one item.
6. **Date handling:** relative dates (“Friday”, “next week”) are resolved against the page’s date and the user’s timezone, and ambiguous ones are flagged for review. A deterministic parser such as chrono-node runs first, and the LLM handles whatever it can’t.
7. **Learning:** every edit a user makes is stored in `corrections`. Frequent corrections become few-shot examples in future prompts and a metric for extraction quality.
8. **Provider abstraction:** all model calls go through one `lib/llm` module so the provider can be swapped (free tier now, paid later) without touching product code.

## 8. Nudge engine

**Default lead times by kind:**

| Kind | Nudges |
| --- | --- |
| deadline | 3 days before, 1 day before, morning of |
| event | 1 day before, 2 hours before |
| payment | 3 days before, day of |
| return | 3 days before the window closes |
| renewal | 7 days before, 1 day before |
| followup / promise | per extracted timing (typically next day) |
| read\_later | one resurfacing nudge at a chosen time |

**Rules:**

- Respect quiet hours and timezone.
- Collapse multiple nudges due at once into one digest notification.
- Actions on every nudge: Done, Snooze (tonight / tomorrow / next week), Dismiss.
- Unacted nudges escalate once (a second reminder), then stop. No nagging loops.
- Channels: web push (website and installed PWA), extension notifications and badge, desktop app notifications, and a daily email digest.
- Delivery: a scheduler (Supabase `pg_cron` or Vercel cron) runs every minute, claims due nudges with `sent_at is null` using row locking, and sends. Idempotent, so retries never double-send.

## 9. Workload planner

- Each item can carry an effort estimate (user-set or model-suggested, always editable).
- The planner works backward from deadlines to propose a “start by” date and sessions (for example, 3 × 45 minutes), spread around the user’s existing events and a daily capacity setting.
- Output: a `/plan` view plus plan blocks on `/week`, exportable as an iCal feed that any calendar app can subscribe to.
- Recomputes when items change, with no silent rescheduling of blocks the user has moved.

## 10. Integrations

- **Canvas:** the student’s personal calendar feed link, polled on a schedule (zero-input baseline). Confirm per school that the feed is enabled.
- **Google Calendar:** one-way export first (iCal feed), two-way via OAuth later.
- **Gmail:** DOM adapter in the extension first (no OAuth, works on click). A server-side Gmail integration is a later, heavier step because Google’s sensitive-scope review applies.
- **Email forwarding:** a private per-user address that receives forwards and runs extraction.
- **API and Shortcuts:** `POST /api/capture` with a personal token, so an iOS Shortcut, script, or other app can send text.

## 11. Architecture

```
margin/ (monorepo, pnpm + Turborepo)
  apps/web          Next.js 15 (App Router), Tailwind, Supabase SSR
  apps/extension    WXT or Vite + CRXJS, TypeScript, Manifest V3
  apps/desktop      Tauri 2 (phase 2)
  packages/core     Zod schemas, item kinds, date utils, nudge rules, dedupe
  packages/llm      provider abstraction + extraction prompts
  packages/ui       shared components and tokens
```

- **Backend:** Supabase (Auth, Postgres, RLS, Storage) plus Next.js route handlers. Heavy or scheduled jobs run via `pg_cron` and Edge Functions.
- **Push:** the Web Push API with VAPID keys, via the `web-push` library.
- **Extension auth:** the extension opens the website’s login in a tab and receives a scoped token, so no passwords are handled in the extension.
- **Hosting:** Vercel for web, Chrome Web Store for the extension, and signed installers for the desktop app.
- **Observability:** error tracking, plus an extraction log (input type, latency, item count, edit rate) with no full page content stored.

## 12. Privacy and security

This matters more than usual because the product reads pages and many early users will be teens.

- **Capture only on click.** No background page reading.
- **Store the minimum:** extracted items, source URL, title, and a short excerpt. Not full page text.
- **Visible data controls:** per-item delete, export all, delete account (hard delete).
- **No selling or sharing data.** State it plainly on `/privacy`.
- **Model providers:** tell users that extracted text is sent to a model provider, and prefer providers that don’t train on API data. Free tiers may train on prompts, so use a paid, no-training tier before real users.
- **Security:** RLS on every table, token hashing, scoped API tokens, rate limits per user, and CSRF-safe extension auth.
- **Minors:** age-appropriate defaults, no ads, no behavioral tracking, and a short plain-language privacy page. Get proper guidance on children’s privacy law before promoting to younger students.
- **Store compliance:** a single clear purpose, a privacy policy, and least-privilege permissions for Chrome Web Store review.

## 13. Metrics

- **Activation:** first captured item confirmed within the first session.
- **Capture to confirm rate:** the share of proposed items users accept.
- **Edit rate by field:** the main extraction quality signal.
- **Nudge action rate:** the share of nudges answered with Done, Snooze, or Dismiss. The core value metric.
- **Weekly retention:** users who capture at least once a week.
- **Missed-deadline reports:** a one-tap “this saved me” or “this was wrong” on nudges.

## 14. Build order

1. **Foundation:** monorepo, Supabase schema and RLS, auth, shared `core` and `llm` packages (reuse Orbit’s extraction and notifications).
2. **Web core:** `/today`, `/inbox`, `/items`, item detail, quick-add, web push nudges.
3. **Extension v1:** popup, capture-this-page, context menu, shortcut, token auth.
4. **Canvas feed sync** and the iCal parser.
5. **Site adapters:** Gmail, Canvas, order confirmations.
6. **Planner and `/week`**, with iCal export.
7. **Settings, privacy page, data export, delete account**, then a closed test with classmates.
8. **Email forwarding, API tokens, iOS Shortcut.**
9. **Desktop app (Tauri):** global hotkey and tray.
10. **Later:** Gmail OAuth, two-way calendar sync, Firefox port, native iOS app.

## 15. Risks

- **Extraction trust.** One wrong auto-filed deadline erodes trust, so keep the confirm step and show confidence.
- **Capture habit.** If people don’t click, nothing happens. Canvas feed sync and forwarding reduce reliance on it.
- **“Another to-do app.”** Keep the Today screen small and make capture and nudging the product.
- **Free-tier model limits and training.** Plan the move to a paid, no-training tier before real users.
- **Extension review delays.** Submit early and keep permissions minimal.
- **Scope.** This is the full vision. Ship in the order above and test with real users at step 7.
