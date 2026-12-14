import { afterEach, describe, expect, it, vi } from "vitest";
import { createInvestecProvider } from "./createInvestecProvider";
import type { InvestecConfig } from "./config";
import { parseAccountsResponse, type RawAccount } from "./types";
import { parseTransactionsResponse, type RawTransaction } from "./types";

const CONFIG: InvestecConfig = {
  clientId: "client-id",
  clientSecret: "client-secret",
  apiKey: "api-key",
  environment: "sandbox",
  baseUrl: "https://sandbox.test",
  tokenUrl: "https://sandbox.test/identity/v2/oauth2/token",
  accountsUrl: "https://sandbox.test/za/pb/v1/accounts",
  timeoutMs: 1000,
  monthlyBudgetCents: 1_000_000,
  savingsGoalTargetCents: 15_000_000,
};

const ACCOUNTS: RawAccount[] = parseAccountsResponse({
  data: {
    accounts: [
      { accountId: "acc-cheque", accountName: "Everyday", productName: "Private Bank Account" },
      { accountId: "acc-savings", accountName: "Emergency fund", productName: "PrimeSaver" },
    ],
  },
});

const ALL_TRANSACTIONS = parseTransactionsResponse({
  data: {
    transactions: [
      {
        accountId: "acc-cheque",
        type: "DEBIT",
        status: "POSTED",
        description: "Car payment",
        amount: 1650,
        transactionDate: "2026-12-10",
        uuid: "c1",
        transactionType: "DirectDebits",
        postedOrder: 1,
      },
      {
        accountId: "acc-cheque",
        type: "DEBIT",
        status: "POSTED",
        description: "Old debit",
        amount: 900,
        transactionDate: "2026-11-30",
        uuid: "c2",
        postedOrder: 2,
      },
      {
        accountId: "acc-cheque",
        type: "DEBIT",
        status: "PENDING",
        description: "Pending",
        amount: 999,
        transactionDate: "2026-12-14",
        uuid: "",
        postedOrder: 0,
      },
      {
        accountId: "acc-savings",
        type: "CREDIT",
        status: "POSTED",
        description: "Transfer to savings",
        amount: 3000,
        transactionDate: "2026-12-05",
        uuid: "s1",
        transactionType: "Savings transfer",
        postedOrder: 3,
      },
    ],
  },
});

const TRANSACTIONS: Record<string, RawTransaction[]> = Object.fromEntries(
  ["acc-cheque", "acc-savings"].map((accountId) => [
    accountId,
    ALL_TRANSACTIONS.filter((transaction) => transaction.accountId === accountId),
  ]),
);

