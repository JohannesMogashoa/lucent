import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Simulator } from "./Simulator";
import { createDemoSnapshot, type DemoPresetId } from "../../server/infrastructure/demoData";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import type { FinanceSnapshot } from "../../server/domain/finance";
import type { Thresholds } from "../../server/domain/health";

type Preset = DemoPresetId;

const CHEQUE_CENTS: Record<Preset, number> = {
  healthy: 1_845_000,
  warning: 1_845_000,
  critical: 125_000,
  "upcoming-debit": 1_845_000,
  "savings-milestone": 1_845_000,
};

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

/**
 * Resolves the initial load immediately but keeps every later request
 * pending so a test can observe the refreshing phase deterministically.
 */
function controllableProvider(preset: Preset): {
  provider: FinanceProvider;
  resolveRefresh: (snapshot: FinanceSnapshot) => void;
} {
  let first = true;
  const pending: Deferred<FinanceSnapshot>[] = [];

  const provider: FinanceProvider = {
    getSnapshot: (now: Date) => {
      if (first) {
        first = false;
        return Promise.resolve(createDemoSnapshot(now, preset));
      }
      const next = deferred<FinanceSnapshot>();
      pending.push(next);
      return next.promise;
    },
  };

  return {
    provider,
    resolveRefresh: (snapshot) => pending.shift()?.resolve(snapshot),
  };
}

function immediateProvider(preset: Preset): FinanceProvider {
  return {
    getSnapshot: async (now: Date) => createDemoSnapshot(now, preset),
  };
}

/** Resolves the initial load immediately, then fails every refresh. */
function failingAfterFirst(preset: Preset): FinanceProvider {
  let first = true;
  return {
    getSnapshot: async (now: Date) => {
      if (first) {
        first = false;
        return createDemoSnapshot(now, preset);
      }
      throw new Error("Offline");
    },
  };
}

/**
 * Waits for the async hook's real snapshot (not the deterministic placeholder)
 * and for the device to leave boot.
 */
async function settle(preset: Preset): Promise<void> {
  await waitFor(
    () => {
      expect(screen.getByTestId("device").getAttribute("data-phase")).not.toBe("booting");
      expect(screen.getByText(/Last updated:/).textContent ?? "").not.toContain("not yet");
      expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", "overview");
      expect(screen.getByTestId("screen")).toHaveAttribute(
        "data-balance-cents",
        String(CHEQUE_CENTS[preset]),
      );
    },
    { timeout: 3000 },
  );
}

async function renderSimulator(
  preset: Preset,
  options: {
    provider?: FinanceProvider;
    holdMs?: number;
    thresholds?: Partial<Thresholds>;
  } = {},
) {
  const result = render(
    <Simulator
      initialPreset={preset}
      provider={options.provider ?? immediateProvider(preset)}
      bootMs={0}
      holdMs={options.holdMs ?? 20}
      thresholds={options.thresholds}
    />,
  );
  await settle(preset);
  return result;
}

/** Drags the dial by 200px in the given direction (threshold is 28px). */
function dragDial(direction: 1 | -1): void {
  const dial = screen.getByTestId("dial");
  const startX = direction > 0 ? 100 : 300;
  const endX = direction > 0 ? 300 : 100;
  fireEvent.pointerDown(dial, { clientX: startX, clientY: 120 });
  fireEvent.pointerMove(dial, { clientX: endX, clientY: 120 });
  fireEvent.pointerUp(dial, { clientX: endX, clientY: 120 });
}

function pressKey(key: string): void {
  fireEvent.keyDown(window, { key });
}

beforeAll(() => {
  // jsdom has no pointer capture implementation; the real browser does.
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
});

