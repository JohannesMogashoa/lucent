import { describe, expect, it, vi, afterEach } from "vitest";
import { createHttpFinanceProvider } from "./httpFinanceProvider";
import type { FinanceSnapshot } from "../../server/domain/finance";

const snapshot: FinanceSnapshot = {
  asOf: "2026-12-14T12:00:00.000Z",
  source: "investec",
  accounts: [{ id: "acc-1", name: "Everyday", kind: "cheque", balanceCents: 1_845_000 }],
  transactions: [],
  commitments: [{ id: "c1", label: "Rent", amountCents: 1_250_000, dueDate: "2026-12-28" }],
  savingsGoal: {
    id: "emergency",
    name: "Emergency fund",
    targetCents: 15_000_000,
    currentCents: 9_640_000,
  },
  budgetCents: 1_000_000,
  notifications: [],
};

function response(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createHttpFinanceProvider", () => {
  it("returns a validated snapshot on 200 and requests no-store", async () => {
    const fetchMock = vi.fn(async () => response(200, snapshot));
    vi.stubGlobal("fetch", fetchMock);

    const result = await createHttpFinanceProvider().getSnapshot(new Date());

    expect(result).toEqual(snapshot);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/finance",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("throws a generic error on 503", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response(503, { error: "unavailable" })),
    );

    await expect(createHttpFinanceProvider().getSnapshot(new Date())).rejects.toThrow(
      "Live data is temporarily unavailable.",
    );
  });

  it("throws a generic error when the body is not valid JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>boom", { status: 200 })),
    );

    await expect(createHttpFinanceProvider().getSnapshot(new Date())).rejects.toThrow(
      "Live data could not be read.",
    );
  });

  it("throws a generic error when the payload fails the wire contract", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response(200, { source: "demo" })),
    );

    await expect(createHttpFinanceProvider().getSnapshot(new Date())).rejects.toThrow(
      "Live data could not be read.",
    );
  });

  it("throws when the request aborts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener("abort", () =>
              reject(new DOMException("The operation was aborted.", "TimeoutError")),
            );
          }),
      ),
    );

    await expect(
      createHttpFinanceProvider("/api/finance", 20).getSnapshot(new Date()),
    ).rejects.toThrow("Live data is temporarily unavailable.");
  });

  it("throws the generic error when fetch rejects (network failure)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await expect(createHttpFinanceProvider().getSnapshot(new Date())).rejects.toThrow(
      "Live data is temporarily unavailable.",
    );
  });

  it("does not leak upstream error details in the generic message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response(503, { error: "do-not-leak-123", trace: "abc" })),
    );

    await expect(createHttpFinanceProvider().getSnapshot(new Date())).rejects.toThrow(
      "Live data is temporarily unavailable.",
    );
    await expect(createHttpFinanceProvider().getSnapshot(new Date())).rejects.not.toThrow(
      /do-not-leak-123|abc/,
    );
  });

  it("uses a custom URL when provided", async () => {
    const fetchMock = vi.fn(async () => response(200, snapshot));
    vi.stubGlobal("fetch", fetchMock);

    await createHttpFinanceProvider("/api/finance?x=1").getSnapshot(new Date());

    expect(fetchMock).toHaveBeenCalledWith("/api/finance?x=1", expect.anything());
  });
});
