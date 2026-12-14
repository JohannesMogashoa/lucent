# Security and privacy

Status: prototype controls for the browser simulator and the opt-in Investec live
mode. This document records the design and its limits; it is not legal advice.
Have POPIA/legal review before any production use with real personal data.

## Scope and data model

Lucent is a read-only financial companion. It never initiates or moves money.
The browser simulator uses fictional demo data by default. Live mode, when enabled,
reads account balances and posted transactions from Investec through a server-side
provider. It does not store a transaction history, account list or user profile in
this repository.

Data classification:

- Demo data: fictional, seeded, and clearly labelled `DEMO`.
- Live data: personal financial data (account balances, transactions, commitments)
  held in memory by the server provider and returned to an authenticated browser
  session. It is not persisted by Lucent.
- Credentials: Investec client ID/secret/API key, the live access token and the
  session signing secret. All are server-side environment/secret-store values.

## Live access authentication

Live mode requires two deployment secrets:

- `INVESTEC_ACCESS_TOKEN`: a high-entropy shared access code for the operator.
- `INVESTEC_SESSION_SECRET`: a high-entropy secret used only to sign session
  cookies.

`GET /api/live/session` reports whether the browser has a valid session.
`POST /api/live/login` accepts the access code, compares it with a SHA-256 digest
using a timing-safe comparison, and on success sets an HttpOnly, Secure (in
production), SameSite=Strict session cookie with an 8-hour expiry. The cookie
value is an HMAC-signed expiry payload; it contains no personal data and no
server-side session table. `POST /api/live/logout` clears it. Because sessions
are stateless, logout clears the browser cookie but a copied cookie value remains
valid until its 8-hour expiry; immediate revocation of a copied session would
require a server-side session version or revocation list.

`GET /api/finance` refuses requests without a valid session with `401`. It does
not fall back to demo at runtime. Live access is fail-closed: if either secret is
missing or too short, login and session checks return `503` and the UI says live
access is not configured.

This is a single-operator shared access code, not multi-user authentication. It
does not provide per-user accounts, consent records, per-user data isolation or
delegated Investec tokens. Those remain product/legal decisions.

Login attempts are rate limited per client IP in an in-memory limiter (5 failures
per 5 minutes per instance). It is a brute-force mitigation, not a global WAF;
multi-instance deployments need a shared limiter or platform rate limiting. Ensure
the proxy overwrites `X-Forwarded-For` (or use a trusted platform header), because a
client-supplied value would otherwise let an attacker rotate past the per-IP limit.
Login and logout require a same-origin `Origin`/`Host` pair.

## Acknowledgement persistence

Acknowledged notification IDs are stored in the browser's `localStorage` under a
single versioned key. IDs are stable for live alerts, so an acknowledged alert
stays acknowledged when a refreshed snapshot arrives. The store contains only
notification IDs (no balances, transactions or account numbers), is scoped to that
browser/profile, and is not synchronized between devices. Clearing site data
removes it. If storage is unavailable or full, acknowledgements apply for the
current session but may not survive reload.

This is a deliberate prototype tradeoff, not a server-side user store. Production
should move acknowledgements and settings to a user-scoped, audited store.

Acknowledgements are keyed by notification ID. Live IDs are stable while a
condition is active; if a condition resolves and later reuses the same ID, the
stored acknowledgement may still apply. A production implementation should key
acknowledgements to an occurrence/version or clear them when the condition
resolves.

## Audit logging

Security-relevant events are written as one structured JSON line per event:

`timestamp`, `event` (`live_login`, `live_logout`, `live_session`, `finance_access`),
`outcome`, HTTP `status`, and optional `durationMs`.

They deliberately do not include access codes, session cookies, tokens, account
numbers, balances, transaction descriptions or personal data. In the prototype
they go to the server process console/host logs; retention and shipping depend on
the deployment. There is no tamper-evident audit store yet. Production should
ship these events to a central log/observability system with a defined retention
and access policy.

## POPIA-aligned principles

The design aims to support the POPIA principles below; legal sign-off is required.

- Accountability: documented purpose, access control, audit events and a named
  operator/deployment owner.
- Processing and purpose limitation: read-only display of account/transaction data
  for the device overview; no selling, advertising or unrelated use.
- Information quality: data comes from Investec; Lucent derives notifications and
  freshness but does not alter source records.
- Openness: the privacy/security model is documented here; live data is labelled
  and the source is shown on device screens.
- Security safeguards: transport TLS in deployment, HttpOnly/Secure/SameSite
  cookies, HMAC-signed sessions, timing-safe credential comparison, input
  validation, fail-closed errors, `no-store` responses, and no secrets in client
  bundles.
- Data subject participation: the operator can lock the session and clear browser
  acknowledgements. Multi-user access/correction/erasure workflows are not built.

## Retention and storage

- Session cookie: 8 hours, then the browser stops sending it; the server validates
  expiry. Logout clears it immediately.
- Audit lines: governed by the host/logging policy. The code does not define a
  retention period; set one in deployment (a 30-day default is a reasonable
  starting point for a prototype, subject to legal review).
- Acknowledgements: `localStorage` until the user clears site data or the browser
  evicts it. No server copy.
- No financial history, settings database or audit database is retained by Lucent
  in this prototype. Commitments, budget and savings target are operator
  configuration values (environment settings), not per-user stored data.

## Third parties and hosting

Investec's API is the source of live financial data; the hosting provider runs the
Next.js server and stores its own logs. Lucent does not add analytics, advertising
or tracking scripts. Demo data is fictional and contains no real personal
information. When real data is used, the deployment's data-location, processor
and incident processes must be documented separately.

## Incident response

A suspected credential, session or data exposure should be handled by rotating
`INVESTEC_ACCESS_TOKEN` and `INVESTEC_SESSION_SECRET`, invalidating sessions by
rotation/deployment, reviewing audit/host logs, and following the organisation's
POPIA breach-assessment and notification process. Do not log or paste secrets
while investigating.

## Production gaps before real users

- Multi-user accounts, consent, per-user Investec linkage and data isolation.
- Server-side user settings, acknowledgements and durable audit/history storage.
- Centralized rate limiting/WAF, CSP/HSTS headers, dependency and penetration
  testing, and formal backup/restore if persistence is added.
- Independent security review and POPIA legal review.
