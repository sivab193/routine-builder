# Hosted setup and operations

Local use needs no account or provider. Hosted features require deliberate configuration.

1. Apply all eight SQL files in `supabase/migrations/` in filename order. Deploy to staging first; also run real two-account tests.
2. Set the public URL/anon key from web/mobile `.env.example`. Enable email, Google and Apple as wanted; allow the actual web origin and `routine-builder://` callback. Provider secrets stay in Supabase Auth.
3. Set `NEXT_PUBLIC_APP_URL` to the deployed origin. Profiles are `/<username>`, OG cards `/api/og/<username>`. Publishing copies only selected events; editing a private source does not automatically republish it.
4. Configure only on the web server: `SUPABASE_SERVICE_ROLE_KEY`, `REMINDER_CRON_SECRET`, `RESEND_API_KEY`, `REMINDER_FROM_EMAIL`, optional `EXPO_ACCESS_TOKEN`. Never prefix server credentials with `NEXT_PUBLIC_` or `EXPO_PUBLIC_`.
5. Native push needs an EAS project, APNs/FCM credentials, `EXPO_PUBLIC_EAS_PROJECT_ID` and a development/release build. Permission/token registration are explicit. An export does not establish delivery.
6. Schedule `node scripts/run-reminders.mjs` every minute with `ROUTINE_APP_URL` and `REMINDER_CRON_SECRET`. It pages POST `/api/reminders/prepare`, then drains bounded POST `/api/reminders/dispatch` batches using a bearer secret. Preparation reads owner-private synced records and saved preferences, cancels outdated pending jobs and deduplicates upcoming jobs. Unsynced local changes cannot update server schedules.

Use the reminder registration action after changing preferences. Browser local alerts require an open app. Expo schedules up to 60 local notifications for the next seven days; reopen to refresh the horizon. Server delivery is separate from local permission. One preferred channel avoids duplicate alerts across channels.

Dispatch atomically claims jobs and rechecks preferences, quiet hours and social sharing. Resend uses job IDs as idempotency keys; retries stop before its dedupe window expires. Uncertain push sends remain `sending` for operator review. Monitor `status`, `attempts`, `error`, `delivery_id` and `initial_attempt_at`. An Expo ticket means provider acceptance, not proof a phone displayed the alert; receipt polling/alerting remains operational follow-up.

## Data and deletion

Automatic sync is opt-in and owner-only, separate from manual snapshots and shared-list copies. Local delete/import pauses private sync first; reconnect deliberately. Pausing preserves outbox/conflicts. It does not revoke separately published records, check-ins or shared lists: use their explicit revoke/unpublish controls.

Hosted deletion verifies the current bearer JWT, requires exact `DELETE` confirmation and calls Supabase admin deletion for that user. Cascading foreign keys remove owned application rows; provider logs/backups follow configured host retention. Verify on staging and choose backup retention before launch. No automatic retention purge is scheduled.

Resized inline photos consume local storage and backup/sync payloads. Object storage, quotas and media cleanup remain future work. Export before clearing devices. Never commit personal backups or credentials.

Before launch, run README checks, exercise two accounts with concurrent offline edits/revocation, public/unpublished URLs and disposable-account deletion. Test quiet hours/opt-out on physical phones, then configure monitoring/signing. Committing source does not provision production, apply hosted migrations, send emails or submit stores.
