# Lucent --- Agent Instructions

> Project guidance and decision record for AI coding agents working on
> Lucent. Treat this document as the current source of truth unless the
> project owner explicitly changes a decision.

## 1. Product overview

**Lucent** is a personal financial companion presented through a
compact, premium desktop device.

The central experience is not another conventional financial dashboard.
Lucent communicates a person's financial position through an ambient,
interactive device: a physical-looking screen, status light, rotary
control, button and alerts.

The first deliverable is a **browser-based device simulator**. No
physical hardware is required for the initial prototype. Hardware
simulation is acceptable for the Investec Q4 2026 Bounty Challenge.

The simulator must work with seeded demo data even when Investec
credentials or API access are unavailable.

### Product principles

-   Make financial information glanceable and understandable.
-   Make the virtual device the centrepiece of the experience, not a
    decorative accessory to a dashboard.
-   Keep the experience useful, calm and unobtrusive.
-   Use safe defaults. The initial product is informational and must not
    initiate payments or move money.
-   Clearly distinguish live data from cached, stale or simulated data.
-   Keep the architecture extensible to a future desktop overlay and,
    potentially, physical hardware.

## 2. Confirmed product and design decisions

### Name and identity

-   Product name: **Lucent**.
-   Working repository name: `lucent`.
-   Name availability, trademarks and domains have not yet been checked.
-   Visual direction: hybrid application experience --- light
    application interface surrounding a dark simulated device.

### Device industrial design

The selected direction is a **wide, low-profile desktop gadget**.

-   Shape: wide and low, similar to a premium desktop clock.
-   Finish: matte graphite.
-   Display: monochrome OLED-style screen.
-   Enclosure: compact, softly rounded and understated.
-   Controls: one rotary dial and one main tactile button.
-   Status: a restrained LED indicator, with green, amber and red
    states.
-   Branding: small, understated `LUCENT` wordmark.
-   Avoid excessive RGB lighting, gaming aesthetics, unnecessary buttons
    and visual clutter.

The physical device should feel like a premium piece of desk equipment
that could sit beside a computer monitor.

### Device interface and interactions

The planned device screens are:

1.  Overview
2.  Spending
3.  Upcoming commitments
4.  Savings progress
5.  Notifications

Expected controls:

  Control                     Behaviour
  --------------------------- ---------------------------------------
  Rotary dial clockwise       Navigate to the next screen
  Rotary dial anticlockwise   Navigate to the previous screen
  Dial press                  Select or confirm
  Main button                 Refresh financial information
  Main button long press      Acknowledge an alert
  Status LED                  Reflect financial health
  Display                     Show contextual financial information

The simulator should support mouse interaction and keyboard controls so
that it is easy to demonstrate.

### Financial health states

Financial health is separate from the device's operating lifecycle.

Financial health values:

-   `healthy`
-   `warning`
-   `critical`
-   `unknown`

Indicative meanings:

-   Healthy: financial position is within configured thresholds.
-   Warning: spending or upcoming commitments indicate a potential
    issue.
-   Critical: available funds or another configured measure has crossed
    a critical threshold.
-   Unknown: there is insufficient or unreliable information to
    calculate a trustworthy status.

Thresholds must be configurable. Do not hardcode assumptions about what
is financially healthy for every user.

### Device operating states

The device lifecycle is expected to include states such as:

-   `booting`
-   `ready`
-   `refreshing`
-   `alerting`
-   `acknowledged`
-   `disconnected`
-   `reconnecting`

A disconnected device may show its last known information, but it must
visibly identify that information as stale or last updated. Never
present stale data as live.

## 3. Technology decisions

The initial project is intentionally a single application. Do not
introduce a monorepo or separate backend service without a concrete
need.

  -----------------------------------------------------------------------
  Concern                             Decision
  ----------------------------------- -----------------------------------
  Language                            TypeScript throughout

  Web framework                       Next.js

  UI                                  React

  Routing and server endpoints        Next.js App Router and Route
                                      Handlers

  Styling                             Tailwind CSS, with CSS where useful
                                      for device detailing

  Validation                          Zod

  Device state machine                XState and `@xstate/react`

  Animation                           Motion for React, used selectively

  Icons                               `lucide-react`

  Unit/component testing              Vitest and Testing Library

  Browser/end-to-end testing          Playwright

  Hosting                             Undecided; do not lock the
                                      architecture to a provider

  Database                            Not finalised; SQLite may be used
                                      for local development if
                                      persistence is needed

  Desktop packaging                   Later milestone; Electron is the
                                      likely
                                      JavaScript/TypeScript-friendly
                                      option, subject to platform testing
  -----------------------------------------------------------------------

