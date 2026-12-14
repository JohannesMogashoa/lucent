# Investec Private Bank API — contract spike (Task 1)

Status: **complete** (2026-12-14). Live sandbox smoke performed against the official
Investec sandbox with the sandbox credentials published on the developer portal.
No credentials, tokens or full account numbers are stored in this repository.

## Sources and access date

- SA Private Bank API reference (v1.0.1, OAS 3.0.0):
  https://developer.investec.com/api-reference/SA%20PB%20Account%20Information
  — accessed 2026-12-14 (quickstart, authentication, sandbox and account information sections).
- Live calls against `https://openapisandbox.investec.com` — performed 2026-12-14.

## Decision

**2-legged OAuth 2.0 client credentials is supported for the intended personal/Private Bank
account setup, and it works against the sandbox.** The quickstart states it is "for users of
2 legged OAuth" and that 3-legged OAuth "is intended for third party integrations"; the
authentication section describes 2-legged as "using your own credentials (most common option)"
and 3-legged as "for third parties … You must be an approved third party".

No user consent, authorisation code or redirect flow is required for M4. M4 therefore uses a
single-server-client token cache and never requests user consent.

## Exact contract as observed live

### Token

```
POST {base}/identity/v2/oauth2/token
Authorization: Basic base64(client_id:client_secret)
x-api-key: <api key>
Content-Type: application/x-www-form-urlencoded
Accept: application/json

grant_type=client_credentials
```

Observed success (200):

```json
{
  "access_token": "<redacted>",
  "token_type": "Bearer",
  "expires_in": 1799,
  "scope": "accounts balances beneficiarypayments transactions transfers"
}
```

- Token lifetime ≈ 30 minutes (1799 s), matching the documented "valid for 30 minutes".
- The sandbox token request carries `accounts`, `balances` and `transactions` scopes.
- No refresh token is issued; refresh means requesting a new token after `expires_in`.

### Accounts

```
GET {base}/za/pb/v1/accounts
Authorization: Bearer <token>
Accept: application/json
```

Observed envelope (8 accounts in the sandbox):

```json
{
  "data": {
    "accounts": [
      {
        "accountId": "<redacted>",
        "accountNumber": "<redacted>",
        "accountName": "Mr Smith",
        "referenceName": "Mr Smith Main",
        "productName": "Private Bank Account",
        "kycCompliant": true,
        "profileId": "<redacted>",
        "profileName": "Profile A"
      }
    ]
  },
  "links": { "self": "<redacted>" },
  "meta": { "totalPages": 1 }
}
```

- `data.accounts[]` fields: `accountId`, `accountNumber`, `accountName`, `referenceName`,
  `productName`, `kycCompliant`, `profileId`, `profileName`.
- **No balances, no balances array, no `accountType` field** in this API version, matching
  the plan's assumption.
- `productName` is a product label, not a kind: observed values are `Private Bank Account`,
  `Cash Management Account`, `Investec Youth Account`, `PrimeSaver`, `MoneyFund Tracker`.
  Savings-like products are `PrimeSaver` and `MoneyFund Tracker`; the remaining products are
  transactional/cheque-like. The mapper classifies on an explicit savings keyword list and
  fails closed if there is no transactional (cheque) account.

### Balance

```
GET {base}/za/pb/v1/accounts/{accountId}/balance
Authorization: Bearer <token>
Accept: application/json
```

Observed:

```json
{
  "data": {
    "accountId": "<redacted>",
    "currentBalance": 33607.16,
    "availableBalance": 33607.16,
    "budgetBalance": 0,
    "straightBalance": 0,
    "cashBalance": 0,
    "currency": "ZAR"
  },
  "links": {},
  "meta": {}
}
```

- `currentBalance` and `availableBalance` are **decimal ZAR amounts with 2 decimals** (e.g.
  `33607.16`), not cents. `currency` is the ISO code (`ZAR`).
- Other optional fields: `budgetBalance`, `straightBalance`, `cashBalance`.
- `availableBalance ?? currentBalance` is used by the mapper; either may be `0`, but never null
  or non-numeric.

### Transactions

```
GET {base}/za/pb/v1/accounts/{accountId}/transactions
Authorization: Bearer <token>
Accept: application/json
```

Query parameters confirmed against the sandbox:

| Parameter | Behaviour |
| --- | --- |
| `fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD` | **Supported** and honoured (Dec 1–14 returned 49 of 263 items). |
| `from=` / `to=` | **Ignored** (returned the full history) — not used. |
| `includePending=true` | Supported; merges `PENDING` items into the same `data.transactions` array. |

Observed envelope:

```json
{
  "data": { "transactions": [ { "…": "…" } ] },
  "links": {},
  "meta": { "totalPages": 1 }
}
```

Posted-transaction field names (observed, 263 items for one account):

| Field | Type | Meaning / use |
| --- | --- | --- |
| `uuid` | string | Stable transaction id; unique across items (observed 263/263 unique). |
| `type` | string | `DEBIT` / `CREDIT` — **the sign indicator**. |
| `transactionType` | string | Category hint (`CardPurchases`, `ATMWithdrawals`, …); may be `null`. |
| `status` | string | `POSTED` / `PENDING`. |
| `description` | string | Free-text description/merchant text. |
| `amount` | number | **Decimal ZAR, always a positive magnitude** (e.g. `237.29`); the sign comes from `type`. |
| `transactionDate` | string | `YYYY-MM-DD` (the date to use). |
| `postingDate` / `valueDate` / `actionDate` | string \| null | Accounting/value/action dates; may be null for pending items. |
| `postedOrder` | number | Ordering key; `0` for pending items. |
| `runningBalance` | number | Decimal balance after the item. |
| `accountId` | string | Owning account. |
| `cardNumber` | string | Masked card number (not used). |

Observed distribution for one account: 250 `DEBIT`, 13 `CREDIT`, 263 `POSTED`, and 3 extra
`PENDING` with `includePending=true` (amount `999`, `uuid: ""`, `postedOrder: 0`, dates `null`).

**Amount units correction:** the plan assumed posted transactions might be integer cents.
Live data shows posted `amount` is **decimal ZAR** like balances (`237.29`, `550`), while a
pending item is an integer (`999`). The mapper therefore:

- converts posted amounts as decimal ZAR → integer cents, and
- excludes pending transactions by default, because their unit and id are not stable
  (empty `uuid`, integer `amount`, no posting dates). Pending data can be added later only
  after its unit is confirmed.

### Pagination and paging metadata

- Responses carry `meta.totalPages` and `links` (observed `{"totalPages": 1}`).
- The sandbox returned a full history (263 items) in a single page for the default call.
- M4 fetches the current month with `fromDate`/`toDate`, and keeps at most the latest 500
  items per account (newest first by `postedOrder`/`transactionDate`), so paging behaviour
  beyond the sandbox page is bounded and fail-closed rather than silently truncated.

### Errors and rate limits

- Token failures map to `authentication_failed` (401/403); the quickstart lists 401 for bad
  credentials and 403 for a missing `accounts` scope on the key.
- HTTP 429 is treated as `rate_limited` with `Retry-After` when present.
- M4 does not claim a published rate-limit number: the developer page reviewed here states no
  quota. The adapter therefore uses one attempt per call, a single retry only on 408/5xx and
  network errors, a 10 s timeout, concurrency 2 per account, and a 20-account cap.

## Redacted sample

Token response: `access_token` redacted; `token_type: Bearer`, `expires_in: 1799`.
Accounts: one entry shown above with `accountId`/`accountNumber`/`profileId` redacted.
Balance: `currentBalance`/`availableBalance` `33607.16`, `currency` `ZAR`.
Transactions: one posted debit `type: DEBIT`, `amount: 237.29`, `status: POSTED`,
`transactionDate: 2026-09-14`, `uuid` redacted; one credit `type: CREDIT`, `amount: 550`,
`transactionType: ATMWithdrawals`. No credentials or full account numbers are included.

## Open items / limits

- Production credentials and a production smoke were not available; the production base URL
  is taken from the official docs (`https://openapi.investec.com`).
- Live smoke against production is **pending** (no production entitlement).
- Rate limits and data-retention rules are not documented on the reviewed page; assume
  conservative concurrency until confirmed.
- Commitments, the monthly budget and the savings target are not exposed by these endpoints;
  M4 uses the local settings documented in `README.md` and `src/server/infrastructure/investec/commitments.ts`.