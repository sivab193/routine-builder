# Routine Builder — Detailed Build Plan (Codex Handoff)

Prepared: 2026-12-28
Owner: Sivaganesh Balaganesh
Status: Plan only. Nothing in this document is built yet. Decisions marked **DECIDED** come from the owner; decisions marked **RECOMMENDED** are defaults Codex should follow unless the owner overrides; **OPEN** items need an owner answer but must not block Phase 0–1.

---

## 1. What this is

**Routine Builder** is one app that merges several of the owner's existing app ideas into a single daily-life system:

1. **Gym tracking** (Hevy-style): workouts, exercises, sets/reps/weight, routines/templates, PRs, history.
2. **Meals + diet tracking**: what you ate, when, calories/macros against a daily target.
3. **Groceries**: shopping lists, pantry staples, restock reminders. Shared lists for a household/circle.
4. **Clothing / wardrobe**: what you own, outfit planning, laundry/wear tracking.
5. **ZeroHour (existing app, integrated)**: event countdowns/count-ups with timezone support — birthdays, anniversaries, trips, releases — with reminders across channels and a countdown page.
6. **Later (explicitly NOT in v1): SplitLLM** expense splitting, integrated as another module. Design seams for it now; build nothing for it now.

The unifying layer is the **Routine**: a user builds their daily/weekly routine out of blocks drawn from any module (gym session, meals, grocery run, outfit pick, event prep…). Completing the day's routine earns a **streak**, Duolingo/Snapchat-style. Missed days break it, with humane repair mechanics (see §6).

The social layer is **Circles**: friends/family groups where members share *specific slices* of their data — e.g. a gym circle sees each other's workouts and can nudge/remind — under **granular, per-module, per-circle permissions**. Nobody gets bulk access to everything. Sharing is opt-in, scoped, and revocable (**DECIDED**, this is a core principle, not a setting buried in a menu).

Platforms (**DECIDED**): web app + mobile app, like the owner's other projects, sharing one backend and as much code as practical.

### 1.1 Existing assets to reuse

- **ZeroHour** — github.com/sivab193/zerohour (public). Next.js 16, React 19, Tailwind, Firebase (Firestore + Google Auth), PWA, date-fns-tz. Features today: countdown/count-up with real-time updates, smart timezone handling, event categories/tags, custom display formats (Days/Hrs/Min/Sec, Weeks, Months, Total Days), public profiles at `/username` with OG image cards, platform stats. Firestore collections: `events`, `users`, `stats/counters`. **It has no reminder/notification system today** — that is new work in this plan (§8).
- **SplitLLM** — splitllm.com; backend FastAPI (splitllmbill/backend), Flutter app (splitllmbill/flutter-app). **Out of scope for v1**; only reserve integration seams (§11).
- Owner's other stacks for reference: MediaVerse (Android native + web), CloudClip (Expo/React Native + Cloudflare), LyricVault (Android native). Routine Builder should feel like family: same account identity where possible, similar design language (dark-first, clean cards).

### 1.2 Product principles

1. **One routine, many modules.** The home screen is *today's routine*, not a grid of mini-apps. Modules feed the routine; the routine is the product.
2. **Private by default, shared by slice.** Every share is an explicit grant: this circle, this module, this level (view / nudge / edit). Revoking is one tap and takes effect immediately.
3. **Streaks motivate, never punish.** Grace windows, freeze days, and repair exist from day one. No dark patterns, no guilt notifications.
4. **Fast logging or it dies.** Every daily action (finish workout set, log meal, check grocery item) must be ≤3 taps from home. If logging is slower than Notes app, the module fails.
5. **Offline-first mobile.** Gym basements and grocery stores have bad signal. Mobile must work fully offline and sync later.
6. **Timezone-correct everywhere.** ZeroHour already solved event timezones; routine days, streaks, and reminders must use the user's local day boundary, correctly across travel.

---

## 2. Core concepts (domain model in plain words)

- **User**: account, profile, timezone, units (kg/lb, km/mi), notification preferences.
- **Module**: a life area — Gym, Meals, Groceries, Wardrobe, Events (ZeroHour). Modules can be enabled/disabled per user. Disabled modules disappear from routine builder and sharing UI.
- **Routine**: a named, repeating schedule (e.g. "Weekday Routine", "Gym Days", "Sunday Reset"). A routine is a set of **Routine Blocks** placed on days/times.
- **Routine Block**: one scheduled item: module + action + target + time window. Examples: "Gym: Push Day, 6–7:30 PM", "Meals: log 3 meals, protein ≥ 140 g", "Groceries: weekly list done by Saturday", "Wardrobe: pick tomorrow's outfit by 10 PM", "Events: check countdowns / prep for Mom's birthday".
- **Day Instance**: a concrete date's generated checklist from routines. Each block instance is `pending / done / skipped / missed`. A day is **complete** when all *required* blocks are done (optional blocks never break a streak).
- **Streak**: consecutive complete days, with freeze/repair rules (§6).
- **Circle**: a named group (family, gym buddies, roommates). Members have roles (owner/admin/member). A circle by itself grants **nothing**; access comes from **Share Grants**.
- **Share Grant**: (owner → circle or person, module, level, optional scope filter). Levels: `view` (see activity), `nudge` (view + send reminders/reactions), `edit` (collaborate, e.g. shared grocery list). Example: "Gym circle: view workouts + nudge. Family: view events + edit grocery list. Nobody: meals."
- **Activity Feed (per circle)**: only events from modules granted to that circle. "Shuk finished Push Day 💪", "Mom's birthday in 3 days 🎂". Reactions (like/emoji) and nudges live here.
- **Event (ZeroHour)**: countdown/count-up item with timezone, category, visibility (private / circle / public profile), reminder rules.

---

## 3. Modules in detail

### 3.1 Gym (Hevy-style) — build first, deepest module

