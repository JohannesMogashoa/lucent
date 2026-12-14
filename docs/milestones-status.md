# Lucent — milestone status and remaining work

Last updated: 2026-12-14 (SAST)

Scope: the browser-based Lucent simulator. Milestone 0–4 are implemented and
verified in the working tree. Milestone 5 (demo/submission readiness) and the
later desktop/hardware work are not complete. This file is a status/plan, not a
claim that Lucent is production-ready or submission-ready.

## Verification at handoff

- `pnpm test` — 298 passed across 35 test files.
- `pnpm exec tsc --noEmit` — pass.
- `pnpm run lint` — pass.
- `pnpm run build` — pass; dynamic routes include `/api/acknowledgements`,
  `/api/finance`, `/api/live/login`, `/api/live/logout`, `/api/live/session`
  and `/api/settings`.
- `pnpm run format:check` — pass.

The build log shows `/api/live/session` and `/api/finance` returning
`503 not_configured` during static generation. That is expected with no live
secrets configured and is the fail-closed behaviour, not a live-data fallback.

The M4 persistence/session/settings/acknowledgement changes are currently
uncommitted in the working tree. Review and commit them when ready.

## Completed and checked off

### Milestone 0 — project foundation

- [x] Next.js 16 TypeScript App Router project with pnpm.
- [x] Lint, typecheck, unit/component tests, production build and Prettier
      checks.
- [x] README, MIT LICENSE, `.env.example`, and a provider-neutral architecture
      (no hosting/database lock-in).
- [x] Demo mode works without Investec credentials or network access.

### Milestone 1 — device shell

- [x] Wide, low-profile matte graphite enclosure with a recessed monochrome
      OLED-style display.
- [x] Status LED, rotary dial and main button with press/rotation feedback.
- [x] Five screens: Overview, Spending, Upcoming Commitments, Savings and
      Notifications.
- [x] Fictional seeded demo data, clearly labelled as demo data.
- [x] Mouse and keyboard controls; responsive desktop layout.

### Milestone 2 — device behaviour

- [x] XState device machine with booting/refreshing/reconnecting/resolving/
      ready/acknowledged/alerting/disconnected phases.
- [x] Explicit navigation, refresh, alert acknowledgement and connection-loss
      events.
- [x] Tests for navigation, refresh failures, recovery, acknowledgement and
      lifecycle transitions.

### Milestone 3 — financial simulation

- [x] Domain models, deterministic calculations and configurable thresholds
      (`healthy`/`warning`/`critical`/`unknown`).
- [x] Seeded demo presets and a scenario control panel.
- [x] Explicit freshness/last-updated state; stale data is visibly marked.
- [x] Unit tests for calculations, health, freshness, notifications and device
      transitions.

### Milestone 4 — opt-in read-only Investec live mode

- [x] Server-side read-only Investec provider (accounts, balances, posted
      transactions) with timeout, error mapping, rate-limit handling and pagination
      fail-closed behaviour.
- [x] `/api/finance` with no-store caching, single-flight refresh and generic
      error responses; no secrets in client bundles.
- [x] Live access gate, login rate limiting and hardened session cookie.
- [x] Server-side sessions in SQLite: HMAC-signed cookie carries a session id,
      the server checks the row, logout revokes it, and copied cookies stop working
      after logout.
- [x] Per-operator settings persistence (budget, savings target, local
      commitments) with GET/PUT API, validation, same-origin checks, defaults and
      a live settings panel.
- [x] Durable audit events (login/logout/session/finance/settings/
      acknowledgements) in SQLite plus structured host logs, with a 30-day default
      retention configurable by `LUCENT_AUDIT_RETENTION_DAYS`.
- [x] Server-side acknowledgements per operator via `/api/acknowledgements`;
      live mode reads/writes them through the API, while demo mode remains
      localStorage-based.
- [x] Tests for session creation/revocation/expiry, settings persistence and
      validation, acknowledgement isolation/idempotency, finance auth/settings
      threading, and the live hook/UI. Full suite: 298 passing.

## Remaining — Milestone 4 operational/production gaps

- [ ] Add `LUCENT_DB_PATH`, `LUCENT_OPERATOR_ID` and
      `LUCENT_AUDIT_RETENTION_DAYS` to `.env.example` and document their formats,
      defaults and production expectations.
- [ ] Add `/data/`, `*.sqlite`, `*.sqlite-journal`, `*.sqlite-wal` and
      `*.sqlite-shm` to `.gitignore`; the default database is
      `data/lucent.sqlite` and is created at runtime.
