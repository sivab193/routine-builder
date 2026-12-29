# Routine Builder

A little structure. A lot of room to be you.

A dark-first, private-by-default personal routine workspace. Workouts, meals, groceries, clothes, events, money and travel live around one daily rhythm. Custom trackers let you add your own fields and goals without changing code or relying on AI.

**Status: working local-first preview, not a production launch.** Web has the broadest feature coverage. Native Android/iOS source shares the same domain rules and supports a smaller set of flows. Cloud features require your own Supabase project. See [build status](docs/status.md) for exact coverage and remaining work.

![Today on desktop](docs/screenshots/today-desktop.png)

## Run locally

Requirements: Node.js 24+, pnpm 11.

```sh
pnpm install
pnpm dev
```

Open [localhost:3000](http://localhost:3000). No account or API key is required for the local workspace. Personal logs are stored in this browser. Use Settings → Export all data for a backup. Import validates the complete document before replacing local data.

```sh
pnpm mobile
```

Use an Expo development build for Android/iOS. `apps/mobile/eas.json` includes a preview APK profile. This repository does not contain a signed APK or store release.

## What works

- Today checklist, daily progress, custom one-off blocks, weekly routines and rest days.
- Editable routine blocks; historical snapshots remain unchanged by template edits.
- Custom trackers with numeric, text and yes/no fields, daily goals and routine links. Presets for sleep, reading, mood and medication; no AI calls.
- Workout logging with 897 searchable exercises, custom exercises, set completion, warm-ups, previous set values, history, volume, estimated 1RM, web rest timer and plate calculator.
- Meal/macronutrient entry, daily targets, water logging, grocery lists and check-offs.
- Wardrobe inventory, outfit selection and basic wear/laundry controls.
- Timezone-aware events, countdown/count-up, recurrence and ZeroHour JSON import.
- USD/INR expense/income/savings entries, separate monthly totals and savings goals.
- Trips, vehicles, manual drives, associated transport expense and explicit expiring location check-ins.
- Optional configured-account features: email sign-in, private manual cloud backup with revision checks, circle invites, scoped summary grants, immediate revocation and workout-summary feed.

## Connect Supabase

1. Create a Supabase project and apply both SQL migrations in `supabase/migrations/` in filename order. Alternatively link the Supabase CLI and run `supabase db push`.
2. Copy `apps/web/.env.example` to `apps/web/.env.local`; set the project URL and public anon key. For mobile use `apps/mobile/.env.example`.
3. Configure Auth redirect URLs for your web origin and `routine-builder://`. Email sign-in is wired. Google/Apple provider setup and UI are future work.
4. Restart the app. Open your profile and request a sign-in link.
5. Use Settings → Save to cloud / Restore from cloud. These are explicit snapshots, not background sync. Export local data before resolving a multi-device conflict.
6. Circles → Connected circles supports server-backed creation, invite codes, joins, summary grants and publishing your latest workout summary. Local circle drafts are separate and never uploaded automatically.

Enable `activity` in Supabase Realtime publication for live feed refresh; Refresh works without it. A module grant never exposes the complete workspace. Location recipients must be explicit, and expired check-ins are hidden by RLS.

Never put a service-role key in a web or mobile environment. The app needs only the public anon key plus signed-in sessions.

## Checks

```sh
pnpm typecheck
pnpm test
pnpm test:policies
pnpm test:e2e
pnpm build
pnpm --filter @routine/mobile exec expo export --platform android
```

Browser tests require `pnpm exec playwright install chromium`. SQL policy tests execute the actual migrations in PGlite with mocked Supabase `auth.uid()` and roles. They complement, rather than replace, a deployed two-account Supabase acceptance test.

For the standalone production offline check, build the app, start it on port 3002 (`pnpm --filter @routine/web start --port 3002`), then run `node scripts/test-offline.mjs`.

## Structure

```text
apps/web/               Next.js responsive web/PWA
apps/mobile/            Expo Router native preview
packages/core/          Pure routine, streak, timezone, tracker and validation rules
packages/api-client/    Supabase client and conflict helper
packages/ui/            Shared design tokens
supabase/               SQL schema, RLS, circle RPCs and pgTAP tests
data/exercises/         Licensed metadata snapshot, manifest, checksum and licence
tests/                  Desktop and phone-browser user flows
docs/                   Specification, architecture, status and remaining decisions
```

## Privacy and product boundaries

No AI integration, background location polling, geofencing, bank connection, analytics or advertising is included. Location is requested once after an explicit Update location submission. Area precision is rounded on device before storing; label-only uses no GPS. Check-ins are private in this preview; the backend has explicit per-recipient audience rules.

SplitLLM is reserved as an external linking seam. No expense-splitting functionality is built.

Exercise metadata comes from [free-exercise-db](https://github.com/yuhonas/free-exercise-db), public-domain text under the Unlicense. No exercise images are bundled. [Data provenance](docs/data-sources.md).