describe("Simulator", () => {
  it("shows the demo overview with the cheque balance and DEMO label", async () => {
    await renderSimulator("healthy");

    const device = screen.getByTestId("device");
    expect(device).toHaveAttribute("data-health", "healthy");
    expect(device).toHaveAttribute("data-phase", "ready");
    expect(screen.getByTestId("status-led")).toHaveAttribute("data-health", "healthy");

    const screenEl = screen.getByTestId("screen");
    expect(screenEl).toHaveAttribute("data-screen", "overview");
    expect(screenEl).toHaveAttribute("data-balance-cents", "1845000");
    expect(screenEl).toHaveTextContent("DEMO");
    expect(screenEl).toHaveTextContent("Available on cheque");
    expect(screenEl).toHaveTextContent(/Spent R/);
  });

  it("moves with dial clicks and drags in both directions", async () => {
    await renderSimulator("healthy");

    fireEvent.click(screen.getByTestId("dial"));
    expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", "spending");

    dragDial(1);
    expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", "commitments");

    dragDial(-1);
    expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", "spending");
  });

  it("moves through every screen with arrow keys and wraps around", async () => {
    await renderSimulator("healthy");

    for (const screenId of ["spending", "commitments", "savings", "notifications"]) {
      pressKey("ArrowRight");
      expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", screenId);
    }

    pressKey("ArrowRight");
    expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", "overview");

    pressKey("ArrowLeft");
    expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", "notifications");
  });

  it("shows refreshing and then returns to ready after a main-button tap", async () => {
    const { provider, resolveRefresh } = controllableProvider("healthy");
    await renderSimulator("healthy", { provider });

    const mainButton = screen.getByTestId("main-button");
    fireEvent.pointerDown(mainButton, { clientX: 100, clientY: 100 });
    fireEvent.pointerUp(mainButton, { clientX: 100, clientY: 100 });
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "refreshing");

    resolveRefresh(createDemoSnapshot(new Date(), "healthy"));
    await waitFor(() =>
      expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "ready"),
    );
  });

  const HALF_WARNING_THRESHOLDS: Partial<Thresholds> = { warningBudgetRatio: 0.5 };

  it("applies configured thresholds to health", async () => {
    await renderSimulator("healthy", { thresholds: HALF_WARNING_THRESHOLDS });

    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "warning");
    // The healthy preset has only info notifications, so warning health
    // resolves to `acknowledged` under the existing phase resolution.
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "acknowledged");
  });

  it("acknowledges the active warning on a long press", async () => {
    await renderSimulator("warning", { holdMs: 20 });

    for (let index = 0; index < 4; index += 1) {
      pressKey("ArrowRight");
    }
    expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", "notifications");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "alerting");

    const mainButton = screen.getByTestId("main-button");
    fireEvent.pointerDown(mainButton, { clientX: 100, clientY: 100 });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    fireEvent.pointerUp(mainButton, { clientX: 100, clientY: 100 });

    await waitFor(() =>
      expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "acknowledged"),
    );
    expect(screen.queryByText(/Budget at 87%/)).toBeNull();
  });

  it("switches demo presets and updates health, phase and screen", async () => {
    await renderSimulator("healthy");

    fireEvent.click(screen.getByTestId("scenario-warning"));
    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "warning");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "alerting");
    expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", "overview");

    fireEvent.click(screen.getByTestId("scenario-critical"));
    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "critical");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "alerting");

    fireEvent.click(screen.getByTestId("scenario-healthy"));
    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "healthy");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "ready");
  });

  it("renders the upcoming-debit and savings-milestone presets", async () => {
    const upcoming = await renderSimulator("upcoming-debit");

    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "healthy");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "alerting");
    expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", "overview");

    for (let index = 0; index < 4; index += 1) {
      pressKey("ArrowRight");
    }
    expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", "notifications");
    expect(screen.getByTestId("notification-notification-upcoming-debit-1")).toBeInTheDocument();

    upcoming.unmount();

    await renderSimulator("savings-milestone");
    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "healthy");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "ready");
  });

  it("acknowledges the active alert with the A shortcut", async () => {
    await renderSimulator("warning");

    pressKey("a");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "acknowledged");
    expect(screen.queryByText(/Budget at 87%/)).toBeNull();
  });

  it("refreshes with the R shortcut and applies the new snapshot", async () => {
    const { provider, resolveRefresh } = controllableProvider("healthy");
    await renderSimulator("healthy", { provider });

    pressKey("r");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "refreshing");

    resolveRefresh(createDemoSnapshot(new Date(), "critical"));
    await waitFor(() =>
      expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "alerting"),
    );
    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "critical");
  });

  it("shows a stale banner and keeps the last-known balance when a refresh fails", async () => {
    render(
      <Simulator
        initialPreset="healthy"
        provider={failingAfterFirst("healthy")}
        bootMs={0}
        holdMs={20}
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "ready"),
    );

    const mainButton = screen.getByTestId("main-button");
    fireEvent.pointerDown(mainButton, { clientX: 100, clientY: 100 });
    fireEvent.pointerUp(mainButton, { clientX: 100, clientY: 100 });

    await waitFor(() =>
      expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "disconnected"),
    );
    expect(screen.getByTestId("stale-banner")).toHaveTextContent("CONNECTION LOST");
    expect(screen.getByTestId("stale-banner")).toHaveTextContent("LAST UPDATED");
    expect(screen.getByTestId("screen")).toHaveAttribute("data-balance-cents", "1845000");
  });

  it("shows a no-data panel when the initial load fails", async () => {
    const failingProvider: FinanceProvider = {
      getSnapshot: async () => {
        throw new Error("Unavailable");
      },
    };

    render(<Simulator initialPreset="healthy" provider={failingProvider} bootMs={0} holdMs={20} />);

    await waitFor(() =>
      expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "disconnected"),
    );
    expect(screen.getByTestId("screen-no-data")).toHaveTextContent("CONNECTION LOST");
    expect(screen.queryByTestId("screen-overview")).toBeNull();
  });

  it("retries from disconnected and returns to ready when the refresh succeeds", async () => {
    const { provider, resolveRefresh } = controllableProvider("healthy");
    await renderSimulator("healthy", { provider });

    fireEvent.click(screen.getByTestId("simulate-offline"));
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "disconnected");

    const mainButton = screen.getByTestId("main-button");
    fireEvent.pointerDown(mainButton, { clientX: 100, clientY: 100 });
    fireEvent.pointerUp(mainButton, { clientX: 100, clientY: 100 });
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "reconnecting");
    expect(screen.getByTestId("stale-banner")).toHaveTextContent("RECONNECTING");

    resolveRefresh(createDemoSnapshot(new Date(), "healthy"));
    await waitFor(() =>
      expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "ready"),
    );
    expect(screen.queryByTestId("stale-banner")).toBeNull();
  });
});
