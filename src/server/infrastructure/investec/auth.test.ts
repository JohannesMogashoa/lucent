import { afterEach, describe, expect, it, vi } from "vitest";
import { TokenStore, fetchToken, type TokenResponse } from "./auth";
import type { InvestecConfig } from "./config";
import { FinanceProviderError } from "./errors";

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

function tokenResponse(accessToken = "token-1", expiresIn = 1800): TokenResponse {
  return { accessToken, expiresInSec: expiresIn };
}

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    json: async () => body,
  } as unknown as Response;
}

function stubFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => jsonResponse(status, body));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchToken", () => {
  it("posts client credentials with Basic auth, the API key and grant_type", async () => {
    const fetchMock = stubFetch({ access_token: "t", token_type: "Bearer", expires_in: 1799 });

    await fetchToken(CONFIG);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(CONFIG.tokenUrl);
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: `Basic ${Buffer.from("client-id:client-secret").toString("base64")}`,
      "x-api-key": "api-key",
      "Content-Type": "application/x-www-form-urlencoded",
    });
    expect(init.body).toBe("grant_type=client_credentials");
  });

  it("maps 401 to authentication_failed", async () => {
    stubFetch({ error: "invalid_client" }, 401);

    await expect(fetchToken(CONFIG)).rejects.toMatchObject({ code: "authentication_failed" });
  });

  it("rejects a response without access_token", async () => {
    stubFetch({ token_type: "Bearer", expires_in: 1799 });

    await expect(fetchToken(CONFIG)).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("rejects a non-Bearer token type", async () => {
    stubFetch({ access_token: "t", token_type: "Mac", expires_in: 1799 });

    await expect(fetchToken(CONFIG)).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("rejects a non-positive expires_in", async () => {
    stubFetch({ access_token: "t", token_type: "Bearer", expires_in: 0 });

    await expect(fetchToken(CONFIG)).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("returns the validated token and lifetime", async () => {
    stubFetch({ access_token: "t", token_type: "Bearer", expires_in: 1799, scope: "accounts" });

    await expect(fetchToken(CONFIG)).resolves.toEqual({ accessToken: "t", expiresInSec: 1799 });
  });
});

describe("TokenStore", () => {
  it("reuses a cached token across calls", async () => {
    const fetchMock = stubFetch({ access_token: "t1", token_type: "Bearer", expires_in: 1800 });
    const store = new TokenStore(() => fetchToken(CONFIG));

    await expect(store.get()).resolves.toBe("t1");
    await expect(store.get()).resolves.toBe("t1");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refreshes once the token is inside the refresh skew", async () => {
    const fetchMock = stubFetch({ access_token: "t1", token_type: "Bearer", expires_in: 100 });
    let now = 0;
    const store = new TokenStore(() => fetchToken(CONFIG), 60_000, () => now);

    await store.get();
    now = 50_000; // 50s old, 50s remaining -> inside the 60s skew
    await store.get();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps using a token well before expiry", async () => {
    const fetchMock = stubFetch({ access_token: "t1", token_type: "Bearer", expires_in: 1800 });
    let now = 0;
    const store = new TokenStore(() => fetchToken(CONFIG), 60_000, () => now);

    await store.get();
    now = 1_000_000;
    await store.get();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("single-flights concurrent refreshes", async () => {
    const fetchMock = stubFetch({ access_token: "t1", token_type: "Bearer", expires_in: 1800 });
    const store = new TokenStore(() => fetchToken(CONFIG));

    const [first, second] = await Promise.all([store.get(), store.get()]);
    expect(first).toBe("t1");
    expect(second).toBe("t1");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not expose the token in an authentication error", async () => {
    stubFetch({ error: "invalid_client" }, 401);
    const store = new TokenStore(() => fetchToken(CONFIG));

    await expect(store.get()).rejects.toMatchObject({ code: "authentication_failed" });
    await expect(store.get()).rejects.not.toThrow(/t1/);
  });

  it("clears the in-flight promise after a failure so a later call can retry", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(401, {}))
      .mockResolvedValueOnce(
        jsonResponse(200, { access_token: "t2", token_type: "Bearer", expires_in: 1800 }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const store = new TokenStore(() => fetchToken(CONFIG));

    await expect(store.get()).rejects.toMatchObject({ code: "authentication_failed" });
    await expect(store.get()).resolves.toBe("t2");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});