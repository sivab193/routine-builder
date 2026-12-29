# Architecture and extension guide

## Product direction

Routine Builder is a deterministic personal assistant. A user must be able to define a tracker, understand a completion rule, log a record, see its history and export it without an AI service. Future AI may help enter data only as an optional adapter over these same validated APIs. It must never become the source of truth or a dependency for basic use.

## Two extension paths

**User-defined trackers** are the default for new needs. A tracker is a versionable schema (fields with stable IDs, names, types and units), a goal, and dated records. Entries refer to field IDs so renaming a field preserves its values. The initial field types are number, text and yes/no. Numeric entries sum for a day; affirmative yes/no entries count; text entries count journal check-ins. Any tracker can connect to a custom routine block. No source changes are required.

**Specialized modules** provide deeper interaction where a generic form is insufficient, such as a workout set grid or grocery check-off. To add a module: extend the shared module key/validation, introduce typed domain records, implement pure completion predicates, add owner-first RLS policies and leak tests, then build web/native adapters. Every shared query must resolve permissions on the server; a hidden tab is not access control.

## Boundaries

- `packages/core` has no React, browser storage, Supabase or AI dependency. Shared types, validation and pure rules live here. Exercise metadata is a vendored local import.
- `packages/api-client` constructs clients for browser storage or an injected native AsyncStorage adapter. Credentials come from app environments.
- Web and mobile own device persistence and user interaction. Data is stored locally before any manual cloud operation.
- `workspaces` is an owner-only backup, never a shareable catch-all. `module_records` carries scoped structured records; `activity` carries server-produced summaries.
- Circle membership alone grants no module access. Share grants bind owner, circle, module, access level, detail and optional scope. A dedicated definer predicate resolves grants without leaking the grant table or creating RLS recursion.
- Location uses a separate explicit recipient table. Module grants cannot reveal location history. Label-only rows reject stored coordinates. Recipients can read only unexpired rows.

## Consistency today

Routine edits affect future generated days. A day copies its block definitions on first open. Manual completion is retained. A completed day remains in history even after timezone changes. Workouts and logs refer to the chosen local routine date.

Cloud backup is explicit compare-and-swap with a server revision. A stale writer receives `SYNC_CONFLICT` and keeps local data. It is not a record sync engine. Cross-tab changes pause persistence instead of silently overwriting. Failed import/validation preserves the source document for recovery export.

The next sync iteration should use a durable operation outbox with tombstones, stable per-record IDs, server revisions, idempotency keys and per-item grocery mutations. Never upload the entire workspace to a circle to simplify sync.

## Privacy invariants

1. New circle means no grants.
2. Summary permission cannot read raw food, workout or transaction payloads.
3. Revoking a grant hides historical feed activity immediately on the next server query.
4. Leaving revokes outgoing grants. Removing a recipient removes membership-based access.
5. Check-in audience never inherits bulk location history.
6. No background GPS permission, watchPosition, geofencing or inferred movement.
7. Finance full-detail access requires a distinct explicit decision; connected preview UI exposes summaries only.
8. SplitLLM stays out of v1; only the external account-link table is reserved.
