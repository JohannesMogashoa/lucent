# Lucent

Lucent is a personal financial companion presented through a compact desktop device. The
first deliverable is a browser-based simulator: a matte graphite device with a monochrome
OLED screen, a rotary dial and a main button, showing five fictional ZAR screens.

> Status: **Milestone 3 — financial simulation implemented.** The simulator boots to Overview,
> navigates all five screens with the dial, drag or arrow keys, refreshes with the main button or
> `R`, acknowledges alerts with a long press or `A`, and supports five demo presets plus a
> connection-loss/reconnect control. Pure calculations, configurable thresholds, seeded demo
> data and explicit freshness (5-minute stale threshold, 30-second tick, `DATA STALE` vs
> `CONNECTION LOST`/`RECONNECTING`) are in place. XState owns the device lifecycle; Investec
> integration and E2E remain later milestones (see [Known gaps](#known-gaps)).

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

| Script         | Command              | Purpose                       |
| -------------- | -------------------- | ----------------------------- |
| `dev`          | `next dev`           | development server            |
| `build`        | `next build`         | production build              |
| `start`        | `next start`         | serve the production build    |
| `lint`         | `eslint .`           | lint                          |
| `typecheck`    | `tsc --noEmit`       | TypeScript checks             |
| `test`         | `vitest run`         | run unit/component tests once |
| `test:watch`   | `vitest`             | re-run tests on change        |
| `format`       | `prettier --write .` | format                        |
| `format:check` | `prettier --check .` | verify formatting             |

Current gate: 100 tests across 10 files, plus lint, typecheck, Prettier and a production build,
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
│   ├── lib/              # format.ts (device money/time formatting)
│   ├── server/
│   │   ├── domain/
│   │   │   ├── finance.ts, health.ts, device.ts (model, phases, events)
│   │   │   ├── calculations.ts (budget/upcoming/savings) + calculations.test.ts
│   │   │   ├── freshness.ts (5-minute/30-second freshness) + freshness.test.ts
│   │   │   └── deviceMachine.ts (XState lifecycle) + deviceMachine.test.ts
│   │   └── infrastructure/ # financeProvider.ts, demoProvider.ts, demoData.ts + demoData.test.ts
│   └── test/             # Vitest setup
├── .env.example          # reserved, empty Investec variables (not used yet)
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
- M4 — Investec integration: server-side provider, mapping, errors, safe refresh.
- M5 — demo and submission readiness: E2E, docs, architecture/parts list, demo video.

Later: desktop overlay (Electron is likely) and optional hardware/Wokwi simulation.

## Known gaps

- Investec integration, authentication and server-side secrets are not implemented (M4).
- No payments, transfers or money movement exist or are planned in the initial product.
- Health thresholds are provisional demo defaults (85% of budget warns; R 2,500.00 is critical)
  but are configurable and validated; the final product thresholds remain a product decision.
- Hosting, database, final health thresholds, domain/trademark availability and the desktop
  overlay are unresolved (AGENTS.md §12).
- E2E/Playwright coverage is a later milestone; confidence today comes from unit/component tests
  and the manual seven-scenario/five-screen smoke at desktop and mobile widths.

## Licence

MIT — see [LICENSE](./LICENSE).