Do not add dependencies just because they are listed here. Add them when
the relevant feature is being implemented.

### Suggested dependency commands

``` bash
pnpm add xstate @xstate/react zod motion lucide-react

pnpm add -D vitest @testing-library/react \
  @testing-library/user-event @playwright/test
```

Zustand is optional and should not be added initially. React state and
XState should be sufficient for the first simulator.

## 4. Architecture guidelines

Keep the core business and device logic independent of React, the
browser and any hardware implementation.

The intended conceptual separation is:

-   **Domain:** financial concepts, calculations, thresholds, device
    state and domain events.
-   **Application:** use cases and orchestration, such as refreshing
    financial data or acknowledging an alert.
-   **Infrastructure:** Investec API access, demo data, persistence and
    external integrations.
-   **Presentation:** Next.js pages, React components, device rendering
    and simulation controls.

Suggested starting structure (adapt to the generated Next.js project
rather than creating empty folders prematurely):

``` text
lucent/
├── public/
├── src/
│   ├── app/
│   │   ├── api/
│   │   ├── dashboard/
│   │   └── page.tsx
│   ├── components/
│   ├── features/
│   │   ├── device/
│   │   ├── finances/
│   │   ├── budgets/
│   │   └── alerts/
│   ├── server/
│   │   ├── domain/
│   │   ├── application/
│   │   └── infrastructure/
│   └── lib/
├── docs/
├── tests/
├── .env.example
├── README.md
├── AGENTS.md
└── LICENSE
```

### Architectural rules

1.  The financial engine must not import React, Next.js UI components or
    browser-only APIs.
2.  Device behaviour must be testable without rendering the UI.
3.  The device renderer should receive state and render it; it should
    not calculate financial health itself.
4.  User interactions should dispatch explicit actions/events to the
    device controller or state machine.
5.  Financial data providers should sit behind a common interface so
    demo and Investec data can power the same application.
6.  Keep Investec credentials and API calls on the server. Never expose
    secrets in client-side bundles.
7.  Validate external input and provider responses.
8.  Avoid premature abstractions, unnecessary packages and speculative
    infrastructure.
9.  Prefer small, readable modules and straightforward TypeScript over
    clever abstractions.
10. Keep domain logic deterministic and cover it with automated tests.

## 5. Simulation requirements

The first prototype is a custom browser-based simulator built with
React, SVG and CSS. Wokwi is optional and is not a prerequisite.

### Device simulator

Implement:

-   A wide, low-profile matte graphite enclosure.
-   A recessed monochrome OLED-style display.
-   A rotary dial with visible rotation feedback.
-   A main button with press feedback.
-   A green/amber/red status indicator.
-   Five navigable device screens.
-   Mouse and keyboard controls.
-   Responsive layout suitable for a desktop browser.
-   A separate simulation control panel for changing scenarios.

Use SVG for precise device details where it is useful. Use CSS for
enclosure materials, screen treatment, shadows, lighting and responsive
sizing. Use Motion selectively for transitions and tactile feedback.

### Simulation scenarios

The demo environment should make it easy to trigger at least these
scenarios:

  -----------------------------------------------------------------------
  Scenario                            Expected response
  ----------------------------------- -----------------------------------
  Healthy financial position          Green status and normal overview

  Spending warning                    Amber status and warning
                                      notification

  Low available balance               Red status and critical warning

  Upcoming debit or commitment        Reminder displayed

  Savings milestone                   Positive milestone indication

  Banking/API unavailable             Connection warning and last-known
                                      data clearly marked

  Connection restored                 Refresh and return to current data
  -----------------------------------------------------------------------

Scenario controls are for demonstration and testing. They must not be
confused with real banking actions.

### Demo data

-   Provide realistic but fictional seeded data.
-   Label demo mode clearly.
-   Never use real personal banking information as seed data.
-   Keep demo and live data distinguishable in the UI and API.
-   The prototype must remain demonstrable without Investec credentials.

## 6. Investec integration

Investec integration is planned after the device shell and financial
simulation work.

-   Introduce an Investec provider behind the same provider abstraction
    as the demo provider.
-   Keep authentication and API requests server-side.
-   Store secrets in environment variables or an appropriate secret
    store.
-   Provide an `.env.example` containing variable names and safe
    placeholders only.
-   Do not commit credentials, access tokens, account numbers or real
    transaction data.