- [ ] Choose the production database/topology. The current SQLite file is
      local and single-instance; sessions, settings and acknowledgements will not
      be shared across multiple app instances or serverless functions. Options are
      a single instance with a persistent volume or a shared managed database with
      a small adapter/migration. Do not expose the local SQLite file publicly.
- [ ] Add database migration/backup/restore/runbook coverage. The current schema
      uses `CREATE TABLE IF NOT EXISTS` and has no migration framework or backup
      process.
- [ ] Make the in-memory login rate limiter and any per-instance state safe for
      the chosen deployment; it is per-process today.
- [ ] Document and test audit retention/pruning, log rotation and secret
      rotation. Audit events contain no account numbers, balances, cookies or
      access codes, but the operational runbook still needs writing.
- [ ] Add Playwright/E2E coverage for live login/logout, settings save/refresh,
      acknowledgement persistence and offline/recovery. AGENTS.md treats E2E as a
      later milestone; current coverage is unit/component.
- [ ] Verify the live path against a real Investec sandbox using official
      credentials/docs. Current live tests use mocks and repository notes; do not
      claim a verified production integration until that is done.
- [ ] Resolve the acknowledgement recurrence limitation: IDs are stable while a
      condition persists. If a condition resolves and later recurs with the same
      ID, the server may still treat it as acknowledged. Add occurrence-scoped IDs
      or explicit clearing/reset logic.
- [ ] Document the live acknowledgements failure behaviour: a failed POST is
      optimistic for the current session, and the next refresh re-reads the server
      and can restore the alert. Decide whether a visible save-error is required.
- [ ] Confirm build/static generation does not write a committed database or
      audit rows; the build currently logs 503 not_configured and skips audit
      persistence during the production build phase.
- [ ] Add a concise architecture/data-flow note for the server-side session,
      settings and acknowledgement paths, including the single-operator constraint.

## Remaining — Milestone 5 demo and submission readiness

- [ ] Architecture diagram for the device, app, domain/infrastructure boundaries
      and live data flow.
- [ ] Parts list with quantities and estimated costs, even though the prototype
      is virtual.
- [ ] `KNOWLEDGE.md` or equivalent knowledge notes for the bounty.
- [ ] Screenshot, render or photo of the prototype.
- [ ] Demo video of no more than three minutes.
- [ ] README/setup aligned with the actual env vars, SQLite/runtime database and
      live-mode requirements; reproducible setup instructions.
- [ ] Update `SECURITY_PRIVACY.md` with server-side sessions/settings/
      acknowledgements, SQLite persistence/backups, audit retention, the
      single-operator constraint and the recurrence limitation; state that no real
      credentials or personal data are stored in the repository.
- [ ] Public GitHub repository review and MIT licence confirmation (LICENSE is
      present; verify public visibility and repository hygiene).
- [ ] Re-check the official Investec bounty page and deadline (planning recorded
      10 January 2027 at 23:59 SAST; current date is 14 December 2026).
- [ ] Final E2E/Playwright pass and all quality gates (format, lint, typecheck,
      unit, integration, frontend) before submission.
- [ ] Ensure screenshots, demo data, fixtures and the video use fictional data
      and contain no real credentials or personal financial information.

## Remaining — later desktop overlay/hardware

- [ ] Desktop overlay packaging (Electron is the likely option) reusing the same
      domain/device logic.
- [ ] Validate always-on-top and window behaviour on Fedora/Wayland; do not
      assume parity with other platforms.
- [ ] Optional Wokwi/ESP32/OLED/rotary-encoder/LED hardware simulation and
      parts/cost evidence.
- [ ] Web Serial exploration only if a hardware bridge is required; check browser
      support and secure-context requirements.
- [ ] Final physical device dimensions and exact control mapping (still
      unresolved).

## Unresolved decisions

- Hosting/deployment provider.
- Database and production persistence strategy (local SQLite vs shared database).
- Whether the product supports users other than the single demo operator.
- Final financial health formulas and default thresholds (configurable, with
  current defaults).
- Final device dimensions and exact physical controls.
- Electron vs another desktop packaging option.
- Whether a Wokwi hardware simulation is included.
- Domain and trademark availability for Lucent.

## Safety/non-goals

- Lucent does not initiate or move money. Investec integration is read-only; no
  payments, transfers or money movement exist or are planned in the initial
  product.
- Live mode is opt-in and never the default; demo data is fictional and clearly
  labelled.
- Credentials and secrets are server-side only. The repository must not contain
  real credentials, tokens, account numbers or personal financial data.