- Exercise library: built-in catalogue (name, muscle group, equipment, instructions) + custom exercises. Search + filter by muscle/equipment.
- Workout logging: start empty or from template; add exercises; sets with weight/reps/RPE; warm-up vs working sets; rest timer (auto-start, adjustable, notification on finish); supersets; notes per exercise; finish → summary (duration, volume, PRs hit).
- Templates/routines: save workout as template ("Push Day"), schedule templates into Routine Blocks; progression suggestions (last time's numbers pre-filled, +2.5 kg hint when all sets hit top of rep range).
- History & stats: calendar of workouts, per-exercise history graph (top set, volume), PR board (1RM estimate), weekly volume by muscle group, bodyweight log + graph.
- Plate calculator and unit toggle (kg/lb) — small, beloved details.
- Circle sharing: finished workouts appear in circle feed (if granted); live "currently training" presence optional; comments/reactions; "train together" — see who in the circle is at the gym now, join their session view.
- Later: Health Connect (Android) / Apple Health sync, watch companion, AI form check. Not v1.

### 3.2 Meals + Diet

- Meal log: breakfast/lunch/dinner/snacks, free-text + structured entries (food, quantity), photo attach optional.
- Nutrition: calories + protein/carbs/fat per entry (manual or from a small built-in food database + barcode scan on mobile later); daily targets (calories, protein) set by user; progress rings on home.
- Diet plans: optional weekly meal plan template that pre-fills expected meals; routine block checks "logged all planned meals" or "hit protein target".
- Water intake quick-add (glasses/ml) — cheap to build, high daily use.
- Sharing: off by default; if granted, circle sees only "hit protein goal today ✅" style summaries, not full food diary, unless user explicitly grants full view. (Granularity inside a module: `summary` vs `full`.)

### 3.3 Groceries

- Lists: multiple lists (Weekly, Costco, Indian Store…), items with quantity/unit, check-off while shopping, reorder by store aisle/category.
- Staples: recurring items with restock cadence ("milk every 4 days") that auto-add when due; "running low" quick flag from pantry view.
- Pantry (light): track staples on hand; low-stock feeds the list. Keep this shallow in v1 — a list app people actually open beats an inventory system they abandon.
- Shared lists: circle with `edit` grant on Groceries collaborates in real time (roommates/family). Checked items show who checked them.
- Link to Meals: meal plan ingredients → "add missing to grocery list" (Phase 3 nicety, design data for it now).

### 3.4 Clothing / Wardrobe

- Wardrobe inventory: items with photo, category (top/bottom/shoes/outerwear/accessory), color, season, last worn date, wear count.
- Outfit planner: pick tomorrow's outfit (routine block, evening), log what you actually wore (one tap from planned outfit), weather-aware suggestion later.
- Laundry logic: items worn X times or flagged → laundry list; "clean clothes for gym tomorrow?" check inside gym-day routine.
- Sharing: normally private; optional outfit-of-the-day post to a circle. Keep minimal in v1: inventory + outfit pick + wear log.

### 3.5 Events — ZeroHour integrated

- Port ZeroHour's core: events with timezone-correct countdown/count-up, categories (Birthday, Anniversary, Trip, Movie, Exam, Custom), display formats, public profile page `/username` with OG cards for public events.
- **Recurring events** (new): birthdays/anniversaries repeat yearly (with "turning 27" age display), monthly/weekly repeats; next occurrence auto-computed.
- **People-linked events**: attach an event to a person (circle member or contact) — "Dad's birthday" knows who Dad is; circle members who were granted Events see it and get reminded too.
- **Reminders (new, core ask)**: per-event reminder rules (e.g. 7 days, 1 day, morning-of), delivered across channels (§8): push, email, and later WhatsApp/Telegram. Reminder includes countdown context ("Mom's birthday in 3 days — gift sorted?").
- Countdown page: a dedicated screen (web + mobile) of upcoming events sorted by soonest, big readable countdowns — the ZeroHour home experience, inside Routine Builder.
- Routine integration: events can spawn routine blocks ("Buy gift", "Book restaurant") N days before; day-of event appears on today's routine automatically.
- Migration: import existing ZeroHour events for users who sign in with the same Google account; keep zerohour public profile URLs working or redirect them (**OPEN**: domain/URL strategy, §13).

### 3.6 Suggested additions (owner asked for ideas — pick, don't bloat)

Worth adding, in rough priority order:

1. **Sleep block**: target bedtime/wake time as routine blocks; streak counts it; simple log (no wearable needed). Owner personally tracks sleep — dogfood win.
2. **Streak freeze + repair** (§6) — not optional, streaks without mercy get deleted.
3. **Weekly review**: Sunday summary card — workouts done, protein hit rate, streak status, upcoming events, grocery spend later. Shareable to circles.
4. **Challenges**: circle challenges ("30 workouts in 60 days", "protein goal 20/30 days") with leaderboard. This is the retention engine for circles.
5. **Nudges with manners**: one-tap nudge, rate-limited (max 1/person/day/module), quiet hours respected.
6. **Templates gallery**: starter routines ("Student Week", "Push/Pull/Legs + Meals", "Family Household") so day-one setup is 2 minutes, not 20.
7. **Widgets**: home-screen widget (today's routine progress + streak flame; next event countdown). Mobile Phase 3.
8. **AI quick-log** (later): photo of meal → estimated macros; voice log ("bench 60 for 8") in gym. Design entry APIs so this bolts on.
9. **Export**: CSV/JSON export of all personal data. Trust feature, cheap.

Explicitly **not** v1: SplitLLM module, AI coaching plans, social discovery/public feed, marketplace, wearables beyond health sync.


---

## 4. Routine engine semantics (get this right; everything hangs on it)

- **Day boundary**: user's local timezone, day rolls at 4:00 AM local (**RECOMMENDED** — night-owl friendly; make it a setting, default 4 AM). All streak math uses this boundary. Travel: day boundary follows device timezone; a day already completed stays completed.
- **Generation**: Day Instances are generated lazily on first open of that day (and by a nightly job for notifications), from active routines + one-off blocks + event-spawned blocks. Editing a routine affects future days only, never rewrites history.
- **Completion rules per block type**:
  - Gym block: done when a workout is finished that day (any workout, or the scheduled template if `strict` is on — default: any workout counts).
  - Meals block: done when N meals logged OR protein/calorie target hit, per block config.
  - Groceries block: done when list is checked out (all items checked or list marked done).
  - Wardrobe block: done when outfit picked/logged.
  - Events block: done when acknowledged (viewed) or its spawned task checked.
  - Custom block: manual checkbox ("Read 20 min", "Call home") — **custom blocks are essential**; routine builder must not be limited to built-in modules.
- **Required vs optional**: required blocks gate day completion; optional blocks give bonus points. Rest days are first-class: a routine can mark days as rest, and rest days **preserve** streaks (gym streaks must survive rest days or users will overtrain for a flame icon).
- **Partial credit**: day completion % shown; streak requires 100% of required. Weekly goal alternative: "5 of 7 days" mode for people who hate daily streaks (**RECOMMENDED** to offer both).

## 5. Circles & granular sharing (core differentiator)

- Create circle → invite by link/code/username. Roles: owner, admin, member. Leaving/removing instantly revokes all grants involving that circle.
- **Share Grant** fields: `grantor`, `grantee` (circle or single user), `module`, `level` (view/nudge/edit), `detail` (summary/full, where module supports it), `created_at`, `revoked_at`.
- Default grants on circle creation: **none**. Onboarding suggests sensible presets ("Gym buddies: Gym view+nudge", "Family: Events view, Groceries edit") but user confirms each.
- Enforcement: server-side on every read. Client hiding is not security. Every feed/activity query must join through active grants. Write tests that prove a non-granted module never leaks into a circle feed, search, or notification.
- Activity feed per circle + combined "Circles" tab. Reactions and comments on activity items. Nudges from feed or member profile.
- Member profile inside a circle shows only granted modules' summaries ("3 workouts this week", "next event: Mom's birthday in 3 days").
- Privacy copy in UI must say exactly what will be shared before confirming: "Gym Circle will see your finished workouts, PRs, and weekly volume. They will not see meals, groceries, wardrobe, or events."

## 6. Streaks & gamification

- **Day streak** (routine completion), **module streaks** (gym days per week, protein days), **circle streaks** (Snapchat-style: consecutive days both/all members completed — for pairs and small circles).
- **Freeze**: earn 1 freeze per 7-day streak milestone, bank max 3; auto-applies to a missed day with notification ("Freeze used, streak safe at 23 🔥").
- **Repair**: within 48 h of a break, complete a repair task (finish today's routine + one bonus block) to restore. Once per month free.
- **Milestones**: 7/30/100/365-day badges; shareable streak card image (ZeroHour OG-card tech reused).
- **Points/XP**: optional blocks and challenges give points; levels are cosmetic. No pay-to-repair, ever.
- Notifications for streak risk: one evening reminder if required blocks remain ("2 blocks left to keep your 23-day streak"), respecting quiet hours. Never more than one.

## 7. Notifications & reminders

Channels, phased: **push** (mobile FCM/APNs + web push) and **email** in v1; **WhatsApp/Telegram** in Phase 3 (owner already runs Telegram bot infra — reuse patterns, not code, unless convenient).

Notification types:
1. Routine block reminders (per-block time, e.g. "Gym in 30 min").
2. Streak-at-risk evening nudge (max 1/day).
3. Event reminders (ZeroHour rules: 7d/1d/morning-of/custom) — to owner and to circle members granted Events for that event.
4. Circle activity: workout finished, challenge updates, nudges received. Batched/digested by default (instant only for nudges and event day-of).
5. Grocery: shared list updated, staples due.
6. Rest timer finish (local notification, mobile).

Rules: per-type toggles, quiet hours, timezone-correct scheduling, deduplication (never send the same reminder twice across channels unless user opts in), deep links into the exact screen.

## 8. Tech stack (**RECOMMENDED** — Codex: follow unless owner overrides)

Goal: one codebase family, web + mobile, realtime where it matters (shared grocery list, circle feed), offline-first mobile, granular permissions enforced server-side.

- **Monorepo**: Turborepo + pnpm workspaces.
  - `apps/web` — Next.js (App Router), React, Tailwind. (ZeroHour is already Next.js; its countdown/profile code ports here.)
  - `apps/mobile` — Expo (React Native) + Expo Router. (Owner has Expo experience from CloudClip.) EAS builds for Android/iOS.
  - `packages/core` — shared TypeScript domain logic: routine engine, streak math, timezone/day-boundary, types, validation (zod). **All streak/routine rules live here, unit-tested, used by web, mobile, and server.**
  - `packages/ui` — shared design tokens/components where practical (web/mobile divergence is fine; tokens must match).
  - `packages/api-client` — typed client for the backend.
- **Backend**: Supabase (**RECOMMENDED** over Firebase for this app): Postgres with Row Level Security maps directly onto Share Grants; Auth (Google + email + Apple); Realtime for grocery lists/feed; Storage for photos (meals, wardrobe); Edge Functions/cron for reminder dispatch and nightly day generation. ZeroHour data migrates from Firestore (§10).
  - Alternative if owner prefers Firebase continuity: Firestore + security rules can express grants, but relational queries (feed across grants, streak stats, challenges) get painful. If Firebase is chosen, add a small API layer (Cloud Functions) for feed/stats. **OPEN** — owner to confirm, default Supabase.
- **Push**: Expo Notifications (FCM/APNs) + web push (VAPID).
- **Email**: Resend or Supabase Auth email + transactional provider.
- **Analytics/crash**: PostHog + Sentry (free tiers), privacy-respecting defaults.
- **Hosting**: Vercel (web), Supabase (backend), EAS (mobile builds), Cloudflare DNS. Domain **OPEN** (suggest routine.siv19.dev for beta; product name/domain later).

### Repo layout

```
routine-builder/
  apps/web/            Next.js app (incl. public profiles /[username], countdown pages)
  apps/mobile/         Expo app
  packages/core/       domain logic + tests (routine engine, streaks, permissions)
  packages/ui/         tokens + shared components
  packages/api-client/ typed Supabase/API client
  supabase/            migrations, RLS policies, seed data (exercise library, foods)
  docs/                this plan, ADRs, API notes
```

## 9. Data model (Postgres sketch — Codex refines, keeps names)

Core: `users(id, username unique, display_name, avatar_url, timezone, units, day_rollover_hour, created_at)`, `user_modules(user_id, module, enabled)`.

Routines: `routines(id, user_id, name, active)`, `routine_blocks(id, routine_id, module, kind, title, days_of_week[], time_start, time_end, required, config jsonb)`, `day_instances(id, user_id, date, status, completion_pct, streak_counted)`, `block_instances(id, day_instance_id, routine_block_id nullable, module, title, status, completed_at, source_ref)`.

Streaks: `streaks(user_id, kind, current, longest, freezes_banked, last_completed_date)`, `streak_events(id, user_id, kind, date, event_type[complete|freeze|repair|break])`.

Circles/sharing: `circles(id, name, owner_id, invite_code)`, `circle_members(circle_id, user_id, role, joined_at)`, `share_grants(id, grantor_id, grantee_circle_id nullable, grantee_user_id nullable, module, level, detail, revoked_at)`, `activity_items(id, actor_id, module, type, payload jsonb, created_at)`, `activity_reactions(activity_id, user_id, emoji)`, `nudges(id, from_id, to_id, module, created_at)`.

Gym: `exercises(id, name, muscle_group, equipment, is_custom, owner_id nullable)`, `workout_templates(id, user_id, name)`, `template_exercises(...)`, `workouts(id, user_id, template_id nullable, started_at, finished_at, notes)`, `workout_sets(id, workout_id, exercise_id, set_index, weight_kg, reps, rpe, is_warmup)`, `bodyweight_logs(user_id, date, weight_kg)`.

Meals: `foods(id, name, kcal, protein, carbs, fat, per_unit, barcode nullable)`, `meal_logs(id, user_id, date, meal_type, food_id nullable, custom_name, quantity, kcal, protein, carbs, fat, photo_url)`, `nutrition_targets(user_id, kcal, protein)`, `water_logs(user_id, date, ml)`.

Groceries: `grocery_lists(id, owner_id, circle_id nullable, name)`, `grocery_items(id, list_id, name, quantity, unit, category, checked, checked_by, added_by)`, `staples(id, user_id, name, cadence_days, last_bought_at)`.

Wardrobe: `wardrobe_items(id, user_id, name, category, color, season, photo_url, wear_count, last_worn_at, in_laundry)`, `outfits(id, user_id, date, item_ids[], planned_or_worn)`.

Events (ZeroHour): `events(id, user_id, title, category, starts_at timestamptz, timezone, recurrence jsonb nullable, person_name nullable, person_user_id nullable, visibility[private|circle|public], display_format, countdown_direction)`, `event_reminders(id, event_id, offset_minutes, channels[])`, `reminder_dispatches(id, event_id, user_id, channel, scheduled_for, sent_at)` (dedupe ledger).

Notifications: `devices(id, user_id, platform, push_token)`, `notification_prefs(user_id, type, channels[], quiet_start, quiet_end)`.

Later/SplitLLM seam: `external_links(user_id, provider, external_user_id)` — reserve only.

RLS principle: a row is readable by its owner, or by a user holding an active Share Grant covering (owner, module, level≥view), or if explicitly public (events with visibility=public). Encode once as a Postgres function `can_view(owner_id, module)` and reuse in every policy. **This function is the security heart of the app — test it exhaustively.**

## 10. ZeroHour integration & migration

1. Port countdown UI/components from zerohour repo into `apps/web` (events module) and reimplement natively in mobile with shared `packages/core` time logic.
2. Migrate Firestore `events`/`users` → Postgres `events`/`users`; preserve usernames and public profile slugs; 301-redirect old ZeroHour URLs to new profile pages (**OPEN**: keep zerohour domain alive as redirect).
3. New in integration: recurrence, people-linked events, reminders + dispatch ledger, circle visibility, routine-block spawning.
4. Public countdown pages must stay fast and OG-card-rich (shareability is ZeroHour's growth loop).

## 11. SplitLLM seam (later, design-only now)

- Reserve `expenses` as a future module key in module enum, grants, and routine blocks ("Settle up Sunday").
- Account linking table (`external_links`) and a documented API contract expectation: SplitLLM exposes groups/balances; Routine Builder renders summaries + activity items ("Dinner split settled ✅") under the same grant system.
- **Build none of it in v1.** No SplitLLM code changes in this project.

## 12. Screens (both platforms, mobile-first design)

- **Today** (home): date, streak flame + count, today's blocks checklist grouped by time, progress ring, quick-log buttons (workout, meal, water), next event countdown card, circle activity preview.
- **Routine Builder**: week grid editor, add block (module picker → config), templates gallery, required/optional toggles, rest days.
- **Gym**: start workout, active workout (sets grid, rest timer), templates, history calendar, exercise detail + graphs, PR board.
- **Meals**: day view with rings, add meal (search/recent/custom/photo), targets settings, water.
- **Groceries**: lists, list detail (check-off mode), staples, shared-list presence.
- **Wardrobe**: grid of items, outfit planner (tomorrow), laundry list.
- **Events**: countdown list, event detail (big countdown, reminders, sharing), public profile preview, add event (timezone picker is ZeroHour-grade).
- **Circles**: circle list, circle feed, members, **sharing matrix screen** (modules × circles grid of grants — the trust centerpiece; make it beautiful and plain-language), challenges.
- **Profile/Settings**: modules on/off, notifications, quiet hours, units, timezone, export data, account.

Design: dark-first, one accent per module (Gym orange, Meals green, Groceries teal, Wardrobe violet, Events blue), streak flame as the emotional center. Match owner's existing app family feel.

## 13. Build phases (Codex: ship in this order; each phase demoable)

**Phase 0 — Foundation (week 1)**
Monorepo, Supabase project, auth (Google/email), user profile + timezone/units, module toggles, `packages/core` skeleton with day-boundary + streak math + tests, RLS + `can_view` function + permission tests, CI (lint/typecheck/test), web + mobile shells with navigation and Today screen reading real (empty) data.
*Done when*: sign in on web and mobile, same account, Today renders, permission tests pass.

**Phase 1 — Routine core + Gym (weeks 2–3)**
Routine builder (blocks incl. custom), day instance generation, completion + streaks with freeze, exercise library seed (~150 exercises), workout logging (sets, rest timer), templates, history. Today screen fully live.
*Done when*: owner logs a real Push Day on mobile offline, syncs, streak increments, rest day preserves streak.

**Phase 2 — Circles + sharing + feed (week 4)**
Circles, invites, share grants + sharing matrix UI, activity feed (gym events first), reactions, nudges, push notifications (nudges, streak-at-risk, block reminders).
*Done when*: two accounts in a gym circle see each other's workouts; revoking the grant hides history immediately; non-granted modules provably absent (tests + manual check).

**Phase 3 — Meals, Groceries, Wardrobe (weeks 5–6)**
Meal log + targets + water; grocery lists + staples + shared list realtime; wardrobe inventory + outfit planner + laundry. Each module wires into routine blocks, streaks, grants, feed summaries.
*Done when*: a full sample day (gym + 3 meals + grocery list + outfit) completes a routine and extends the streak.

**Phase 4 — ZeroHour integration (week 7)**
Events module: countdowns, timezones, categories, recurrence, people-linked events, public profiles + OG cards, reminders (push/email) with dispatch ledger, ZeroHour data migration + redirects, event-spawned routine blocks.
*Done when*: owner's real ZeroHour events appear, a birthday reminder fires correctly across timezones, public profile link unfurls with OG card.

**Phase 5 — Polish + challenges + launch prep (week 8)**
Challenges + leaderboards, weekly review, templates gallery, streak share cards, widgets (mobile), export, onboarding flow, store listings (Play first), beta invites to family/gym circle.
*Done when*: 5+ real users (owner + family/friends) complete a full week; crash-free; Play internal track live.

Estimates assume one strong builder (Codex + owner review); slip scope, not quality gates — permission tests and streak-math tests are never cut.

## 14. Quality gates & risks

- **Permission leakage** is the existential bug. RLS tests for every module × grant level; feed queries reviewed; no client-side-only hiding.
- **Streak math** edge cases: timezone travel, DST, day-rollover hour, rest days, freeze+repair interaction, backdated logs. Property-based tests in `packages/core`.
- **Offline sync conflicts**: last-write-wins per record with `updated_at` + device id; grocery check-offs merge by item. No silent data loss: conflicts surface in a sync log screen (debug).
- **Notification fatigue**: caps and digests from day one; every notification type individually toggleable.
- **Scope creep**: five modules is already a lot. Anything not in §13 phases goes to a `docs/backlog.md`, not into the build.
- **Health data sensitivity**: meals/bodyweight are sensitive; summary-vs-full grant detail exists for this reason; export + delete-account must work.

## 15. Open questions for owner (defaults chosen so Codex can start)

1. Backend: Supabase (**RECOMMENDED**) vs staying Firebase? Default: Supabase.
2. App name/domain: "Routine Builder" working title; beta on routine.siv19.dev? Default: yes.
3. ZeroHour domain: redirect to new app or keep standalone alongside? Default: redirect profiles, keep domain.
4. Mobile store order: Android (Play) first, iOS after? Default: yes (owner is Android-first).
5. Clothing module depth in v1: inventory + outfit + laundry as specced, or thinner? Default: as specced.
6. Who are the first circle testers (family/gym)? Needed by Phase 2, not now.

---

*End of plan. Codex: start at Phase 0, keep `packages/core` rules pure and tested, and treat §5 permissions and §4 routine semantics as spec, not suggestions.*

---

## Amendment 2026-12-28 — Finance module (basic money tracking) + open data

Owner added: *"it should be able to keep track of basic financial stuff like salary and savings and monthly rent or groceries kind."*

### Finance module (basic, personal — not SplitLLM, not accounting software)

Scope: a lightweight personal money tracker inside the routine system.

- **Income**: salary (recurring, monthly/biweekly), other income entries; payday appears on Today + ZeroHour-style countdown to next payday.
- **Fixed expenses**: rent, subscriptions, phone, insurance — recurring with due dates, reminder before due, auto-marked in monthly view.
- **Variable spending**: quick-add expense (amount, category, note); categories: Groceries, Food out, Transport, Gym, Shopping, Other. Grocery module checkout can log its total here in one tap (owner explicitly linked groceries).
- **Savings**: savings goals (name, target, current, target date) with progress bar; monthly auto-contribution entry; "saved this month" number on Today/weekly review.
- **Monthly summary**: income vs fixed vs variable vs saved, simple bar/donut, month-over-month. Budget caps per category optional (soft warning, no blocking).
- **Routine integration**: blocks like "Log expenses" (daily, 1 min), "Pay rent" (monthly, spawns from fixed expense due date), "Move $X to savings" (payday). Streak counts logging habit, never amounts.
- **Sharing**: Finance is the most sensitive module. Default grant: none, ever suggested. If granted at all, `summary` detail only ("saved this month ✅", goal progress %) — raw transactions require explicit `full` grant with extra confirmation. Circle challenges may use savings-goal progress only.
- **Data model**: `income_entries(id, user_id, name, amount, currency, cadence, next_date)`, `fixed_expenses(id, user_id, name, amount, currency, due_day, category, reminder_days)`, `expenses(id, user_id, date, amount, currency, category, note, source[manual|grocery|splitllm_later])`, `savings_goals(id, user_id, name, target_amount, current_amount, target_date)`, `savings_entries(id, goal_id, date, amount)`, `budgets(user_id, category, monthly_cap)`. Multi-currency from day one (USD/INR at minimum — owner's life is both); store currency per entry, display conversion optional later.
- **Phase**: add as Phase 3.5 (after Meals/Groceries/Wardrobe, before ZeroHour integration) or fold fixed-expenses+income into Phase 3 if pace allows. Quick-add expense + monthly summary is the MVP slice.
- **Boundary with SplitLLM**: Finance = my money; SplitLLM (later) = shared money. Settlements from SplitLLM will land here as expense/income entries via the §11 seam. No bank sync, no Plaid, no investment tracking in v1.

### Open data sources

Full research: `open-data-sources.md` in this folder. Headlines: exercises from free-exercise-db (public-domain data) + wger (CC BY-SA enrichment); cardio METs from the 2024 Compendium of Physical Activities (free commercial use with citation); foods from USDA FoodData Central (CC0) + Indian Nutrient Databank (CC BY, 1,014 Indian recipes) + Open Food Facts for barcodes (ODbL); recipes from open-recipe-corpus + unitools-recipes (CC BY-SA). Scraped recipe/exercise-GIF datasets are explicitly banned. Every seeded row carries source + licence.

---

## Amendment 2026-12-28 (2) — Travel module + manual location check-ins

Owner added: *"It should have driving cars / riding bikes and trip or travel trackers, location updates or trackers where people can update where they currently are to friends and family but it shouldnt take location live everytime only when click like update location."*

**Hard rule (DECIDED): no live/continuous location tracking. Ever.** Location is captured only when the user explicitly taps "Update location" (a check-in) or explicitly starts a trip recording. No background GPS, no periodic pings, no "last seen moving" inference. This is a product promise, stated in the app and in store listings; Codex must not add background location permissions.

### Travel module

- **Trips**: trip log (title, places, dates, companions from circles, notes, photos); itinerary items (flights/trains/hotels as manual entries with countdown via Events module); trip appears on Today during travel days; post-trip summary card (days, places, distance if recorded, spend from Finance entries tagged to trip).
- **Driving / riding log**: vehicle profiles (car/bike: name, photo, odometer); drive/ride entries (date, from → to, distance, duration, purpose, fuel/charge cost → Finance expense); fuel log with mileage/efficiency calculation (km/l, mpg); service/maintenance reminders by date or odometer (oil, tyres, insurance, PUC/registration expiry as Events with reminders).
- **Trip recording (optional, explicit)**: "Start trip" button records route only while active, with persistent visible indicator and one-tap stop; route stored privately, shareable to a circle after the fact as a summary. Default is manual log entries; recording is never required and never starts itself.
- **Routine integration**: blocks like "Log today's drive", "Check tyre pressure monthly", trip-day blocks auto-generated from itinerary.
- **Seam with owner's travel site** (travel.siv19.dev): trips can export/publish a public summary later; v1 is private/circle only. Do not build publishing in v1.

### Location check-ins (manual only)

- **"Update location" button** on Today and in Circles: one tap captures current location once (foreground permission only), user picks audience (specific circles/people, default last-used), optional note ("Reached home", "At gym", "Landed in Chennai ✈️"), optional place label (Home / Work / Gym / custom saved places — label can be shared without precise coordinates).
- **Precision choice per check-in**: exact pin, area only (city/neighbourhood), or label only ("At home"). Default: area only for circles, exact only if user chooses.
- **Expiry**: check-in visible for a chosen window (default 4 hours, options 1h/4h/24h/until next update), then disappears from feeds; history stays private to the user.
- **Feed**: check-ins appear in granted circles' activity feed ("Sivaganesh is in Sunnyvale · 20 min ago"); reactions allowed; no map of everyone's live positions exists, by design. A circle map shows only unexpired check-ins members chose to share.
- **Arrival/departure without tracking**: user taps check-in on arrival; app must not geofence-watch in background in v1 (that would break the no-live-tracking promise in spirit and in permission terms). Revisit only with explicit owner decision.
- **Safety copy**: first check-in explains plainly: "We only get your location when you tap Update. We never track you in the background."
- **Data model**: `vehicles(id, user_id, kind[car|bike], name, photo_url, odometer_km)`, `drives(id, user_id, vehicle_id, date, from_label, to_label, distance_km, duration_min, fuel_cost, currency, purpose, trip_id nullable)`, `fuel_logs(id, vehicle_id, date, odometer_km, litres, cost, currency)`, `trips(id, user_id, title, start_date, end_date, places jsonb, companions jsonb, notes)`, `trip_items(id, trip_id, kind[flight|train|hotel|activity], title, starts_at, timezone, details jsonb)`, `checkins(id, user_id, lat, lng, precision[exact|area|label], place_label, note, audience jsonb, expires_at, created_at)`, `saved_places(id, user_id, label, lat, lng, radius_m)`.
- **Sharing**: Travel module grants like others (view/nudge/edit); check-in audience is chosen per check-in and overrides module grants (a check-in goes only to the audience picked at tap time). Location history is never grantable in bulk.
- **Phase**: check-ins are small — fold into Phase 2 (Circles) since their value is social. Trips + vehicle log as Phase 4.5 alongside/after ZeroHour integration (itinerary countdowns reuse Events). Maps via OpenStreetMap tiles (ODbL, attribution) if a map view ships; no Google Maps dependency required.

---

# Appendix — Open Data Sources

Researched 2026-12-28. Every source below was checked for: what it contains, size, format/API, licence, and whether it is safe to ship commercially. **Licence traps are flagged explicitly** — several popular datasets look open but their images/recipes are scraped and not licensed.

Rule for Codex: seed from the **Recommended** sources only. Anything in "Avoid" must not be bundled, scraped, or hotlinked.

---

## 1. Gym / strength exercises

| Source | Contents | Licence | Verdict |
|---|---|---|---|
| **yuhonas/free-exercise-db** (github.com/yuhonas/free-exercise-db) | ~876 exercises, JSON (`dist/exercises.json`): name, force, level, mechanic, equipment, primary/secondary muscles, instructions, category, 2 start/end JPGs each | Data: **Unlicense (public domain)**. Images: origin unknown, maintainer advises caution for commercial use | **Recommended as primary seed for data.** Use the JSON freely. Treat images as unlicensed: either skip them, replace with own/licensed media, or use only after owner accepts risk. Richest metadata of any free source. |
| **wger** (wger.de, API `wger.de/api/v2/`) | ~979 exercises, ~400 images, ~176 videos, muscles, equipment, categories, multi-language; also nutrition ingredients. Public read API, no key. Use `language=2&status=2` for approved English | Code AGPL-3.0; data/media per-entry **CC BY-SA 4.0 / 3.0 / CC0** | **Recommended as secondary/enrichment.** Commercial use OK with attribution; share-alike applies to derivative datasets, so keep wger-sourced fields tagged with source + licence per row, and credit in app. Do not merge into the public-domain seed in a way that encumbers it. |
| **Everkinetic** | 289 exercises, PNG/SVG drawings | CC BY-SA 4.0 | Optional media supplement, attribution + share-alike. |
| **movekit/exercise-database** (Hugging Face/GitHub) | 697 exercises, JSON/CSV, aliases, 16 muscles, 29 equipment types, movement patterns | CC BY 4.0 (data) | Optional; clean licence, good taxonomy reference. |
| ExerciseDB / AscendAPI | 1,500 free V1 GIFs; 11,000+ V2 | Proprietary / paid packs ($300–600); free tier terms-restricted, URLs rotate | Avoid for bundled data. Only via paid licence if owner later wants GIFs. |
| hasaneyldrm/exercises-dataset | 1,324 exercises with GIFs | MIT for data/text; **GIFs belong to Gym Visual, not licensed by repo** | **Avoid the media.** Classic trap. |
| RepDB | ~708 exercises, WebP stills | Free tier: commercial in-app use with credit link | Optional if stills needed; check current terms before shipping. |

**Seed plan (gym):** import free-exercise-db JSON → `exercises` table (source=`free-exercise-db`); enrich missing instructions/media references from wger API (source=`wger`, licence stored per row); custom exercises per user on top. Muscle/equipment taxonomy from free-exercise-db + wger IDs mapped in `packages/core`.

**Workout programs/templates:** no clean canonical open dataset of programs (PPL, Upper/Lower, Full Body, 5x5, Bro Split, Arnold) with a clear licence was found; program structures themselves are generic. **Author our own seed templates** in JSON referencing seeded exercise IDs (structure is not copyrightable expression; write our own descriptions). Do not copy Hevy/Strong template text.

**Formulas (no licence needed, implement in `packages/core` with tests):** 1RM estimates (Epley, Brzycki, Lombardi), %1RM tables, plate calculator, volume load, Wilks/DOTS coefficients (published formulas), BMI, US Navy body-fat, Mifflin–St Jeor BMR/TDEE, macro splits.

## 2. Cardio & activity calories

| Source | Contents | Licence | Verdict |
|---|---|---|---|
| **2024 Adult Compendium of Physical Activities** (pacompendium.com, Ainsworth et al.) | 1,114 activities with MET values across 22 headings: running, walking, cycling, swimming, conditioning, sports, dance, household, occupational… | **Free to use including commercially**; must cite; must not alter MET values | **Recommended.** Seed a curated subset (~150–250 activities users actually log) into `activities(code, name, met, category)`; keep Compendium codes. Calories = MET × kg × hours. Label estimates as estimates. |
| Calorique MET JSON (114 activities, CC BY 4.0) | Compact JSON subset aligned to 2024 Compendium | CC BY 4.0 | Handy bootstrap file; still cite Compendium as underlying source. |
| Older Adult / Wheelchair Compendia | METs for those populations | Same free-use terms | Later, if accessibility scope grows. |

Cardio logging model: activity + duration + distance (optional) + avg HR (optional, from Health Connect/Apple Health later) → kcal via MET, user/watch override wins. Heart-rate zones: %HRmax (220−age, Tanaka) and Karvonen — formulas, no data licence. Running pace/speed conversions trivial. Routes/maps later via OpenStreetMap (ODbL) — not v1.

## 3. Diet / nutrition / foods

| Source | Contents | Licence | Verdict |
|---|---|---|---|
| **USDA FoodData Central** (fdc.nal.usda.gov) | Foundation Foods, SR Legacy, FNDDS survey foods, Branded Foods; full nutrients per 100 g, portions. Bulk CSV/JSON downloads + REST API (free key, 1,000 req/hr/IP) | **CC0 public domain** | **Recommended primary.** Download bulk, seed Foundation + SR Legacy fully (generic foods), Branded selectively. No attribution legally required; credit anyway. Best licence in the whole stack. |
| **Open Food Facts** (world.openfoodfacts.org) | ~4.9M packaged products: barcode, ingredients, allergens, nutriments/100 g, Nutri-Score, NOVA. API v3 + nightly JSONL/CSV/Mongo dumps | **ODbL** (database), DbCL (contents), CC BY-SA (images) | **Recommended for barcode scanning.** Commercial use OK with attribution + share-alike on derived databases. Keep OFF data in its own table(s) with source tags; do not merge into a proprietary combined database without ODbL compliance. API: 1 call = 1 real scan, custom User-Agent, rate limits (~15 req/min/IP product reads); bulk via dumps, never scrape API. |
| **Indian Nutrient Databank (INDB)** (github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB) | 1,095 raw Indian foods + **1,014 cooked Indian recipes** with ingredient amounts, servings, computed nutrients. Built from ICMR-NIN IFCT 2017/2004 + UK/US gap-fill | Open access, **CC BY** (paper/files on GitHub) | **Recommended, important for this user base.** This is the Indian-dishes layer USDA lacks (dals, curries, rotis as cooked recipes). Credit authors. |
| **IFCT 2017** (ICMR-NIN) | 528 raw Indian foods, 151 components, lab-measured across 6 regions; PDF free from NIN; community packages exist (e.g. `@nodef/ifct2017` on npm/JSR, Hugging Face mirrors) | Book/PDF; reuse terms less explicit than INDB | Use via INDB (which already incorporates it) rather than scraping the PDF. Energy in kJ (÷4.18 = kcal), values per 100 g raw edible portion. |
| UK CoFID, AUSNUT, CIQUAL (France) | National composition tables | Mostly open with attribution | Optional gap-fillers later; USDA + INDB cover v1. |

**Seed plan (diet):** USDA Foundation+SR Legacy (generic) + INDB raw foods & cooked recipes (Indian) as the searchable food database; Open Food Facts via live API for barcode scans with local caching of scanned products (ODbL-tagged). Portion weights from USDA `foodPortions`. Daily targets: user-set, with Mifflin–St Jeor + activity factor suggestion; protein g/kg guidance ranges shown as general info, not medical advice.

## 4. Recipes

| Source | Contents | Licence | Verdict |
|---|---|---|---|
| **INDB recipes** (above) | 1,014 Indian recipes with ingredients + nutrients | CC BY | **Recommended** for Indian recipe/meal-prep base. |
| **Rippy1911/open-recipe-corpus** (GitHub) | 3,013 recipes (1,561 English) from Wikibooks + public-domain cookbooks; structured JSONL: servings, times, category/cuisine, diet tags, allergens, ingredients with metric amounts, steps; free API/MCP | Data **CC BY-SA 4.0**, keep per-recipe credit | **Recommended** general recipe seed. Attribution + share-alike on data; store credit line per recipe. Young project (Nov 2026) — vendor a snapshot, don't depend on its API uptime. |
| **unitools-recipes** (github.com/farcrak/unitools-recipes) | 501 world recipes, per-serving nutrition, step timings, ingredient scaling rules (linear/damped/fixed) | CC BY-SA 4.0 | **Recommended supplement**; scaling rules are gold for meal-prep portion math. |
| **TheMealDB** (themealdb.com API) | ~300 meals: instructions, 20 ingredient/measure fields, photo, YouTube | Free test key `1` for dev/education; supporter key for production; no clear open data licence | Prototype/reference only. Do not bundle as production dataset without supporter key + terms check. |
| Wikibooks Cookbook | Community cookbook | CC BY-SA | Source behind open-recipe-corpus; use the corpus instead of scraping. |
| RecipeNLG, Epicurious/Kaggle scrapes, Allrecipes/BBC scraped sets, Tasty scrapers | 13k–2M recipes | Scraped; **no licence to redistribute** | **Avoid.** Size is tempting, legality is not there. |
| Spoonacular / Edamam | Large recipe + nutrition APIs | Paid commercial plans | Later option if recipe depth becomes a selling point; not open data. |

**Ingredient parsing:** `strangetom/ingredient-parser` (Python, CRF model, 88k training sentences, matches USDA Foundation Foods) for offline dataset processing; TypeScript ports exist (`ingredient-parser-ts`, check licence before use) and simpler JS parsers (`recipe-ingredient-parser`) for in-app free-text entry. Use parser at import time to structure ingredients; store raw line too.

**Recipe nutrition:** compute from ingredients via USDA/INDB matching (parser's Foundation Foods matching helps); mark computed values as estimates. INDB/unitools already carry nutrition — prefer theirs where present.

## 5. Meal prep (no dataset exists — it's a feature, built from the above)

Meal prep = recipes + nutrition targets + grocery generation. Build:
- **Meal plan templates**: week grid (breakfast/lunch/dinner/snacks × 7), fill from recipe library filtered by diet tag, cuisine, time, protein target; templates like "High-protein Indian veg", "Student budget", "Cutting 1800 kcal" authored by us.
- **Batch-cook scaling**: recipe servings × days, ingredient scaling rules (unitools model), combined shopping list via ingredient parser + unit conversion + dedupe.
- **Grocery generation**: plan → aggregated ingredient list → grocery module list (checked against pantry staples). This is the Meals↔Groceries bridge in the main plan.
- **Prep schedule**: Sunday prep block in routine; cook-time sums from recipe `time_min`; storage/fridge-life notes authored by us (generic food-safety guidance, cite USDA FSIS public guidance).
- **Leftovers tracking**: cooked batch → servings remaining, expiry reminder. Simple table, high real-world value.

## 6. Ingestion & storage rules for Codex

1. Every seeded row carries `source` and `licence` columns. No exceptions.
2. Keep share-alike sources (wger CC BY-SA, OFF ODbL, recipe CC BY-SA) in source-tagged tables; public-domain/CC0 seed (free-exercise-db data, USDA) stays clean and separately exportable.
3. Attribution screen in app ("Data sources & licences") listing: USDA FoodData Central (CC0), Open Food Facts (ODbL), INDB authors (CC BY), Compendium of Physical Activities (cite), wger contributors (CC BY-SA), open-recipe-corpus/Wikibooks (CC BY-SA), free-exercise-db (Unlicense).
4. Vendor snapshots of datasets into repo `data/` with version + fetch date + checksum; import via seed scripts. Never hotlink third-party images; self-host only media whose licence we hold.
5. Refresh cadence: USDA bulk (Apr/Oct), OFF via API cache + optional dump delta, wger/exercise-db on release. All refreshes are seed-script re-runs, not manual edits.
6. User-generated data (custom exercises, foods, recipes) is separate from seeded data and never overwritten by re-seeding.

## 7. What we still author ourselves

Workout program templates, meal-plan templates, routine templates, fridge-life/prep guidance, exercise form cues where instructions are thin, Indian home-food portion presets (1 roti, 1 katori dal…) mapped to INDB entries. Small, ownable, and exactly where product taste lives.
