# Build status

Updated 2026-12-29. This records implementation, not promises of deployed services.

## Implemented and locally exercised

| Area | Current behavior |
| --- | --- |
| Web | Responsive dark-first workspace, Today, routine editor, module screens, settings, PWA manifest and cached shell |
| Customization | User-defined trackers; numeric/text/yes-no fields; edit fields; presets; daily goals; optional routine links; local entry history |
| Routine engine | Local-day boundaries, DST, rest days, required/optional blocks, manual check-off, automatic module completion, historical snapshots, one-off blocks |
| Streaks | Consecutive active-day count, earned capped freezes, missed-day settlement, bounded monthly repair, weekly review |
| Gym | Metadata catalogue, search, custom exercise, set logging, warm-up flag, web rest timer, history, volume, estimated 1RM, plate calculator, unit conversion |
| Meals | Manual macros, meal types, daily targets, water |
| Groceries | Multiple local lists, quantities/categories, check-offs, checkout and linked expense entry |
| Wardrobe | Inventory metadata, simple outfit selection, wear counter, laundry flag |
| Events | Countdown/up, explicit IANA timezone entry, yearly/monthly/weekly recurrence, stored reminder offsets, explicit ZeroHour JSON import |
| Finance | Manual expenses/income/savings, USD/INR separation, monthly totals, goals and contributions |
| Travel | Trips, vehicles, manual drive logs, transport cost bridge, one-shot precise/rounded/label-only check-ins and expiry |
| Supabase | Migrations, owner-only snapshots, revision-checked backup RPC, circle invites/join/leave, grants, safe feed summaries, explicit location audiences |
| Configured cloud UI | Email link sign-in, manual save/restore with conflict checks, connected circles, summary grants, workout-summary publication |
| Native | Today checklist, gym logging, meals/water, groceries, custom tracker entry/creation, custom routine blocks, email deep-link sign-in and manual backup |
| Trust features | Validated JSON backup/import, local deletion, failed-load preservation, cross-tab overwrite pause, native text-backup sharing, attribution |

## Verification

Latest local result: 23 shared-rule tests, 24 SQL behavior assertions and 24 browser cases passed. All five workspace typechecks passed. The production web build and Android Hermes export succeeded. A separate production-browser check passed an offline reload with retained water logging and navigation.

- Pure shared rules tested with Node's test runner: dates, DST, snapshots, rest days, freezes, repair, permission predicates, currencies, tracker goals, validation, unit conversion and migration.
- PGlite executes production SQL migrations and checks real RLS behavior, including summary/full separation, feed filtering, revocation, private snapshots, stale revision rejection and check-in expiry.
- Playwright exercises logging and persistence, customization, routine history, all screen widths, workouts, finance and event timezones on desktop and Pixel-sized browser viewports.
- Next.js production build and Expo Android JavaScript/Hermes export are validated separately from typechecking.
- No physical-phone, two-account hosted Supabase, real email-delivery, APNs/FCM or store-release acceptance test has run.

## Still needed before this matches the full specification

These are actual remaining features, not all credential blockers:

1. Full native parity for wardrobe, finance, events, travel, circles, rich routine editing and notification controls.
2. Background-safe per-record offline sync, item-level conflict merge and a sync-log screen. Current cloud backup is explicit full-workspace compare-and-swap.
3. Real-time shared grocery editing; scopes are modeled, but collaborator edits are intentionally not enabled by a broad SQL UPDATE policy.
4. Production notification scheduling/dispatch, quiet-hours enforcement at delivery, dedupe/retries, mobile push tokens, web VAPID and email provider. Stored reminder offsets are not deliveries.
5. Workout templates with actual saved exercise prescriptions, supersets, RPE UI, PR boards/graphs, progression, bodyweight logging and customizable rest times. Existing Push/Pull/Leg labels start empty sessions.
6. Meal plans/recipes/photo uploads, licensed USDA/Indian-food ingestion, pantry staples and recurring restock logic.
7. Wardrobe photos, tomorrow outfit planning, idempotent wear logs and richer laundry rules.
8. Fixed/recurring finance entries and budgets; fuel/maintenance logs and itinerary item editing.
9. ZeroHour authenticated Firestore migration, profile URLs/redirects, public countdown pages and OG cards. Existing ZeroHour data/site remain unchanged.
10. Per-type notification settings, Google/Apple sign-in UI, hosted account deletion, storage retention policy and production operational checks.
11. Weekly-goal streak mode, module/pair streaks, XP, badges UI, challenges/reactions/nudges and widgets.
12. Complete modular extraction of the initial web workspace component as module workflows grow.

## Credentials/configuration needed later

- Supabase project URL/public key, selected project for migration, provider configuration and callback origins.
- Product domain and hosting connection.
- Email sender/provider, push credentials and notification delivery choices.
- Expo/EAS account, signing credentials, Android package/store account and physical-device testing.
- Authorized ZeroHour data export or Firebase access, and the URL/domain strategy.
- First testers and which modules they want enabled.

No paid resources or production services were provisioned.
