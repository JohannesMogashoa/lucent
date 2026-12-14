import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../app/api/finance/route";
import { createSession, __resetDatabaseForTests } from "../lib/db";
import { saveSettings } from "../lib/settingsStore";
import { createInvestecProvider } from "../infrastructure/investec/createInvestecProvider";
import { readInvestecConfig } from "../infrastructure/investec/config";
import type { FinanceProvider } from "../infrastructure/financeProvider";
import type { FinanceSnapshot } from "../domain/finance";
import { LIVE_SESSION_COOKIE, createSessionCookieValue } from "../lib/session";

const ACCESS_TOKEN = "a".repeat(48);
const SESSION_SECRET = "b".repeat(48);

const snapshot: FinanceSnapshot = {
  asOf: new Date().toISOString(),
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

function providerThat(value: FinanceSnapshot | Error): FinanceProvider {
  return {
    async getSnapshot() {
      if (value instanceof Error) throw value;
      return value;
    },
  };
}

const SESSION_ID = "a".repeat(43);

const config = {
  clientId: "client",
  clientSecret: "secret",
  apiKey: "key",
  environment: "sandbox" as const,
  baseUrl: "https://example.test",
  tokenUrl: "https://example.test/token",
  accountsUrl: "https://example.test/accounts",
  timeoutMs: 1_000,
  monthlyBudgetCents: 1_000_000,
  savingsGoalTargetCents: 15_000_000,
};

function authenticatedRequest(): Request {
  const now = Date.now();
  createSession({
    id: SESSION_ID,
    operatorId: "default",
    expiresAt: now + 8 * 60 * 60 * 1000,
    now,
  });
  const token = createSessionCookieValue(SESSION_SECRET, SESSION_ID, now);
  return new Request("http://localhost/api/finance", {
    headers: { cookie: `${LIVE_SESSION_COOKIE}=${token}` },
  });
}

beforeEach(() => {
  vi.stubEnv("LUCENT_DB_PATH", ":memory:");
  __resetDatabaseForTests();
  vi.stubEnv("INVESTEC_ACCESS_TOKEN", ACCESS_TOKEN);
  vi.stubEnv("INVESTEC_SESSION_SECRET", SESSION_SECRET);
  vi.clearAllMocks();
  vi.mocked(createInvestecProvider).mockReturnValue(providerThat(snapshot));
  vi.mocked(readInvestecConfig).mockReturnValue(config as ReturnType<typeof readInvestecConfig>);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

vi.mock("../infrastructure/investec/createInvestecProvider", () => ({
  createInvestecProvider: vi.fn(),
}));

vi.mock("../infrastructure/investec/config", () => ({
  readInvestecConfig: vi.fn(),
}));

describe("GET /api/finance live session", () => {
  it("returns 401 without a cookie before touching the provider", async () => {
    const response = await GET(new Request("http://localhost/api/finance"));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "unauthorized", message: "Authentication required." },
    });
    expect(createInvestecProvider).not.toHaveBeenCalled();
  });

  it("returns 503 when live access is not configured", async () => {
    vi.stubEnv("INVESTEC_SESSION_SECRET", "");

    const response = await GET(new Request("http://localhost/api/finance"));

    expect(response.status).toBe(503);
    expect(createInvestecProvider).not.toHaveBeenCalled();
  });

  it("returns the snapshot with a valid server-side session", async () => {
    const response = await GET(authenticatedRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(snapshot);
    expect(createInvestecProvider).toHaveBeenCalledTimes(1);
  });

  it("rejects a signed cookie with no server-side session", async () => {
    const token = createSessionCookieValue(SESSION_SECRET, "b".repeat(43), Date.now());
    const response = await GET(
      new Request("http://localhost/api/finance", {
        headers: { cookie: `${LIVE_SESSION_COOKIE}=${token}` },
      }),
    );

    expect(response.status).toBe(401);
    expect(createInvestecProvider).not.toHaveBeenCalled();
  });

  it("passes stored settings into the provider", async () => {
    const settings = {
      budgetCents: 2_000_000,
      savingsTargetCents: 20_000_000,
      commitments: [
        { id: "rent", label: "Rent", amountCents: 500_000, dueDate: "2026-12-01" },
      ],
    };
    saveSettings("default", settings, Date.now());

    const response = await GET(authenticatedRequest());

    expect(response.status).toBe(200);
    expect(createInvestecProvider).toHaveBeenCalledWith(
      config,
      expect.any(Object),
      settings,
    );
  });

  it("does not log account IDs or secrets for an authorized access", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});

    await GET(authenticatedRequest());

    const output = log.mock.calls.map(([line]) => String(line)).join("\n");
    expect(output).toContain("finance_access");
    expect(output).not.toContain("acc-1");
    expect(output).not.toContain(SESSION_SECRET);
    log.mockRestore();
  });
});
