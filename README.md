# Lucent

Lucent is a personal financial companion presented through a compact desktop device. The
first deliverable is a browser-based simulator; this repository currently contains the
project foundation, not the device yet.

> Status: Milestone 0 (project foundation). The device shell, screens, demo data, and
> Investec integration are later milestones and are not implemented here.

## What it is / is not

- Is: a calm, glanceable view of fictional personal finance data, with demo or live data
  clearly distinguished.
- Is not: a payments or transfer product. Lucent will not initiate or move money.
- No real account data, credentials, or personal financial information are stored in this
  repository. All current data is fictional or absent.

## Stack

- Next.js 16 (App Router), React 19, TypeScript (strict)
- Tailwind CSS 4
- ESLint 10 with `eslint-config-next`
- Vitest + Testing Library for unit/component tests (Playwright/E2E is a later milestone)
- Prettier with `prettier-plugin-tailwindcss`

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

## Project structure

```text
.
├── src/
│   ├── app/        # App Router: layout, page, globals.css, favicon
│   ├── lib/        # small pure helpers (formatZar)
│   └── test/       # Vitest setup
├── AGENTS.md       # project source of truth
├── package.json
└── ...             # existing configs and lockfile
```

Later milestones add `src/components/`, `src/features/`, and `src/server/`; they are not
present in M0 and are not claimed here.

## Demo data and privacy

Current and future demo data are fictional and labelled. No credentials belong in the
repository. `.env.example` documents reserved, empty Investec variables for a later
server-side integration; never commit real secrets. Keep Investec credentials and API calls
server-side in the integration milestone.

## Architecture boundaries (per AGENTS.md)

- Domain logic must not import React, Next.js UI components, or browser-only APIs.
- The device renderer receives state and renders it; it must not calculate financial health.
- User interactions dispatch explicit events to a device controller/state machine.
- Data providers sit behind a common interface so demo and Investec data share one app.
- Investec credentials and API calls stay server-side; secrets never reach client bundles.

## Roadmap

- M0 — foundation (this milestone): tooling, docs, licence, env example, test command.
- M1 — device shell: five screens, mock data, mouse/keyboard, responsive layout.
- M2 — device behaviour: XState lifecycle, refresh/acknowledge/connection-failure tests.
- M3 — financial simulation: domain models, deterministic calculations, thresholds, scenarios.
- M4 — Investec integration: server-side provider, mapping, errors, safe refresh.
- M5 — demo and submission readiness: E2E, docs, architecture/parts list, demo video.

Later: desktop overlay (Electron is likely) and optional hardware/Wokwi simulation.

## Known gaps

- No device UI, financial calculations, auth, database, or Investec integration yet.
- Disconnected/stale data handling is not implemented (M3/M4).
- Hosting, database, and final health thresholds are unresolved (AGENTS.md §12).
- E2E/Playwright coverage is a later milestone; M0 confidence comes from tooling and unit tests.

## Licence

MIT — see [LICENSE](./LICENSE).
