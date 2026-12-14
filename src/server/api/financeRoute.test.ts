// Route handler test: runs in the server project so `server-only` is stubbed.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, financeRoute } from "../../app/api/finance/route";
import { __resetDatabaseForTests } from "../lib/db";
import { resolveLiveSession } from "../lib/liveSession";
import type { FinanceProvider } from "../infrastructure/financeProvider";
import type { FinanceSnapshot } from "../domain/finance";
import { FinanceProviderError } from "../infrastructure/investec/errors";
import { createInvestecProvider } from "../infrastructure/investec/createInvestecProvider";
import { readInvestecConfig } from "../infrastructure/investec/config";

const snapshot: FinanceSnapshot = {
  asOf: "2026-12-14T12:00:00.000Z",
  source: "investec",
  accounts: [{ id: "acc-1", name: "Everyday", kind: "cheque", balanceCents: 1_845_000 }],
  transactions: [],
  commitments: [],
  savingsGoal: {
    id: "emergency",
    name: "Emergency fund",
    targetCents: 15_000_000,
    currentCents: 9_640_000,
  },
  budgetCents: 1_000_000,
  notifications: [],
};

function providerThat(
  snapshotValue: FinanceSnapshot | Error,
  calls: { count: number },
): FinanceProvider {
  return {
    async getSnapshot() {
      calls.count += 1;
      if (snapshotValue instanceof Error) throw snapshotValue;
      return snapshotValue;
    },
  };
}

function headersOf(response: Response): Record<string, string> {
  return Object.fromEntries(response.headers.entries());
}

beforeEach(() => {
  vi.stubEnv("LUCENT_DB_PATH", ":memory:");
  __resetDatabaseForTests();
  vi.clearAllMocks();
  vi.mocked(resolveLiveSession).mockReturnValue({
    status: "authenticated",
    principal: { sessionId: "session-1", operatorId: "default" },
  });
});

describe("financeRoute", () => {
  it("returns the validated snapshot with no-store caching on 200", async () => {
    const response = await financeRoute(providerThat(snapshot, { count: 0 }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(snapshot);
    expect(headersOf(response)["cache-control"]).toBe("no-store");
  });

  it("returns 503 for not_configured and unavailable with a generic body", async () => {
    const notConfigured = await financeRoute(
      providerThat(
        new FinanceProviderError("not_configured", "Investec integration is not configured."),
        { count: 0 },
      ),
    );
    expect(notConfigured.status).toBe(503);
    expect(await notConfigured.json()).toEqual({
      error: { code: "not_configured", message: "Live data is not configured." },
    });

    const unavailable = await financeRoute(
      providerThat(
        new FinanceProviderError("unavailable", "Investec is temporarily unavailable."),
        { count: 0 },
      ),
    );
    expect(unavailable.status).toBe(503);
    expect(headersOf(unavailable)["cache-control"]).toBe("no-store");
  });

  it("returns 429 with Retry-After for rate limits", async () => {
    const response = await financeRoute(
      providerThat(new FinanceProviderError("rate_limited", "slow down", 30_000), { count: 0 }),
    );

    expect(response.status).toBe(429);
    expect(headersOf(response)["retry-after"]).toBe("30");
  });

  it("returns 502 for authentication and invalid-response failures", async () => {
    const auth = await financeRoute(
      providerThat(new FinanceProviderError("authentication_failed", "rejected"), { count: 0 }),
    );
    expect(auth.status).toBe(502);

    const invalid = await financeRoute(
      providerThat(new FinanceProviderError("invalid_response", "unexpected"), { count: 0 }),
    );
    expect(invalid.status).toBe(502);
  });

  it("never leaks a secret in the error body", async () => {
    const response = await financeRoute(
      providerThat(new FinanceProviderError("not_configured", "do-not-leak-123"), { count: 0 }),
    );
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("do-not-leak-123");
  });

  it("maps an unexpected provider error to 503 without leaking details", async () => {
    const response = await financeRoute(
      providerThat(new Error("boom with do-not-leak-123"), { count: 0 }),
    );

    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("do-not-leak-123");
  });
});

describe("GET authorization", () => {
  it("returns 401 without a valid live session", async () => {
    vi.mocked(resolveLiveSession).mockReturnValue({ status: "unauthorized" });

    const response = await GET(new Request("http://localhost/api/finance"));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "unauthorized", message: "Authentication required." },
    });
    expect(createInvestecProvider).not.toHaveBeenCalled();
  });

  it("returns 503 when live access is not configured", async () => {
    vi.mocked(resolveLiveSession).mockReturnValue({ status: "not_configured" });

    const response = await GET(new Request("http://localhost/api/finance"));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: "not_configured", message: "Live data is not configured." },
    });
    expect(createInvestecProvider).not.toHaveBeenCalled();
  });
});

describe("GET single-flight", () => {
  it("calls the provider once for concurrent requests", async () => {
    const calls = { count: 0 };
    vi.mocked(createInvestecProvider).mockReturnValue(providerThat(snapshot, calls));
    vi.mocked(readInvestecConfig).mockReturnValue({
      monthlyBudgetCents: 1_000_000,
      savingsGoalTargetCents: 15_000_000,
    } as ReturnType<typeof readInvestecConfig>);

    const [first, second] = await Promise.all([
      GET(new Request("http://localhost/api/finance")),
      GET(new Request("http://localhost/api/finance")),
    ]);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(calls.count).toBe(1);
    expect(vi.mocked(createInvestecProvider)).toHaveBeenCalledTimes(1);
  });
});

vi.mock("../infrastructure/investec/createInvestecProvider", () => ({
  createInvestecProvider: vi.fn(),
}));

vi.mock("../infrastructure/investec/config", () => ({
  readInvestecConfig: vi.fn(),
}));

vi.mock("../lib/liveSession", () => ({
  resolveLiveSession: vi.fn(),
}));