-   Handle API errors, timeouts, rate limits and reconnection.
-   Make refresh operations safe against duplicate events.
-   Clearly show the last successful update time and whether displayed
    data is stale.
-   Start with read-only account and transaction data.
-   Do not implement payments or money movement in the initial product.

The exact Investec endpoints, authentication flow and API capabilities
must be verified against current official documentation before
implementation. Do not invent endpoint paths, scopes or response fields.

## 7. Desktop overlay and hardware direction

A desktop overlay is part of the longer-term product direction, but it
is not required for the first browser simulator milestone.

-   The future desktop experience should reuse the same device state and
    financial logic.
-   Electron is a likely option because the project is
    TypeScript/JavaScript-based.
-   Test always-on-top behaviour and window management on the actual
    target operating systems.
-   The developer environment is Fedora Linux with Wayland. Do not
    assume Electron always-on-top behaviour will work identically on
    Wayland; validate it on the target machine.
-   Physical hardware is not required for the bounty prototype.
-   Wokwi may later be used to demonstrate a plausible ESP32, OLED,
    rotary encoder and LED implementation.
-   Web Serial may be explored later, but browser support and
    secure-context requirements must be checked.

## 8. Security, privacy and safety

Lucent handles sensitive financial information. Security is a core
requirement, not a final polish task.

-   Keep API credentials and tokens server-side.
-   Never log secrets, full account numbers or unnecessary personal
    financial details.
-   Use fictional data in screenshots, tests, fixtures and demo
    recordings.
-   Do not expose payment or transfer functionality.
-   Do not initiate financial actions from a model suggestion, device
    interaction or simulation event.
-   Make data freshness and connection status visible.
-   Validate and sanitise data crossing application boundaries.
-   Use safe defaults and fail closed when required data is missing or
    invalid.
-   Document what data is stored, where it is stored and how it is
    protected.
-   Avoid collecting or retaining more financial data than the feature
    needs.

## 9. Investec Q4 2026 Bounty context

Challenge: **Make Money Move**.

The intended submission should demonstrate a useful experience
connecting Investec financial data/API capabilities to a device or
device-like experience. Hardware simulation is acceptable.

Known submission expectations from the project planning:

-   Public GitHub repository.
-   MIT licence.
-   Reproducible setup instructions.
-   README and source code.
-   Architecture diagram.
-   Parts list with quantities and estimated costs, even if the
    prototype is virtual.
-   Simulator links/build files where applicable.
-   Security and privacy notes.
-   Knowledge notes in `KNOWLEDGE.md` or the README.
-   Screenshot, render or photo of the prototype.
-   Demo video of no more than three minutes.

The challenge deadline recorded during planning was **10 January 2027 at
23:59 SAST**. Re-check the official bounty page for any changes before
submission.

The judging criteria recorded during planning were:

-   Real-world value: 25%
-   Investec integration: 25%
-   Technical execution: 15%
-   Creativity: 15%
-   Security, privacy and safety: 10%
-   Documentation and demo: 10%

Official bounty page:
https://investec.gitbook.io/programmable-banking-community-wiki/get-building/build-events/q4-2026-bounty-challenge-or-make-money-move

Investec API reference: https://developer.investec.com/api-reference

## 10. Development milestones

Work in small, demonstrable increments.

### Milestone 0 --- Project foundation

-   Initialise the Next.js TypeScript application.
-   Confirm local development and build commands.
-   Set up linting, formatting and test commands.
-   Add README, MIT licence and `.env.example`.
-   Keep hosting provider undecided.

### Milestone 1 --- Device shell

-   Implement the wide graphite device enclosure.
-   Implement monochrome OLED-style display.
-   Implement status indicator, rotary dial and main button.
-   Implement the five mock-data screens.
-   Add mouse and keyboard interactions.
-   Ensure responsive presentation.

### Milestone 2 --- Device behaviour

-   Introduce XState.
-   Model device lifecycle and transitions.
-   Connect user interactions to explicit events.
-   Test navigation, refresh, alert acknowledgement and connection
    failure.

### Milestone 3 --- Financial simulation

-   Define financial domain models.
-   Implement deterministic calculations and configurable thresholds.
-   Add seeded demo data and scenario controls.
-   Verify all scenarios with unit tests.
-   Make data freshness explicit.

### Milestone 4 --- Investec integration

-   Verify current official API documentation.
-   Implement server-side authentication and data provider.
-   Map provider responses into internal domain models.
-   Add error handling and safe refresh behaviour.
-   Keep demo mode available.

