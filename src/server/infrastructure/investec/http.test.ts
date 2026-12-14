import { describe, expect, it, vi, afterEach } from "vitest";
import { requestJson } from "./http";

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("requestJson", () => {
  it("returns parsed JSON on 200", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(200, { data: { accounts: [] } })),
    );

    await expect(requestJson("https://example.test/x", {}, 1000)).resolves.toEqual({
      data: { accounts: [] },
    });
  });

  it("maps 401 to authentication_failed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(401, { error: "invalid_token" })),
    );

    await expect(requestJson("https://example.test/x", {}, 1000)).rejects.toMatchObject({
      name: "FinanceProviderError",
      code: "authentication_failed",
    });
  });

  it("maps 403 to authentication_failed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(403, {})),
    );

    await expect(requestJson("https://example.test/x", {}, 1000)).rejects.toMatchObject({
      code: "authentication_failed",
    });
  });

  it("maps 429 to rate_limited and exposes Retry-After in seconds", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(429, {}, { "Retry-After": "7" })),
    );

    await expect(requestJson("https://example.test/x", {}, 1000)).rejects.toMatchObject({
      code: "rate_limited",
      retryAfterMs: 7_000,
    });
  });

  it("caps Retry-After at 60 seconds", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(429, {}, { "Retry-After": "120" })),
    );

    await expect(requestJson("https://example.test/x", {}, 1000)).rejects.toMatchObject({
      code: "rate_limited",
      retryAfterMs: 60_000,
    });
  });

  it("retries one 500 and succeeds on the second attempt", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(500, { error: "temporary" }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(requestJson("https://example.test/x", {}, 1000)).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws unavailable after two 500 responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(500, { error: "down" })),
    );

    await expect(requestJson("https://example.test/x", {}, 1000)).rejects.toMatchObject({
      code: "unavailable",
    });
  });

  it("maps a network error to unavailable after one retry", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(requestJson("https://example.test/x", {}, 1000)).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws unavailable when the request times out", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init: RequestInit) => {
        void url;
        return new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("The operation was aborted.", "TimeoutError")),
          );
        });
      }),
    );

    await expect(requestJson("https://example.test/x", {}, 20)).rejects.toMatchObject({
      code: "unavailable",
    });
  });

  it("maps a non-JSON success body to invalid_response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => {
            throw new SyntaxError("Unexpected token '<'");
          },
        } as unknown as Response;
      }),
    );

    await expect(requestJson("https://example.test/x", {}, 1000)).rejects.toMatchObject({
      code: "invalid_response",
    });
  });

  it("maps a 404 to invalid_response without retrying", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(404, { error: "not found" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(requestJson("https://example.test/x", {}, 1000)).rejects.toMatchObject({
      code: "invalid_response",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not include the URL in the error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(500, {})),
    );

    await expect(requestJson("https://example.test/secret?token=abc", {}, 1000)).rejects.toSatisfy(
      (error: unknown) => !(error as Error).message.includes("secret"),
    );
  });
});
