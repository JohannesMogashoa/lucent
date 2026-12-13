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
