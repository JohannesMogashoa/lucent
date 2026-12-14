import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PUT } from "../../app/api/settings/route";
import { createSession, __resetDatabaseForTests } from "../lib/db";
import { LIVE_SESSION_COOKIE, createSessionCookieValue } from "../lib/session";
import { readInvestecConfig } from "../infrastructure/investec/config";

vi.mock("../infrastructure/investec/config", () => ({
  readInvestecConfig: vi.fn(),
}));

const ACCESS_TOKEN = "a".repeat(48);
const SESSION_SECRET = "b".repeat(48);
const SESSION_ID = "a".repeat(43);

const config = {
  monthlyBudgetCents: 1_000_000,
  savingsGoalTargetCents: 15_000_000,
};

const customSettings = {
  budgetCents: 1_250_000,
  savingsTargetCents: 20_000_000,
  commitments: [{ id: "rent", label: "Rent", amountCents: 500_000, dueDate: "2026-12-01" }],
};

function sessionToken(): string {
  return createSessionCookieValue(SESSION_SECRET, SESSION_ID, Date.now());
}

function request(
  method: "GET" | "PUT",
  body?: unknown,
  options: { headers?: Record<string, string>; rawBody?: string } = {},
): Request {
  return new Request("http://localhost/api/settings", {
    method,
    headers: {
      origin: "http://localhost",
      host: "localhost",
      cookie: `${LIVE_SESSION_COOKIE}=${sessionToken()}`,
      ...options.headers,
    },
    body: options.rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
}

beforeEach(() => {
  vi.stubEnv("LUCENT_DB_PATH", ":memory:");
  __resetDatabaseForTests();
  vi.stubEnv("INVESTEC_ACCESS_TOKEN", ACCESS_TOKEN);
  vi.stubEnv("INVESTEC_SESSION_SECRET", SESSION_SECRET);
  vi.stubEnv("INVESTEC_MONTHLY_BUDGET_CENTS", "1000000");
  vi.stubEnv("INVESTEC_SAVINGS_GOAL_TARGET_CENTS", "15000000");
  const now = Date.now();
  createSession({
    id: SESSION_ID,
    operatorId: "default",
    expiresAt: now + 8 * 60 * 60 * 1000,
    now,
  });
  vi.clearAllMocks();
  vi.mocked(readInvestecConfig).mockReturnValue(config as ReturnType<typeof readInvestecConfig>);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/settings", () => {
  it("returns deployment defaults before the operator saves anything", async () => {
    const response = await GET(request("GET"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      settings: {
        budgetCents: 1_000_000,
        savingsTargetCents: 15_000_000,
        commitments: expect.any(Array),
      },
      isDefault: true,
    });
  });

  it("returns stored settings after an update", async () => {
    const put = await PUT(
      request(
        "PUT",
        { settings: customSettings },
        { headers: { "content-type": "application/json" } },
      ),
    );
    expect(put.status).toBe(200);

    const response = await GET(request("GET"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      settings: customSettings,
      isDefault: false,
    });
  });

  it("returns 401 without a session before reading config", async () => {
    const response = await GET(new Request("http://localhost/api/settings"));

    expect(response.status).toBe(401);
    expect(readInvestecConfig).not.toHaveBeenCalled();
  });

  it("returns 503 when live access is not configured", async () => {
    vi.stubEnv("INVESTEC_SESSION_SECRET", "");

    const response = await GET(request("GET"));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: "not_configured", message: "Live settings are not configured." },
    });
  });

  it("returns 503 when the investment config is missing", async () => {
    vi.mocked(readInvestecConfig).mockImplementation(() => {
      throw new Error("missing");
    });

    const response = await GET(request("GET"));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: "not_configured", message: "Live settings are not configured." },
    });
  });
});

describe("PUT /api/settings", () => {
  it("accepts valid settings and stores them", async () => {
    const response = await PUT(
      request(
        "PUT",
        { settings: customSettings },
        { headers: { "content-type": "application/json" } },
      ),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ settings: customSettings });
  });

  it("rejects a zero budget and leaves defaults intact", async () => {
    const response = await PUT(
      request(
        "PUT",
        { settings: { ...customSettings, budgetCents: 0 } },
        {
          headers: { "content-type": "application/json" },
        },
      ),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "invalid_settings", message: "The settings are invalid." },
    });

    const get = await GET(request("GET"));
    expect((await get.json()).isDefault).toBe(true);
  });

  it("rejects duplicate commitment ids", async () => {
    const response = await PUT(
      request(
        "PUT",
        {
          settings: {
            ...customSettings,
            commitments: [
              customSettings.commitments[0],
              { ...customSettings.commitments[0], label: "Rent again" },
            ],
          },
        },
        { headers: { "content-type": "application/json" } },
      ),
    );

    expect(response.status).toBe(400);
  });

  it("rejects impossible dates", async () => {
    const response = await PUT(
      request(
        "PUT",
        {
          settings: {
            ...customSettings,
            commitments: [{ ...customSettings.commitments[0], dueDate: "2026-02-30" }],
          },
        },
        { headers: { "content-type": "application/json" } },
      ),
    );

    expect(response.status).toBe(400);
  });

  it("rejects an invalid origin before touching the session", async () => {
    const response = await PUT(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        headers: { origin: "http://evil.test", host: "localhost" },
        body: JSON.stringify({ settings: customSettings }),
      }),
    );

    expect(response.status).toBe(403);
  });

  it("rejects a non-JSON content type", async () => {
    const response = await PUT(
      request(
        "PUT",
        { settings: customSettings },
        {
          headers: { "content-type": "text/plain" },
        },
      ),
    );

    expect(response.status).toBe(415);
  });

  it("rejects malformed JSON", async () => {
    const response = await PUT(
      request("PUT", undefined, {
        headers: { "content-type": "application/json" },
        rawBody: "{not-json",
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "invalid_body", message: "Invalid request body." },
    });
  });

  it("returns 401 without a session", async () => {
    const response = await PUT(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        headers: {
          origin: "http://localhost",
          host: "localhost",
          "content-type": "application/json",
        },
        body: JSON.stringify({ settings: customSettings }),
      }),
    );

    expect(response.status).toBe(401);
  });
});
