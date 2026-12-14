import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../../app/api/acknowledgements/route";
import { __resetDatabaseForTests, createSession, getDb } from "../lib/db";
import { LIVE_SESSION_COOKIE, createSessionCookieValue } from "../lib/session";

const ACCESS_TOKEN = "a".repeat(48);
const SESSION_SECRET = "b".repeat(48);
const DEFAULT_SESSION = "a".repeat(43);
const OTHER_SESSION = "b".repeat(43);

function insertSession(sessionId: string, operatorId: string, now = Date.now()): void {
  createSession({
    id: sessionId,
    operatorId,
    expiresAt: now + 8 * 60 * 60 * 1000,
    now,
  });
}

function request(
  method: "GET" | "POST",
  body?: unknown,
  options: {
    headers?: Record<string, string>;
    rawBody?: string;
    sessionId?: string;
    operatorId?: string;
  } = {},
): Request {
  const sid = options.sessionId ?? DEFAULT_SESSION;
  const token = createSessionCookieValue(SESSION_SECRET, sid, Date.now());

  return new Request("http://localhost/api/acknowledgements", {
    method,
    headers: {
      origin: "http://localhost",
      host: "localhost",
      cookie: `${LIVE_SESSION_COOKIE}=${token}`,
      ...(method === "POST" ? { "content-type": "application/json" } : {}),
      ...(options.headers ?? {}),
    },
    body: options.rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
}

beforeEach(() => {
  vi.stubEnv("LUCENT_DB_PATH", ":memory:");
  __resetDatabaseForTests();
  vi.stubEnv("INVESTEC_ACCESS_TOKEN", ACCESS_TOKEN);
  vi.stubEnv("INVESTEC_SESSION_SECRET", SESSION_SECRET);
  insertSession(DEFAULT_SESSION, "default");
  insertSession(OTHER_SESSION, "other");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/acknowledgements", () => {
  it("returns the operator's acknowledged notifications", async () => {
    const response = await POST(
      request("POST", { notificationIds: ["low-balance", "savings-milestone"] }),
    );
    expect(response.status).toBe(200);

    const listed = await GET(request("GET"));
    expect(listed.status).toBe(200);
    expect(await listed.json()).toEqual({
      notificationIds: ["low-balance", "savings-milestone"],
    });
  });

  it("isolates acknowledgements per operator", async () => {
    await POST(request("POST", { notificationIds: ["default-only"] }, { operatorId: "default" }));
    const otherResponse = await POST(
      request("POST", { notificationIds: ["other-only"] }, { sessionId: OTHER_SESSION }),
    );
    expect(otherResponse.status).toBe(200);

    const listed = await GET(request("GET", undefined, { sessionId: OTHER_SESSION }));
    expect(await listed.json()).toEqual({ notificationIds: ["other-only"] });
  });

  it("returns 401 without a session", async () => {
    const response = await GET(
      new Request("http://localhost/api/acknowledgements", {
        headers: { origin: "http://localhost", host: "localhost" },
      }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "unauthorized", message: "Authentication required." },
    });
  });

  it("returns 503 when live access is not configured", async () => {
    vi.stubEnv("INVESTEC_SESSION_SECRET", "");

    const response = await GET(request("GET"));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: "not_configured", message: "Live acknowledgements are not configured." },
    });
  });
});

describe("POST /api/acknowledgements", () => {
  it("records acknowledgements and returns the full list", async () => {
    const response = await POST(
      request("POST", { notificationIds: ["low-balance", "savings-milestone"] }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      notificationIds: ["low-balance", "savings-milestone"],
    });
  });

  it("is idempotent and ignores repeated IDs", async () => {
    await POST(request("POST", { notificationIds: ["low-balance"] }));
    const response = await POST(request("POST", { notificationIds: ["low-balance"] }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ notificationIds: ["low-balance"] });
  });

  it("writes an audit event", async () => {
    await POST(request("POST", { notificationIds: ["low-balance"] }));

    const row = getDb()
      .prepare("SELECT event, outcome, status FROM audit_events WHERE event = ?")
      .get("acknowledgement") as { event: string; outcome: string; status: number };
    expect(row.event).toBe("acknowledgement");
    expect(row.outcome).toBe("success");
    expect(row.status).toBe(200);
  });

  it("rejects an empty id", async () => {
    const response = await POST(request("POST", { notificationIds: [""] }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "invalid_body", message: "Invalid request body." },
    });
  });

  it("rejects more than 50 ids", async () => {
    const response = await POST(
      request("POST", { notificationIds: Array.from({ length: 51 }, (_, index) => `id-${index}`) }),
    );

    expect(response.status).toBe(400);
  });

  it("rejects malformed JSON", async () => {
    const response = await POST(
      request("POST", undefined, {
        headers: { "content-type": "application/json" },
        rawBody: "{not-json",
      }),
    );

    expect(response.status).toBe(400);
  });

  it("rejects an invalid origin", async () => {
    const response = await POST(
      new Request("http://localhost/api/acknowledgements", {
        method: "POST",
        headers: {
          origin: "http://evil.test",
          host: "localhost",
          "content-type": "application/json",
        },
        body: JSON.stringify({ notificationIds: ["low-balance"] }),
      }),
    );

    expect(response.status).toBe(403);
  });

  it("rejects a non-JSON content type", async () => {
    const response = await POST(
      request(
        "POST",
        { notificationIds: ["low-balance"] },
        {
          headers: { "content-type": "text/plain" },
        },
      ),
    );

    expect(response.status).toBe(415);
  });

  it("returns 401 without a session", async () => {
    const response = await POST(
      new Request("http://localhost/api/acknowledgements", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          host: "localhost",
          "content-type": "application/json",
        },
        body: JSON.stringify({ notificationIds: ["low-balance"] }),
      }),
    );

    expect(response.status).toBe(401);
  });
});
