# Build status

Updated 2026-12-29. Implementation record, not a claim of deployed services.

## Implemented

| Area | Current behavior |
| --- | --- |
| Foundation | Responsive Next.js PWA, Expo native app, offline persistence, validated backups, shared deterministic rules; no AI dependency |
| Customization | User-defined number/text/yes-no tracker schemas, presets, daily goals, routine links, history; web charts and spreadsheet-safe CSV |
| Routine | Timezone/DST boundaries, rest days, required/optional blocks, snapshots, one-off tasks, automatic completion, daily/weekly modes, freezes/repair, XP and badges |
| Gym | 897 exercises; real Push/Pull/Leg prescriptions, custom saved templates, previous values, RPE/superset labels, PR/history/volume charts, progression, bodyweight, configurable web rest timer |
| Meals | 8,157 licensed USDA foods with portion scaling, manual macros/water, user recipes, dated plans, idempotent logging and scaled ingredients to groceries; web meal photos |
| Groceries | Local lists, checkout expense bridge, pantry cadence/restock; web connected shared lists with scoped editing, durable offline mutations and conflict choices |
| Wardrobe | Photos, dated outfits, idempotent wear history, laundry thresholds and cleaning |
| Finance | Separate USD/INR totals, expenses/income/savings, goals/contributions, anchored recurring bills/paydays and budgets |
| Travel | Trips, vehicles, drives/expense bridge, fuel/efficiency, maintenance, timezone-aware itinerary/countdown bridge; explicit one-shot foreground check-ins |
| Private sync | Optional per-record durable outbox, revisions/tombstones, retry receipts, separate grocery/tracker entries, conflict choices and sync log; web/native; local replacement pauses sync |
| Circles | Invites/join/leave, atomic grants, safe summaries, web comments/reactions/nudges, scoped groceries, opt-in challenges and explicit expiring check-in audiences |
| Publishing | Explicit username and individual countdown copies, public profile pages and OG cards; private events are never implicitly published |
| Notifications | Per-type preferences; web in-session alerts, Expo local scheduling/push registration, server preparation/claim/dispatch, quiet hours, dedupe, retry safety, receipts and revocation recheck |
| Accounts | Email/Google/Apple sign-in adapters, owner-only backups, authenticated hosted account deletion endpoint |

Native includes Today, gym logging, foods/water, local/shared groceries, tracker schema/history/CSV tools, future routine edits, prescriptions/RPE/supersets, persistent rest alerts, recipes/plans/pantry, meal/wardrobe photos, events, finance, travel, circle grants/invites/discussion/nudges, challenges, explicit location audiences, public publishing/unpublishing, module/pair streaks, preferences/unit conversion, file backups, private sync/conflicts and notification controls. Home-screen widgets provide opt-in Today/streak and a selected countdown on Android/iOS. See [native](native.md) for build and device limits.

## Verification

- 52 domain/API tests: offline retries, independent merges, same-record conflicts, safe local reset, delivery revocation, widget privacy/expiry, native editing/streak rules, corrupted-cache preservation, food scaling and CSV safety.
- 58 SQL assertions execute all nine migrations in PGlite: RLS, scoped access, revocation, CAS/idempotence, account-switch rejection, nudge caps, check-in audience replacement, public projections, complete profile removal and challenge privacy.
- 36 desktop/phone-browser cases: persistence, customization, screen widths, templates/RPE, recipe groceries, wear idempotence, recurring dates, food search and protected endpoints.
- Five native component smoke workflows render actual native components via React Native Web; native hosting/permissions remain separate tests.
- Workspace typechecks, production web build and Android/iOS Hermes exports are checked. Production offline reload is checked separately. Native Android/iOS compilation is covered by dedicated CI workflows; inspect their run results before claiming a native build passed.
- Generated native configuration inspected: no background location/service permissions or iOS location background mode.
- Native Android APK and unsigned iOS simulator app/extension compilation passed. Isolated Android emulator checks exercised app launch, both picker entries, Today widget rendering/redaction and tap navigation. iOS widget hosting and physical devices remain acceptance work.
- These do not replace physical-phone, hosted two-account, real email/push receipt or store-release tests. No paid services were provisioned.

## Remaining implementation and acceptance work

1. Physical Android/iOS acceptance for home-screen widget hosting/refresh, photo/document pickers, CSV sharing, permissions and native notification presentation; configure signing/App Groups for real devices.
2. Hosted two-account native collaboration testing, real notification delivery/receipt monitoring and store-release accessibility/polish. The native interfaces and server policies are implemented.
3. ARM production releases and iOS provisioning/store submission; simulator/debug artifacts are not production releases.
4. Web background push via VAPID/service worker. Browser alerts currently require the app open; Expo push/email need configured providers.
5. Authorized ZeroHour Firestore migration and old-domain redirects. Private JSON import and new public countdown pages exist; original service/data are unchanged.
6. Licence-reviewed Indian-food/recipe corpus ingestion. USDA and user recipes work; no INDB corpus is claimed.
7. Richer tracker field types, schema evolution and tracker-specific sharing.
8. Photo object storage, quotas and retention/cleanup automation. Current resized inline photos consume device/backup capacity.
9. Full extraction of the original web shell, accessibility/device acceptance and signed store releases.

## Hosted configuration

Supabase project/migrations; Auth providers/callbacks; hosting origin; server-only service-role key/cron secret; verified email sender and/or EAS credentials; scheduled preparation/dispatch; physical devices and tester accounts. See [deployment](deployment.md). No production secrets or personal logs belong in Git.
