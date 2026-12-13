import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Simulator } from "./Simulator";
import { createDemoSnapshot, type DemoPresetId } from "../../server/infrastructure/demoData";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import type { FinanceSnapshot } from "../../server/domain/finance";
import type { Thresholds } from "../../server/domain/health";
import { formatZarDevice } from "../../lib/format";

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
 * Resolves the initial load with an old snapshot, then keeps every later
 * request pending so a test can observe the age-stale state.
 */
function staleFirstProvider(
  preset: Preset,
  ageMs: number,
): { provider: FinanceProvider; resolveRefresh: (snapshot: FinanceSnapshot) => void } {
  let first = true;
  const pending: Deferred<FinanceSnapshot>[] = [];

  const provider: FinanceProvider = {
    getSnapshot: (now: Date) => {
      if (first) {
        first = false;
        return Promise.resolve(createDemoSnapshot(new Date(now.getTime() - ageMs), preset));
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

/**
 * Waits for the async hook's real snapshot (not the deterministic placeholder)
 * and for the device to leave boot.
 */
async function settle(preset: Preset): Promise<void> {
  await waitFor(
    () => {
      expect(screen.getByTestId("device").getAttribute("data-phase")).not.toBe("booting");
      expect(screen.getByText(/Updated:/).textContent ?? "").not.toContain("not yet");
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

const SCREEN_ORDER = ["overview", "spending", "commitments", "savings", "notifications"] as const;
type ScreenName = (typeof SCREEN_ORDER)[number];

/** Normalises whitespace so assertions work with the device's mid-element text. */
function normalizeText(value: string): string {
  return value.replace(/[\s\u00a0\u202f\u2009]+/g, " ");
}

function expectTextContaining(element: HTMLElement, expected: string): void {
  expect(normalizeText(element.textContent ?? "")).toContain(normalizeText(expected));
}

/** Asserts a formatted amount regardless of the locale's grouping separator. */
function expectMoney(element: HTMLElement, cents: number): void {
  const squash = (value: string) => value.replace(/[\s\u00a0\u202f\u2009]/g, "");
  expect(squash(element.textContent ?? "")).toContain(squash(formatZarDevice(cents)));
}

/** Moves the dial from the current screen to the target screen. */
function goToScreen(screenId: ScreenName): void {
  const current = screen.getByTestId("screen").getAttribute("data-screen") as ScreenName;
  const steps =
    (SCREEN_ORDER.indexOf(screenId) - SCREEN_ORDER.indexOf(current) + SCREEN_ORDER.length) %
    SCREEN_ORDER.length;

  for (let index = 0; index < steps; index += 1) {
    pressKey("ArrowRight");
  }

  expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", screenId);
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

  it("covers the five financial scenarios from the scenario panel", async () => {
    await renderSimulator("healthy");

    // The two new controls are present with clear labels and stable testids.
    expect(screen.getByRole("button", { name: /Upcoming debit/ })).toHaveAttribute(
      "data-testid",
      "scenario-upcoming-debit",
    );
    expect(screen.getByRole("button", { name: /Savings milestone/ })).toHaveAttribute(
      "data-testid",
      "scenario-savings-milestone",
    );

    // 1. Healthy: green, ready, the cheque balance and next the car payment.
    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "healthy");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "ready");
    expect(screen.getByTestId("screen")).toHaveAttribute("data-balance-cents", "1845000");
    expect(screen.getByTestId("screen-overview")).toHaveTextContent("Next: Car payment");
    expectMoney(screen.getByTestId("screen-overview"), 1_845_000);

    // 2. Spending warning: amber, alerting, 87% of budget and its warning.
    fireEvent.click(screen.getByTestId("scenario-warning"));
    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "warning");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "alerting");
    expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", "overview");

    goToScreen("notifications");
    expect(screen.getByTestId("screen-notifications")).toHaveTextContent("Budget at 87%");
    expect(screen.getByTestId("screen-notifications")).toHaveTextContent(
      "Spending is close to the R 10,000.00 monthly budget.",
    );
    goToScreen("overview");

    // 3. Low balance: red, alerting, the low balance and its critical alert.
    fireEvent.click(screen.getByTestId("scenario-critical"));
    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "critical");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "alerting");
    expectMoney(screen.getByTestId("screen-overview"), 125_000);

    goToScreen("notifications");
    expect(screen.getByTestId("screen-notifications")).toHaveTextContent("Low available balance");
    expect(screen.getByTestId("screen-notifications")).toHaveTextContent(
      "Cheque balance is R 1,250.00.",
    );
    goToScreen("overview");

    // 4. Upcoming debit: healthy but alerting for the school-fees reminder, with
    // the next commitment showing School fees R 8,500 due in 1 day.
    fireEvent.click(screen.getByTestId("scenario-upcoming-debit"));
    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "healthy");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "alerting");
    expect(screen.getByTestId("screen-overview")).toHaveTextContent("Next: School fees");
    expectMoney(screen.getByTestId("screen-overview"), 850_000);
    expect(screen.getByTestId("screen-overview")).toHaveTextContent("IN 1 D");

    goToScreen("commitments");
    expect(screen.getByTestId("screen-commitments")).toHaveTextContent("School fees");
    expectMoney(screen.getByTestId("screen-commitments"), 850_000);

    goToScreen("notifications");
    expect(screen.getByTestId("screen-notifications")).toHaveTextContent(
      "School fees due tomorrow",
    );
    expect(screen.getByTestId("screen-notifications")).toHaveTextContent(
      "R 8,500.00 due in 1 day.",
    );

    // 5. Savings milestone: ready/healthy, 75%, Three quarters and the remaining amount to go.
    fireEvent.click(screen.getByTestId("scenario-savings-milestone"));
    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "healthy");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "ready");

    goToScreen("savings");
    const savings = screen.getByTestId("screen-savings");
    expect(savings).toHaveAttribute("data-progress-percent", "75");
    expect(savings).toHaveAttribute("data-milestone", "Three quarters");
    expectTextContaining(savings, `${formatZarDevice(37_500_000)} to go · 75% · Three quarters`);
    expectTextContaining(savings, formatZarDevice(112_500_000));
    expectTextContaining(savings, formatZarDevice(150_000_000));
  });

  it("shows DATA STALE for an old ready snapshot and recovers to fresh on reconnect", async () => {
    const { provider, resolveRefresh } = staleFirstProvider("healthy", 10 * 60_000);
    await renderSimulator("healthy", { provider });

    expect(screen.getByTestId("device")).toHaveAttribute("data-freshness", "stale");
    expect(screen.getByTestId("stale-banner")).toHaveTextContent("DATA STALE");
    expect(screen.getByTestId("stale-banner")).toHaveTextContent("LAST UPDATED");
    expect(screen.getByTestId("stale-banner")).toHaveAttribute("data-reason", "age");
    expect(screen.getByTestId("screen")).toHaveAttribute("data-stale", "true");
    // Last-known data stays visible and identifiable, never presented as live.
    expect(screen.getByTestId("screen")).toHaveAttribute("data-balance-cents", "1845000");
    expect(screen.getByTestId("last-updated")).toHaveTextContent("· Stale");
    expect(screen.getByTestId("reconnect")).toHaveTextContent("Reconnect");
    expect(screen.getByTestId("reconnect")).toHaveTextContent("Data is older than the threshold");
    expect(screen.getAllByText(/^Stale$/)).toHaveLength(1);

    fireEvent.click(screen.getByTestId("reconnect"));
    await waitFor(() =>
      expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "refreshing"),
    );

    resolveRefresh(createDemoSnapshot(new Date(), "healthy"));
    await waitFor(() =>
      expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "ready"),
    );

    expect(screen.getByTestId("device")).toHaveAttribute("data-freshness", "fresh");
    expect(screen.queryByTestId("stale-banner")).toBeNull();
    expect(screen.queryByTestId("reconnect")).toBeNull();
    expect(screen.getByTestId("simulate-offline")).toBeInTheDocument();
    expect(screen.getByTestId("last-updated")).toHaveTextContent("· Fresh");
  });

  it("marks last-known data stale offline and restores current data on reconnect", async () => {
    const { provider, resolveRefresh } = controllableProvider("healthy");
    await renderSimulator("healthy", { provider });

    expect(screen.getByTestId("screen")).toHaveAttribute("data-balance-cents", "1845000");
    expect(screen.getByTestId("last-updated")).toHaveTextContent(/Updated: \d/);

    // 6. Banking/API unavailable: last-known data stays visible but is marked stale.
    fireEvent.click(screen.getByTestId("simulate-offline"));

    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "disconnected");
    expect(screen.getByTestId("stale-banner")).toHaveTextContent("CONNECTION LOST");
    expect(screen.getByTestId("stale-banner")).toHaveTextContent("LAST UPDATED");
    expect(screen.getByTestId("screen")).toHaveAttribute("data-balance-cents", "1845000");
    expect(screen.getByTestId("screen")).toHaveAttribute("data-stale", "true");
    expect(screen.getByTestId("last-updated")).toHaveTextContent(/Updated: \d/);
    expect(screen.getByText("Offline")).toBeInTheDocument();
    expect(screen.getByTestId("reconnect")).toHaveTextContent("Reconnect");
    expect(screen.getByTestId("reconnect")).toHaveTextContent(
      "Still offline — press to retry and restore current data.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Simulated offline");

    // 7. Connection restored: retry reconnects, then the fresh snapshot wins.
    fireEvent.click(screen.getByTestId("reconnect"));

    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "reconnecting");
    expect(screen.getByTestId("stale-banner")).toHaveTextContent("RECONNECTING");

    resolveRefresh(createDemoSnapshot(new Date(), "critical"));

    await waitFor(() =>
      expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "alerting"),
    );
    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "critical");
    expect(screen.getByTestId("screen")).toHaveAttribute("data-balance-cents", "125000");
    expect(screen.queryByTestId("stale-banner")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Simulated")).toBeInTheDocument();
  });
});