### Milestone 5 --- Demo and submission readiness

-   Refine visual design and interaction.
-   Add end-to-end tests.
-   Document setup, architecture, security and privacy.
-   Prepare architecture diagram and parts/cost list.
-   Record a concise demo.
-   Verify public repository and MIT licence.

### Later milestone --- Desktop overlay

-   Package the shared experience with Electron if appropriate.
-   Validate window behaviour on Fedora/Wayland.
-   Reuse the same financial and device logic.
-   Do not block the browser prototype on desktop packaging.

## 11. Working agreement for AI coding agents

When working in this repository:

1.  Read this file before making changes.
2.  Inspect the existing repository and current implementation before
    proposing or editing files.
3.  Preserve confirmed decisions unless the project owner explicitly
    changes them.
4.  Do not silently introduce a different language, framework, hosting
    provider or architecture.
5.  Do not implement speculative features that are not needed for the
    current milestone.
6.  Explain important trade-offs briefly before substantial
    architectural changes.
7.  Prefer completing one milestone or a small vertical slice at a time.
8.  Add or update tests for domain logic and meaningful interactions.
9.  Run relevant tests, linting and build checks after changes. Report
    commands and results accurately.
10. Never claim a command, test, deployment or integration succeeded
    unless it was actually run and verified.
11. Do not invent Investec API behaviour. Verify it against official
    documentation.
12. Do not add real credentials or personal financial data to the
    repository.
13. Keep README and setup instructions aligned with the actual
    implementation.
14. If a decision is genuinely unresolved, identify it and ask only when
    it blocks progress. Otherwise choose the smallest reversible option
    and document it.

## 12. Current unresolved decisions

Do not assume these have been decided:

-   Final hosting/deployment provider.
-   Database and production persistence strategy.
-   Whether the product will support users other than the initial
    developer/demo user.
-   Final financial health formulas and default thresholds.
-   Final device dimensions and exact physical controls.
-   Whether desktop packaging will use Electron or another option.
-   Whether a Wokwi hardware simulation will be included in the final
    submission.
-   Domain and trademark availability for Lucent.

------------------------------------------------------------------------

# Starting prompt for an AI coding agent

Use the following prompt when opening the Lucent repository in Codex or
another coding agent:

> You are the lead engineer helping me build **Lucent**, a premium
> desktop financial companion. First, read `AGENTS.md` completely and
> treat it as the source of truth for the product vision, confirmed
> decisions, architecture, technology choices, security requirements and
> development milestones.
>
> We are beginning with **Milestone 0 --- Project foundation** and
> **Milestone 1 --- Device shell**.
>
> Before changing anything:
>
> 1.  Inspect the repository structure, package manager, installed
>     dependencies and existing source code.
> 2.  Identify what has already been implemented and what is missing.
> 3.  Compare the current state with `AGENTS.md`.
> 4.  Give me a concise implementation plan in small steps. Do not
>     overwrite existing work unnecessarily.
>
> Then implement the first useful vertical slice of the device shell:
>
> -   A wide, low-profile, matte graphite desktop device.
> -   A recessed monochrome OLED-style display.
> -   A restrained status LED with healthy, warning and critical states.
> -   An interactive rotary dial with clockwise and anticlockwise
>     navigation.
> -   A main button with refresh behaviour.
> -   Five screens: Overview, Spending, Upcoming Commitments, Savings
>     and Notifications.
> -   Fictional mock financial data, clearly identified as demo data.
> -   Mouse and keyboard interactions.
> -   A responsive light application workspace around the dark device.
>
> Keep the implementation in TypeScript and React using the existing
> Next.js App Router project. Use Tailwind CSS and CSS/SVG where
> appropriate. Do not add unnecessary dependencies. Do not integrate
> Investec yet, do not implement payments, and do not introduce a
> desktop app or hardware dependency.
>
> Keep device presentation separate from financial calculations and
> device behaviour. The financial engine must not depend on React. Add
> tests for meaningful device interactions and domain logic as it is
> introduced.
>
> Work incrementally. After implementation, run the relevant lint, test
> and build commands. Report:
>
> -   Files created or changed.
> -   Important design and architecture decisions.
> -   Dependencies added and why.
> -   Tests and commands actually executed, including failures.
> -   Any remaining gaps against Milestone 1.
> -   The exact command I should run to launch Lucent locally.
>
> Do not claim that anything works unless you have verified it. If the
> repository differs from the assumptions in this prompt, adapt to the
> actual project while preserving the decisions in `AGENTS.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
