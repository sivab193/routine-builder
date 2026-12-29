# Routine Builder development

Read `docs/status.md`, `docs/architecture.md` and `docs/decisions.md` before changing behavior. `docs/specification.md` is the original handoff, not evidence that listed features are implemented.

Preserve offline local use and AI-independent logging. Prefer user-configurable tracker schemas over adding a specialized module for every request. Keep routine, timezone, streak and validation rules in `packages/core`.

All sharing must be enforced server-side, default private and explicitly scoped. Test both permission denial and revocation. Never use a complete workspace snapshot as a circle feed. Never add background location access or SplitLLM functionality.

Run relevant pure tests, typechecks and SQL policy checks for domain/security changes. Use Playwright for interactive workflow changes; test desktop and phone layouts. A mobile typecheck is not a device test; keep status claims precise. Update status and decisions when behavior changes.

Do not commit secrets, environment files, user backups, test storage snapshots or build outputs. Licensed metadata needs source, licence and snapshot manifest. The public repository must contain only code, documentation and approved data.
