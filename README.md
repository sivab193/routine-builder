# Routine Builder

A little structure. A lot of room to be you.

A dark-first, private-by-default personal routine workspace. Workouts, meals, groceries, clothes, events, money and travel live around one daily rhythm. Custom trackers let you add your own fields and goals without changing code or relying on AI.

**Status: working local-first preview, not a production launch.** Web and native share domain rules, offline logs and optional cloud features. Native now includes collaboration controls, richer editors and opt-in home-screen widgets. See [native setup](docs/native.md) and [build status](docs/status.md) for exact coverage and acceptance limits.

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
- Workouts with 897 exercises, real/custom saved templates, previous sets, RPE/superset labels, progression, PR/history/volume charts, bodyweight, rest timer and plate calculator.
- 8,157 offline USDA foods, portion scaling, recipes/meal plans, water, pantry cadence and scaled ingredients to groceries.
- Wardrobe photos, dated outfits, idempotent wear logs and laundry thresholds.
- Timezone-aware events, countdown/count-up, recurrence and ZeroHour JSON import.
- USD/INR entries, goals/contributions, recurring bills/paydays and category budgets.
- Trips, vehicles, drives, fuel/efficiency, maintenance, itineraries and explicit expiring foreground check-ins.
- Daily/weekly goals, XP/badges, tracker charts and CSV export.
- Optional private per-record offline sync, durable outbox/conflicts, manual cloud backup, Google/Apple/email sign-in and hosted deletion.
- Connected scoped grocery editing, circle grants/discussion/nudges, opt-in challenges, explicit location audiences and public countdown profiles/OG cards.
- Local notification controls and deployable email/Expo push preparation/dispatch with quiet hours, dedupe and revocation checks.

## Connect Supabase

1. Create a Supabase project and apply all nine SQL migrations in `supabase/migrations/` in filename order. Alternatively link the Supabase CLI and run `supabase db push`.
2. Copy `apps/web/.env.example` to `apps/web/.env.local`; set the project URL and public anon key. For mobile use `apps/mobile/.env.example`.
3. Configure Auth redirect URLs for your web origin and `routine-builder://`; enable the email/Google/Apple providers you want.
4. Restart the app. Open your profile and request a sign-in link.
5. Settings has explicit snapshot backups and a separate opt-in Automatic record sync panel. Export before switching devices or resolving conflicts. Reset/import pauses sync first.
6. Circles supports invites, summary grants, workout feeds, discussion, nudges and opt-in challenges. Groceries can share a selected list with item-level editing. Location and public countdown publishing require separate explicit choices.

Enable `activity` in Supabase Realtime publication for live feed refresh; Refresh works without it. A module grant never exposes the complete workspace. Location recipients must be explicit, and expired check-ins are hidden by RLS.

Browser/mobile clients use only public anon keys and signed-in sessions. Server-only hosted deletion and delivery routes use a service-role key; never expose it through a public environment variable. See [deployment and operations](docs/deployment.md) for scheduler/provider setup and retention limits.

## Checks

```sh
pnpm typecheck
pnpm test
pnpm test:policies
pnpm test:e2e
pnpm build
pnpm --filter @routine/mobile exec expo export --platform android
pnpm --filter @routine/mobile exec expo export --platform ios
pnpm test:native-config
pnpm --filter @routine/mobile exec expo export --platform web --output-dir dist/web
pnpm test:native
```

Browser tests require `pnpm exec playwright install chromium`. SQL policy tests execute the actual migrations in PGlite with mocked Supabase `auth.uid()` and roles. They complement, rather than replace, a deployed two-account Supabase acceptance test.

For the standalone production offline check, build the app, start it on port 3002 (`pnpm --filter @routine/web start --port 3002`), then run `node scripts/test-offline.mjs`.

## Structure

```text
apps/web/               Next.js responsive web/PWA
apps/mobile/            Expo Router native preview
packages/core/          Pure routine, streak, timezone, tracker and validation rules
packages/api-client/    Supabase adapters, durable sync and delivery worker
packages/ui/            Shared design tokens
supabase/               SQL schema, RLS, circle RPCs and pgTAP tests
data/                   Licensed exercise/food snapshots and provenance manifests
tests/                  Desktop and phone-browser user flows
docs/                   Specification, architecture, status and remaining decisions
```

## Privacy and product boundaries

No AI integration, background location polling, geofencing, bank connection, analytics or advertising is included. Location is requested once after an explicit action. Area precision is rounded on device; label-only uses no GPS. Check-ins are private unless you explicitly select connected recipients, and access expires/revokes server-side.

SplitLLM is reserved as an external linking seam. No expense-splitting functionality is built.

Exercise metadata comes from [free-exercise-db](https://github.com/yuhonas/free-exercise-db), public-domain text under the Unlicense. No exercise images are bundled. [Data provenance](docs/data-sources.md).
