# Decisions and later questions

## Defaults used

- Working name: Routine Builder; interface wordmark: routine.
- Supabase backend, pnpm/Turborepo monorepo, Next.js web and Expo native.
- Dark-first sage design with module accents and no external image dependency.
- 4 AM routine-day boundary, configurable timezone and kg/lb units.
- All personal modules private by default; Finance never suggested as a sharing preset.
- Custom tracker schemas are a central product capability, not a future AI feature.
- No AI service, live location tracking, bank sync or SplitLLM integration.
- Local use needs no setup; per-record sync and snapshot backups are separate. Local reset/import pauses sync before replacement.
- Same-record conflicts require a choice; independent records and order metadata merge without dropping records.
- USDA CC0 nutrition data works offline. User recipes remain separate; no unreviewed recipe/photo corpus.
- Notifications use one preferred channel, quiet-hour deferral and immutable delivery IDs; uncertain pushes need review.
- Public profiles/countdowns use explicit projections, never read access to private workspace records.
- Native widgets are opt-in device projections with separate title visibility, explicit countdown selection and expiry. No direct background writes to logs from widget taps.
- SDK 55 uses its matching iOS widget module plus a separate Android adapter; native runtime guards retain Expo Go compatibility for local logging.
- Native file/schema edits preserve field IDs and reject destructive type/unit reinterpretation of existing history.
- ZeroHour imports privately and leaves the original app intact until URL strategy is approved.

## Owner answers can come later

1. Confirm Supabase and provide a project connection when ready.
2. Confirm beta domain, branding and deployment destination.
3. Choose the first three daily workflows to deepen after trying the preview.
4. Decide whether weekly goals should be the default instead of daily streaks.
5. Choose email/push providers, quiet-hour defaults and first circle testers.
6. Confirm how ZeroHour public URLs should behave during migration.
7. Confirm Android-first EAS/store setup.

Keep future requests in `backlog.md` and update `status.md` after implementation and verification.
