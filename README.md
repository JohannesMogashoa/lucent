# Lucent

Lucent is a personal financial companion presented through a compact desktop device. The
first deliverable is a browser-based simulator: a matte graphite device with a monochrome
OLED screen, a rotary dial and a main button, showing five fictional ZAR screens.

> Status: **Milestone 2 — device behaviour implemented.** The simulator boots to Overview,
> navigates all five screens with the dial or arrow keys, refreshes with the main button or `R`,
> acknowledges alerts with a long press or `A`, and handles a simulated connection loss with a
> stale banner (last-known data) or a no-data panel. XState owns the device lifecycle; the full
> scenario matrix, Investec integration and E2E are later milestones (see [Known gaps](#known-gaps)).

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

Current gate: 55 tests across 7 files, plus lint, typecheck, Prettier and a production build,
all passing.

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

The panel's **Simulate connection loss** control is demo-only: it disconnects the device and
shows a `CONNECTION LOST` banner over the last-known data. The main button or **Reconnect**
retries. If the very first load never succeeds, the device shows an `OFFLINE` / no-data panel
instead of a stale banner.

## Demo data and scenarios

- Fictional ZAR data for two accounts (Everyday cheque and an Emergency fund), four upcoming
  commitments, a savings goal, a R 10,000.00 monthly budget and three notifications per preset.
  The emergency fund is R 96,400.00 of a R 150,000.00 goal.
- Three demo presets: **Healthy** (green, spending on track), **Spending warning** (amber,
  budget at 87%) and **Low balance** (red, R 1,250.00 available).
- Demo mode is labelled in the app header, on every device screen (`DEMO · <timestamp>`) and in
  the scenario panel (`Simulated`). Data is generated from the current date, so commitments and
  relative days stay realistic; fixed-date tests are deterministic.
- A **Simulate connection loss** control demonstrates the stale state: the device keeps showing
  last-known data with a `CONNECTION LOST` banner and the simulated reason; retry with the main
  button or **Reconnect**. The no-data panel is covered by component tests when the first load
  fails.
- The demo provider is behind the `FinanceProvider` interface, so a live provider can replace it
  without changing the device or domain code.

## Project structure

```text
lucent/
├── public/
├── src/
│   ├── app/              # App Router: layout, page, globals.css, favicon
│   ├── components/       # DemoBadge, KeyboardHelp, ScenarioPanel
│   ├── features/device/
│   │   ├── Device.tsx        # renderer: enclosure, display, dial, button, LED, stale banner
│   │   ├── Simulator.tsx     # composition: device + scenario panel + keyboard help
│   │   ├── useSimulator.ts   # XState actor wiring: boot, load, refresh, presets
│   │   ├── device.module.css
│   │   ├── screens/          # Overview, Spending, Commitments, Savings, Notifications
│   │   ├── useSimulator.test.tsx
│   │   └── Simulator.test.tsx
│   ├── lib/              # format.ts (device money/time formatting)
│   ├── server/
│   │   ├── domain/
│   │   │   ├── finance.ts, health.ts, device.ts (model, phases, events)
│   │   │   └── deviceMachine.ts (XState lifecycle) + deviceMachine.test.ts
│   │   └── infrastructure/ # financeProvider.ts, demoProvider.ts, demoData.ts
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
- M3 — financial simulation: full scenario matrix, deterministic calculations, thresholds,
  stale/disconnected data and reconnect.
- M4 — Investec integration: server-side provider, mapping, errors, safe refresh.
- M5 — demo and submission readiness: E2E, docs, architecture/parts list, demo video.

Later: desktop overlay (Electron is likely) and optional hardware/Wokwi simulation.

## Known gaps

- The full seven-scenario matrix is not implemented; the demo exposes three presets plus a
  simulated connection loss. A failed refresh shows a stale banner with last-known data (or a
  no-data panel when nothing has loaded) and the error; retry with the main button or Reconnect.
- Investec integration, authentication and server-side secrets are not implemented (M4).
- No payments, transfers or money movement exist or are planned in the initial product.
- Health thresholds are provisional demo defaults (85% of budget warns; R 2,500.00 is critical)
  and must stay configurable.
- Hosting, database, final health thresholds, domain/trademark availability and the desktop
  overlay are unresolved (AGENTS.md §12).
- E2E/Playwright coverage is a later milestone; confidence today comes from unit/component tests
  and manual smoke checks.

## Licence

MIT — see [LICENSE](./LICENSE).
