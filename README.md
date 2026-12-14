# Lucent

Lucent is a personal financial companion presented through a compact desktop device. The
first deliverable is a browser-based simulator: a matte graphite device with a monochrome
OLED screen, a rotary dial and a main button, showing five fictional ZAR screens.

> Status: **Milestone 4 — Investec read-only integration implemented.** The simulator boots to
> Overview, navigates all five screens with the dial, drag or arrow keys, refreshes with the main
> button or `R`, acknowledges alerts with a long press or `A`, and supports five demo presets plus
> a connection-loss/reconnect control. Pure calculations, configurable thresholds, seeded demo
> data and explicit freshness (5-minute stale threshold, 30-second tick, `DATA STALE` vs
> `CONNECTION LOST`/`RECONNECTING`) are in place. A server-side Investec Private Bank provider
> behind `GET /api/finance` is opt-in via `INVESTEC_ENVIRONMENT`; demo mode stays the default.
> Live access requires a shared operator code and a signed, HttpOnly session cookie, and
> acknowledged alerts persist per browser so a refresh cannot resurrect them.
> XState owns the device lifecycle; E2E/Playwright and the production live smoke remain later
> milestones (see [Known gaps](#known-gaps)).

## What it is / is not

- Is: a calm, glanceable view of fictional personal finance data, with demo data clearly
  distinguished from anything live.
- Is not: a payments or transfer product. Lucent will not initiate or move money.
- No real account data, credentials, or personal financial information are stored in this
  repository. All current data is fictional and seeded relative to the current date.

## Stack

- Next.js 16 (App Router), React 19, TypeScript (strict)
- Tailwind CSS 4
- ESLint 10 with `eslint-config-next`
- Vitest 5 + jsdom + Testing Library + jest-dom for unit/component tests (Playwright E2E is a later milestone)
- Prettier 3 with `prettier-plugin-tailwindcss`

Hosting is intentionally undecided; no provider-specific configuration is committed.

## Requirements

- Node.js 20.9+ (developed and verified on Node 26.13.1)
- pnpm 12.5.1 (see the `packageManager` field in `package.json`)

## Get started

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000.

Production build and serve:

```bash
pnpm build
pnpm start
```

## Scripts

| Script         | Command              | Purpose                              |
| -------------- | -------------------- | ------------------------------------ |
| `dev`          | `next dev`           | development server                   |
| `build`        | `next build`         | production build                     |
| `start`        | `next start`         | serve the production build           |
| `lint`         | `eslint .`           | lint                                 |
| `typecheck`    | `tsc --noEmit`       | TypeScript checks                    |
| `test`         | `vitest run`         | run unit/component/server tests once |
| `test:watch`   | `vitest`             | re-run tests on change               |
| `format`       | `prettier --write .` | format                               |
| `format:check` | `prettier --check .` | verify formatting                    |

Current gate: 196 tests across 23 files, plus lint, typecheck, Prettier and a production build,
all passing. Manual smoke covers all seven scenarios and five screens at desktop 1280 and mobile
390 with no console errors or horizontal overflow.

## Device controls

| Control                        | Behaviour                                                    |
| ------------------------------ | ------------------------------------------------------------ |
| Dial clockwise / drag right    | Next screen (wraps from Notifications to Overview)           |
| Dial anticlockwise / drag left | Previous screen (wraps from Overview to Notifications)       |
| Dial press / click             | Next screen                                                  |
| Main button tap                | Refresh financial information                                |
| Main button long press         | Acknowledge the active alert (refreshes if none)             |
| Status LED                     | Financial health: green healthy, amber warning, red critical |
| `←` / `→`                      | Rotate dial (previous / next screen)                         |
| `R`                            | Refresh                                                      |
| `A`                            | Acknowledge the active alert                                 |

Keyboard shortcuts ignore input fields, textareas, selects and contenteditable elements.
The scenario panel is for demonstration and testing; it is not a banking action.

The panel's five scenario buttons choose a demo preset: Healthy, Spending warning, Low balance,
Upcoming debit and Savings milestone. The connection control is demo-only: **Simulate connection
lost** disconnects the device and shows a `CONNECTION LOST` banner over last-known data;
**Reconnect** retries and restores current data. The main button or **Reconnect** retries. If the
very first load never succeeds, the device shows an `OFFLINE` / no-data panel instead of a stale
banner. A connected but old snapshot shows `DATA STALE` while the device remains on its last
known screen.

## Demo data and scenarios

- Fictional ZAR data for two accounts (Everyday cheque and an Emergency fund), four upcoming
  commitments by default (five for the upcoming-debit preset, adding school fees), a savings
  goal, a R 10,000.00 monthly budget and three notifications per preset. The emergency fund is
  R 96,400.00 of a R 150,000.00 goal normally; the savings-milestone preset uses
  R 1,125,000.00 of R 1,500,000.00 (75%, Three quarters).
- Five demo presets: **Healthy** (green, spending on track), **Spending warning** (amber,
  budget at 87%), **Low balance** (red, R 1,250.00 available), **Upcoming debit** (warning,
  School fees due tomorrow / R 8,500.00 next) and **Savings milestone** (info, 75% / Three
  quarters).
- Demo mode is labelled in the app header, on every device screen (`DEMO · <timestamp>`) and in
  the scenario panel (`Simulated`). Data is generated from the current date, so commitments and
  relative days stay realistic; transaction splits use a fixed default seed
  (`20_261_213`) and preserve category totals, balances and key dates. `createDemoSnapshot`
  accepts an optional `seed` for reproducible variations.
- A **Simulate connection lost** control demonstrates the offline state: the device keeps showing
  last-known data with a `CONNECTION LOST` banner and the simulated reason; **Reconnect** restores
  current data. The no-data panel is covered by component tests when the first load fails.
- The demo provider is behind the `FinanceProvider` interface, so a live provider can replace it
  without changing the device or domain code.

## Live mode (Investec, read-only)

Live mode is opt-in at deployment level and is never the default. Set
`INVESTEC_ENVIRONMENT=sandbox` or `production` plus the server-side credentials
(`INVESTEC_CLIENT_ID`, `INVESTEC_CLIENT_SECRET`, `INVESTEC_API_KEY`) from the deployment secret
store; leave `INVESTEC_ENVIRONMENT` empty to stay on demo data. The page is a server
component that resolves the flag at build time. Next 16 Cache Components rejects
`export const dynamic = "force-dynamic"` in this project, so `/` is prerendered:
switching to live requires a rebuild/promotion (the documented deploy step), not
just an env edit on a running server.

- `GET /api/finance` is dynamic, uncached (`Cache-Control: no-store`) and returns the validated
  `FinanceSnapshot` JSON with `source: "investec"`. The browser client
  (`createHttpFinanceProvider`) fetches that route with `cache: "no-store"` and a timeout; the route
  is the only place Investec credentials exist.
- The provider obtains a 2-legged OAuth 2.0 client-credentials token (Basic auth + `x-api-key`),
  caches it in memory per server instance and refreshes it when less than 60 seconds remain.
  Concurrent requests share one token request and one in-flight snapshot request.
- Live access is gated: `INVESTEC_ACCESS_TOKEN` (shared operator code) and
  `INVESTEC_SESSION_SECRET` must both be set (at least 32 characters each). The browser
  shows a login form; `POST /api/live/login` compares the code timing-safe and sets an
  HttpOnly, Secure-in-production, SameSite=Strict, HMAC-signed session cookie valid for
  8 hours. `GET /api/finance` returns `401` without a valid session and never falls back to
  demo at runtime. `POST /api/live/logout` clears it. After five failed logins per IP per
  five minutes per instance, further attempts return `429`; the limiter is in-memory and per
  instance, so a multi-instance deployment needs a shared limiter/WAF. Deploy behind a proxy
  that overwrites `X-Forwarded-For` (or use a trusted platform header), otherwise a client
  can rotate the header to bypass the limit. This is single-operator access, not
  multi-user accounts or consent.
- Acknowledgements persist per browser in `localStorage` as notification IDs. Live IDs are
  stable across refreshes, so acknowledging an alert and then refreshing keeps it
  acknowledged. The store holds only IDs, is not shared between devices, and degrades to
  session-only if storage is unavailable.
- Commitments, budget and savings-target values are operator configuration (environment
  settings), not end-user editable stored settings; there is no server-side user profile or
  history store in this prototype.
- Security and privacy controls, POPIA-aligned principles, retention limits and production
  gaps are documented in [SECURITY_PRIVACY.md](SECURITY_PRIVACY.md). Security-relevant
  login/session/finance events are logged as structured JSON without codes, cookies, tokens,
  account numbers or balances.
- Route, component and hook tests cover `401`/`503` behaviour, cookie signing/expiry,
  login rate limiting, acknowledgement persistence across refresh, and the live gate's
  login/logout states.
- Accounts, balances and posted transactions come from Investec; scheduled commitments, the
  monthly budget and the savings target are local settings (see
  [API notes](docs/investec-api-notes.md) and `src/server/infrastructure/investec/commitments.ts`).
- Live notifications are derived from real balances, current-month spend and upcoming local bills.
  Demo keeps its seeded notifications so M3 behaviour is unchanged.
- Every device screen renders `LIVE` / `DEMO` from the snapshot's own `source` field; the
  header badge uses the deployment mode resolved by the page. Both come from the same live/demo
  decision.
- Failures are visible, never silent: `not_configured` → `503` "Live data is not configured.",
  `authentication_failed`/`invalid_response` → `502`, `rate_limited` → `429` with `Retry-After`,
  and anything else → `503`. Error bodies are generic and never contain tokens, secrets, account
  numbers or upstream bodies. A failed refresh keeps last-known data and shows `CONNECTION LOST`;
  there is no fallback to demo at runtime.
- Limits: the token cache and single-flight guard are per server instance (not global across
  serverless instances), up to 20 accounts, concurrency 2 per account, one retry on 408/5xx and
  network errors, a 10 s timeout, and posted transactions only (pending items are excluded
  because their id/units are not stable). The account endpoint returns every profile for the
  authenticated user, so the snapshot maps all of them: the device shows the first cheque account
  and the savings goal sums all savings balances. A single-profile deployment would need a
  profile filter (open question).

Contract details, observed sandbox shapes, amount units and the 2-legged/3-legged decision are in
[`docs/investec-api-notes.md`](docs/investec-api-notes.md). A production live smoke is still
pending; see [Known gaps](#known-gaps).

## Financial calculations and thresholds

- `src/server/domain/calculations.ts` is a pure, React-free calculation layer: budget progress
  and remaining, the next commitment within a 30-day horizon (overdue first), and savings
  progress/milestones. Screens consume it rather than recomputing inline.
- Thresholds are explicit and configurable through the `thresholds` prop on `Simulator` /
  `useSimulator`, or via `resolveThresholds` in domain code. Defaults warn at 85% of budget and
  treat R 2,500.00 available as critical. Invalid ratios outside 0–1 and negative/non-finite
  balances throw `RangeError` (fail fast); defaults are used when no overrides are supplied.
- The demo preset thresholds do not change the underlying demo data; they change how that data is
  classified. Commitments are informational and are not part of the health calculation.

## Data freshness

- The simulator tracks `lastUpdatedAt` and evaluates freshness with a 5-minute default stale
  threshold and a 30-second UI tick. A connected but old snapshot shows a `DATA STALE` banner
  (`data-reason="age"`) while the machine can remain `ready`; last-known data is never presented
  as live.
- Connection loss/reconnection shows `CONNECTION LOST` or `RECONNECTING` with
  `data-reason="connection"`; the no-data panel appears only when there is no last-known data.
- The panel header reports `Simulated`, `Stale`, `Offline` or `Reconnecting`, and the last-updated
  line includes `Fresh`, `Stale` or `No data`.

## Project structure

```text
lucent/
├── public/
├── src/
│   ├── app/              # App Router: layout, page, globals.css, favicon
│   ├── components/       # DemoBadge, KeyboardHelp, ScenarioPanel
│   ├── features/device/
│   │   ├── Device.tsx        # renderer: enclosure, display, dial, button, LED, freshness/banner
│   │   ├── Simulator.tsx     # composition: device + scenario panel + keyboard help
│   │   ├── useSimulator.ts   # XState actor wiring: boot, load, refresh, presets, freshness tick
│   │   ├── device.module.css
│   │   ├── screens/          # Overview, Spending, Commitments, Savings, Notifications
│   │   ├── screens.test.tsx  # calculations-driven screen assertions
│   │   ├── useSimulator.test.tsx
│   │   └── Simulator.test.tsx
│   ├── lib/              # format.ts, financeSnapshot.ts, acknowledgements.ts (per-browser IDs)
│   ├── app/api/finance/route.ts  # GET /api/finance (session-gated, no-store, single-flight)
│   ├── app/api/live/{login,session,logout}/route.ts
│   ├── features/device/httpFinanceProvider.ts  # browser-safe client for /api/finance
│   ├── server/lib/       # liveAccessConfig.ts, session.ts (HMAC cookies), loginLimiter.ts, audit.ts
│   ├── server/infrastructure/investec/  # config, errors, http, auth, mapping, commitments, provider
│   └── server/api/financeRoute.test.ts  # route statuses and single-flight
│   ├── server/
│   │   ├── domain/
│   │   │   ├── finance.ts, health.ts, device.ts (model, phases, events)
│   │   │   ├── calculations.ts (budget/upcoming/savings) + calculations.test.ts
│   │   │   ├── freshness.ts (5-minute/30-second freshness) + freshness.test.ts
│   │   │   └── deviceMachine.ts (XState lifecycle) + deviceMachine.test.ts
│   │   └── infrastructure/ # financeProvider.ts, demoProvider.ts, demoData.ts + demoData.test.ts
│   └── test/             # Vitest setup
├── .env.example          # empty Investec and live access secrets (never commit values)
├── SECURITY_PRIVACY.md   # access model, data handling, retention and production gaps
├── AGENTS.md             # project source of truth
├── package.json
└── ...                   # configs and lockfile
```

Tests live beside the code they cover (`*.test.ts`, `*.test.tsx`). Domain logic has no React
dependency; the hook injects a `FinanceProvider` so component tests can use a deterministic one.

## Architecture boundaries (per AGENTS.md)

- Domain logic must not import React, Next.js UI components, or browser-only APIs.
- The device renderer receives state and renders it; it must not calculate financial health.
- User interactions dispatch explicit events to the XState device actor; the domain model stays
  React-free.
- Data providers sit behind a common interface so demo and Investec data share one app.
- Investec credentials and API calls stay server-side; secrets never reach client bundles.

## Roadmap

- M0 — foundation: tooling, docs, licence, env example, test command. Complete.
- M1 — device shell: five screens, mock data, mouse/keyboard, responsive layout. Complete.
- M2 — device behaviour: XState lifecycle, refresh/acknowledge/connection-failure tests,
  stale/no-data states and a simulated connection-loss control. Complete.
- M3 — financial simulation: pure calculations, configurable thresholds, five seeded presets,
  the seven-scenario matrix, explicit freshness and reconnect. Complete.
- M4 — Investec integration: server-side 2-legged provider, mapping, errors, safe refresh,
  opt-in live mode, `/api/finance`, a shared-code/session gate, persistent per-browser
  acknowledgements and audit/privacy documentation. Complete (production smoke pending).
- Live mode is resolved at build time (`/` is prerendered), so switching to live requires a
  rebuild/promotion rather than a runtime environment edit.
- M5 — demo and submission readiness: E2E, docs, architecture/parts list, demo video.

Later: desktop overlay (Electron is likely) and optional hardware/Wokwi simulation.

## Known gaps

- Live Investec mode is implemented and opt-in; a production live smoke and any 3-legged/consent
  flow are not implemented (the documented flow is 2-legged and requires no consent).
- Live access is a single shared operator code with a signed cookie. There are no multi-user
  accounts, per-user consent records, per-user data isolation or delegated Investec tokens.
- Acknowledgements are stored per browser in `localStorage`, not server-side; they are not
  shared between devices and disappear when site data is cleared. Commitments, budget and
  savings target are operator env settings, not user-editable stored settings.
- Audit events go to server/host logs; there is no durable, tamper-evident audit store or
  enforced retention policy in the prototype.
- No payments, transfers or money movement exist or are planned in the initial product.
- Health thresholds are provisional demo defaults (85% of budget warns; R 2,500.00 is critical)
  but are configurable and validated; the final product thresholds remain a product decision.
- Hosting, database, final health thresholds, domain/trademark availability and the desktop
  overlay are unresolved (AGENTS.md §12).
- E2E/Playwright coverage is a later milestone; confidence today comes from unit/component tests
  and the manual seven-scenario/five-screen smoke at desktop and mobile widths.

## Licence

MIT — see [LICENSE](./LICENSE).