function installMock(
  options: {
    tokenStatus?: number;
    accounts?: RawAccount[];
    balances?: Record<string, number>;
    transactions?: Record<string, unknown[]>;
  } = {},
) {
  const fetchMock = vi.fn(async (url: string) => {
    const parsed = new URL(url);
    if (parsed.pathname.endsWith("/identity/v2/oauth2/token")) {
      const status = options.tokenStatus ?? 200;
      return status === 200
        ? jsonResponse(200, { access_token: "token-1", token_type: "Bearer", expires_in: 1800 })
        : jsonResponse(status, { error: "invalid_client" });
    }
    if (parsed.pathname.endsWith("/za/pb/v1/accounts")) {
      return jsonResponse(200, { data: { accounts: options.accounts ?? ACCOUNTS } });
    }
    const match = parsed.pathname.match(/\/za\/pb\/v1\/accounts\/([^/]+)\/(balance|transactions)$/);
    if (!match) return jsonResponse(404, { error: "not found" });

    const accountId = decodeURIComponent(match[1]!);
    if (match[2] === "balance") {
      const amount = options.balances?.[accountId] ?? 0;
      return jsonResponse(200, {
        data: { accountId, currentBalance: amount, availableBalance: amount, currency: "ZAR" },
      });
    }
    return jsonResponse(200, {
      data: { transactions: options.transactions?.[accountId] ?? TRANSACTIONS[accountId] ?? [] },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    json: async () => body,
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createInvestecProvider", () => {
  it("maps a full token -> accounts -> balances -> transactions flow", async () => {
    installMock({ balances: { "acc-cheque": 18_450, "acc-savings": 96_400 } });
    const provider = createInvestecProvider(CONFIG);

    const snapshot = await provider.getSnapshot(new Date(2026, 11, 14, 12, 0, 0));

    expect(snapshot.source).toBe("investec");
    expect(snapshot.asOf).toBe(new Date(2026, 11, 14, 12, 0, 0).toISOString());
    expect(snapshot.accounts).toEqual([
      expect.objectContaining({ id: "acc-cheque", kind: "cheque", balanceCents: 1_845_000 }),
      expect.objectContaining({ id: "acc-savings", kind: "savings", balanceCents: 9_640_000 }),
    ]);
    expect(snapshot.transactions.map((entry) => entry.id)).toEqual(["s1", "c1"]);
    expect(snapshot.transactions.find((entry) => entry.id === "c1")?.amountCents).toBe(-165_000);
    expect(snapshot.commitments).toHaveLength(4);
    expect(snapshot.budgetCents).toBe(1_000_000);
    expect(snapshot.savingsGoal.targetCents).toBe(15_000_000);
    expect(snapshot.notifications.length).toBeGreaterThan(0);
  });

  it("surfaces authentication failures from the token request", async () => {
    installMock({ tokenStatus: 401 });
    const provider = createInvestecProvider(CONFIG);

    await expect(provider.getSnapshot(new Date())).rejects.toMatchObject({
      code: "authentication_failed",
    });
  });

  it("fails clearly when the bank returns no accounts", async () => {
    installMock({ accounts: [] });
    const provider = createInvestecProvider(CONFIG);

    await expect(provider.getSnapshot(new Date())).rejects.toMatchObject({
      code: "invalid_response",
    });
  });

  it("fails closed when the transaction endpoint reports multiple pages", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const parsed = new URL(url);
      if (parsed.pathname.endsWith("/identity/v2/oauth2/token")) {
        return jsonResponse(200, {
          access_token: "t",
          token_type: "Bearer",
          expires_in: 1800,
        });
      }
      if (parsed.pathname.endsWith("/za/pb/v1/accounts")) {
        return jsonResponse(200, { data: { accounts: ACCOUNTS } });
      }
      const match = parsed.pathname.match(
        /\/za\/pb\/v1\/accounts\/([^/]+)\/(balance|transactions)$/,
      );
      if (!match) return jsonResponse(404, { error: "not found" });

      const accountId = decodeURIComponent(match[1]!);
      if (match[2] === "balance") {
        return jsonResponse(200, {
          data: { accountId, currentBalance: 0, availableBalance: 0, currency: "ZAR" },
        });
      }
      return jsonResponse(200, {
        data: { transactions: TRANSACTIONS[accountId] ?? [] },
        meta: { totalPages: 2 },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = createInvestecProvider(CONFIG);
    await expect(provider.getSnapshot(new Date())).rejects.toMatchObject({
      code: "invalid_response",
      message: expect.stringContaining("multiple pages"),
    });
  });

  it("reuses the token for concurrent calls", async () => {
    const fetchMock = installMock();
    const provider = createInvestecProvider(CONFIG);
    const now = new Date(2026, 11, 14, 12, 0, 0);

    await Promise.all([provider.getSnapshot(now), provider.getSnapshot(now)]);

    const tokenCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("/identity/v2/oauth2/token"),
    );
    expect(tokenCalls).toHaveLength(1);
  });

  it("maps upstream balance failures to unavailable", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("/identity/v2/oauth2/token")) {
        return jsonResponse(200, { access_token: "t", token_type: "Bearer", expires_in: 1800 });
      }
      if (new URL(url).pathname === "/za/pb/v1/accounts") {
        return jsonResponse(200, { data: { accounts: ACCOUNTS } });
      }
      return jsonResponse(503, { error: "unavailable" });
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = createInvestecProvider(CONFIG);
    await expect(provider.getSnapshot(new Date())).rejects.toMatchObject({ code: "unavailable" });
  });
});
