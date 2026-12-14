import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "../../app/api/live/login/route";
import { GET as session } from "../../app/api/live/session/route";
import { POST as logout } from "../../app/api/live/logout/route";
import { createSession, __resetDatabaseForTests } from "../lib/db";
import { LIVE_SESSION_COOKIE, createSessionCookieValue } from "../lib/session";

const ACCESS_TOKEN = "a".repeat(48);
const SESSION_SECRET = "b".repeat(48);

function loginRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/live/login", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost",
      host: "localhost",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function cookieValue(setCookie: string): string {
  const match = /lucent_live_session=([^;]+)/.exec(setCookie);
  if (!match) throw new Error("session cookie not found");
  return match[1];
}

const SESSION_ID = "a".repeat(43);

function insertSession(now = Date.now()): void {
  createSession({
    id: SESSION_ID,
    operatorId: "default",
    expiresAt: now + 8 * 60 * 60 * 1000,
    now,
  });
}

function sessionCookie(now = Date.now()): string {
  return createSessionCookieValue(SESSION_SECRET, SESSION_ID, now);
}

function sessionRequest(token: string): Request {
  return new Request("http://localhost/api/live/session", {
    headers: { cookie: `${LIVE_SESSION_COOKIE}=${token}` },
  });
}

beforeEach(() => {
  vi.stubEnv("LUCENT_DB_PATH", ":memory:");
  __resetDatabaseForTests();
  vi.stubEnv("INVESTEC_ACCESS_TOKEN", ACCESS_TOKEN);
  vi.stubEnv("INVESTEC_SESSION_SECRET", SESSION_SECRET);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/live/login", () => {
  it("rejects a non-same-origin request", async () => {
    const response = await login(
      loginRequest({ accessCode: ACCESS_TOKEN }, { origin: "http://evil.test" }),
    );

    expect(response.status).toBe(403);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("rejects malformed JSON", async () => {
    const response = await login(loginRequest("{not-json"));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "invalid_body", message: "Invalid request body." },
    });
  });

  it("rejects an incorrect access code without setting a cookie", async () => {
    const response = await login(loginRequest({ accessCode: "wrong" }));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "invalid_access", message: "Invalid live access code." },
    });
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("issues a hardened signed session cookie for a correct code", async () => {
    const response = await login(loginRequest({ accessCode: ACCESS_TOKEN }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ authenticated: true });

    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Strict");
    expect(setCookie).toContain("Path=/");
    const token = cookieValue(setCookie);
    expect(token.includes(".")).toBe(true);

    // The signed cookie is only useful when the server-side session exists.
    const sessionResponse = await session(sessionRequest(token));
    expect(sessionResponse.status).toBe(200);
    expect(await sessionResponse.json()).toEqual({ authenticated: true });
  });

  it("rate-limits repeated failures", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await login(
        loginRequest({ accessCode: "wrong" }, { "x-forwarded-for": "203.0.113.50" }),
      );
      expect(response.status).toBe(401);
    }

    const blocked = await login(
      loginRequest({ accessCode: ACCESS_TOKEN }, { "x-forwarded-for": "203.0.113.50" }),
    );

    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("returns 503 when live access is not configured", async () => {
    vi.stubEnv("INVESTEC_ACCESS_TOKEN", "");

    const response = await login(loginRequest({ accessCode: ACCESS_TOKEN }));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: "not_configured", message: "Live access is not configured." },
    });
  });

  it("does not log the access code or issued cookie", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});

    await login(loginRequest({ accessCode: ACCESS_TOKEN }, { "x-forwarded-for": "203.0.113.60" }));

    const output = log.mock.calls.map(([line]) => String(line)).join("\n");
    expect(output).toContain("live_login");
    expect(output).not.toContain(ACCESS_TOKEN);
    expect(output).not.toContain("lucent_live_session=");
    log.mockRestore();
  });
});

describe("GET /api/live/session", () => {
  it("reports an authenticated server-side session", async () => {
    insertSession();
    const response = await session(sessionRequest(sessionCookie()));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ authenticated: true });
  });

  it("rejects a correctly signed cookie that has no server-side session", async () => {
    const token = createSessionCookieValue(SESSION_SECRET, "b".repeat(43), Date.now());
    const response = await session(sessionRequest(token));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ authenticated: false });
  });

  it("rejects an anonymous session", async () => {
    const response = await session(new Request("http://localhost/api/live/session"));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ authenticated: false });
  });

  it("rejects a tampered session", async () => {
    insertSession();
    const token = sessionCookie();
    const response = await session(sessionRequest(`${token}.tampered`));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ authenticated: false });
  });

  it("rejects an expired session", async () => {
    const now = Date.now();
    createSession({
      id: SESSION_ID,
      operatorId: "default",
      expiresAt: now - 1,
      now: now - 1000,
    });
    const response = await session(
      sessionRequest(createSessionCookieValue(SESSION_SECRET, SESSION_ID, now)),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ authenticated: false });
  });

  it("returns 503 when live access is not configured", async () => {
    vi.stubEnv("INVESTEC_SESSION_SECRET", "");

    const response = await session(new Request("http://localhost/api/live/session"));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: "not_configured", message: "Live access is not configured." },
    });
  });
});

describe("POST /api/live/logout", () => {
  it("clears the session cookie on a same-origin request", async () => {
    const response = await logout(
      new Request("http://localhost/api/live/logout", {
        method: "POST",
        headers: { origin: "http://localhost", host: "localhost" },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("lucent_live_session=");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("revokes the server-side session so the old cookie stops working", async () => {
    insertSession();
    const token = sessionCookie();
    const response = await logout(
      new Request("http://localhost/api/live/logout", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          host: "localhost",
          cookie: `${LIVE_SESSION_COOKIE}=${token}`,
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");

    const after = await session(sessionRequest(token));
    expect(after.status).toBe(401);
    expect(await after.json()).toEqual({ authenticated: false });
  });

  it("rejects a non-same-origin request", async () => {
    const response = await logout(
      new Request("http://localhost/api/live/logout", {
        method: "POST",
        headers: { origin: "http://evil.test", host: "localhost" },
      }),
    );

    expect(response.status).toBe(403);
  });
});
