import { cleanup, act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useSimulator } from "./useSimulator";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import { createDemoSnapshot } from "../../server/infrastructure/demoData";
import type { FinanceSnapshot } from "../../server/domain/finance";

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function snapshotWithAlert(): FinanceSnapshot {
  const base = createDemoSnapshot(new Date(), "critical");
  const alert =
    base.notifications.find((notification) => notification.severity === "critical") ??
    base.notifications[0];
  return { ...base, notifications: [alert] };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useSimulator live acknowledgements", () => {
  it("applies server acknowledgements before the first snapshot", async () => {
    const alert = snapshotWithAlert().notifications[0];
    const snapshot = snapshotWithAlert();
    const fetchMock = vi.fn(async () => jsonResponse({ notificationIds: [alert.id] }));
    vi.stubGlobal("fetch", fetchMock);

    const provider: FinanceProvider = {
      getSnapshot: vi.fn(async () => snapshot),
    };
    const { result } = renderHook(() => useSimulator({ live: true, provider, bootMs: 0 }));

    await waitFor(() =>
      expect(result.current.state.finance.notifications.some((item) => item.id === alert.id)).toBe(
        true,
      ),
    );
    expect(
      result.current.state.finance.notifications.find((item) => item.id === alert.id)?.acknowledged,
    ).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/acknowledgements",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("persists a new acknowledgement and keeps it after refresh", async () => {
    const snapshot = snapshotWithAlert();
    const alert = snapshot.notifications[0];
    const acknowledged = new Set<string>();

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/acknowledgements")) {
        if (init?.method === "POST") {
          const body = JSON.parse(String(init.body)) as { notificationIds: string[] };
          body.notificationIds.forEach((id) => acknowledged.add(id));
          return jsonResponse({ notificationIds: [...acknowledged] });
        }
        return jsonResponse({ notificationIds: [...acknowledged] });
      }
      return jsonResponse({});
    });
    vi.stubGlobal("fetch", fetchMock);

    const getSnapshot = vi.fn(async () => snapshot);
    const provider: FinanceProvider = { getSnapshot };
    const { result } = renderHook(() => useSimulator({ live: true, provider, bootMs: 0 }));

    await waitFor(() =>
      expect(result.current.state.finance.notifications.some((item) => item.id === alert.id)).toBe(
        true,
      ),
    );
    expect(
      result.current.state.finance.notifications.find((item) => item.id === alert.id)?.acknowledged,
    ).toBe(false);

    act(() => {
      result.current.send({ type: "ALERT_ACKNOWLEDGED", notificationId: alert.id });
    });

    await waitFor(() =>
      expect(
        result.current.state.finance.notifications.find((item) => item.id === alert.id)
          ?.acknowledged,
      ).toBe(true),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/acknowledgements",
      expect.objectContaining({ method: "POST" }),
    );

    result.current.refresh();
    await waitFor(() => expect(getSnapshot).toHaveBeenCalledTimes(2));
    expect(
      result.current.state.finance.notifications.find((item) => item.id === alert.id)?.acknowledged,
    ).toBe(true);
  });
});
