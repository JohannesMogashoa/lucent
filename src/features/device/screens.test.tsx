import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Simulator } from "./Simulator";
import { calculateFinancials } from "../../server/domain/calculations";
import type { ScreenId } from "../../server/domain/device";
import type { FinanceSnapshot } from "../../server/domain/finance";
import { createDemoSnapshot, type DemoPresetId } from "../../server/infrastructure/demoData";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import { formatZarDevice } from "../../lib/format";

const SCREENS: readonly ScreenId[] = [
  "overview",
  "spending",
  "commitments",
  "savings",
  "notifications",
];

const FIXED_NOW = new Date(2026, 11, 13, 12, 0, 0);

/** jest-dom normalises the element text but not the expected string, and ZAR uses NBSP. */
function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ");
}

function expectTextContaining(element: HTMLElement, expected: string): void {
  expect(normalizeText(element.textContent ?? "")).toContain(normalizeText(expected));
}

function chequeBalance(snapshot: FinanceSnapshot): number {
  return snapshot.accounts.find((account) => account.kind === "cheque")?.balanceCents ?? 0;
}

/** Snapshot with one grocery debited, mirroring the calculations fixture. */
function snapshotWithSpent(spentCents: number): FinanceSnapshot {
  return {
    asOf: FIXED_NOW.toISOString(),
    source: "demo",
    accounts: [
      { id: "cheque", name: "Everyday", kind: "cheque", balanceCents: 1_845_000 },
      { id: "savings", name: "Emergency fund", kind: "savings", balanceCents: 9_640_000 },
    ],
    transactions: [
      {
        id: "groceries",
        accountId: "cheque",
        date: "2026-12-01",
        amountCents: -spentCents,
        category: "Groceries",
        description: "Groceries",
      },
      {
        id: "rent",
        accountId: "cheque",
        date: "2026-12-05",
        amountCents: -1_250_000,
        category: "Rent",
        description: "Rent payment",
      },
      {
        id: "savings-transfer",
        accountId: "savings",
        date: "2026-12-10",
        amountCents: -300_000,
        category: "Savings transfer",
        description: "Transfer to savings",
      },
      {
        id: "salary",
        accountId: "cheque",
        date: "2026-12-01",
        amountCents: 4_500_000,
        category: "Salary",
        description: "Monthly salary",
      },
    ],
    commitments: [
      { id: "car", label: "Car payment", amountCents: 165_000, dueDate: "2026-12-15" },
      { id: "water", label: "Water", amountCents: 62_000, dueDate: "2026-12-20" },
      { id: "insurance", label: "Home insurance", amountCents: 84_000, dueDate: "2026-12-28" },
      { id: "rent-commitment", label: "Rent", amountCents: 1_250_000, dueDate: "2027-01-01" },
    ],
    savingsGoal: {
      id: "emergency",
      name: "Emergency fund",
      targetCents: 15_000_000,
      currentCents: 9_640_000,
    },
    budgetCents: 1_000_000,
    notifications: [
      {
        id: "notification-1",
        severity: "info",
        title: "Spending on track",
        message: "This month is within budget.",
        createdAt: FIXED_NOW.toISOString(),
        acknowledged: false,
      },
    ],
  };
}

async function renderSnapshot(preset: DemoPresetId, snapshot: FinanceSnapshot): Promise<void> {
  const provider: FinanceProvider = { getSnapshot: async () => snapshot };
  const expectedPercent = calculateFinancials(snapshot, new Date(snapshot.asOf)).budget.percent;
  render(<Simulator initialPreset={preset} provider={provider} bootMs={0} holdMs={20} />);

  await waitFor(
    () => {
      expect(screen.getByTestId("device").getAttribute("data-phase")).not.toBe("booting");
      expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", "overview");
      expect(screen.getByTestId("screen")).toHaveAttribute(
        "data-balance-cents",
        String(chequeBalance(snapshot)),
      );
      // The pre-load placeholder uses the same preset, so the budget percent
      // confirms the provider snapshot (and not the placeholder) is live.
      expect(screen.getByTestId("screen-overview")).toHaveAttribute(
        "data-budget-percent",
        String(expectedPercent),
      );
    },
    { timeout: 3000 },
  );
}

async function renderDemo(preset: DemoPresetId): Promise<FinanceSnapshot> {
  const snapshot = createDemoSnapshot(new Date(), preset);
  await renderSnapshot(preset, snapshot);
  return snapshot;
}

/** Clicks the dial from the current screen until the target screen is showing. */
function goTo(screenId: ScreenId): void {
  const current = screen.getByTestId("screen").getAttribute("data-screen") as ScreenId;
  const steps =
    (SCREENS.indexOf(screenId) - SCREENS.indexOf(current) + SCREENS.length) % SCREENS.length;

  for (let index = 0; index < steps; index += 1) {
    fireEvent.click(screen.getByTestId("dial"));
  }

  expect(screen.getByTestId("screen")).toHaveAttribute("data-screen", screenId);
}

describe("Overview screen", () => {
  it("shows the budget position, health status and the earliest upcoming commitment", async () => {
    const snapshot = await renderDemo("upcoming-debit");
    const calculations = calculateFinancials(snapshot, new Date(snapshot.asOf));
    const overview = screen.getByTestId("screen-overview");

    expect(calculations.nextCommitment?.commitment.label).toBe("School fees");
    expect(overview).toHaveAttribute("data-balance-cents", String(chequeBalance(snapshot)));
    expect(overview).toHaveAttribute(
      "data-budget-spent-cents",
      String(calculations.budget.spentCents),
    );
    expect(overview).toHaveAttribute("data-budget-percent", String(calculations.budget.percent));
    expect(overview).toHaveAttribute(
      "data-budget-remaining-cents",
      String(calculations.budget.remainingCents),
    );
    expect(overview).toHaveAttribute("data-next-commitment", "commitment-upcoming");
    expect(overview).toHaveAttribute("data-next-commitment-days", "1");
    expect(overview).toHaveTextContent("Next: School fees");
    expectTextContaining(
      overview,
      `Spent ${formatZarDevice(calculations.budget.spentCents)} of ${formatZarDevice(snapshot.budgetCents)}`,
    );
    expect(overview).toHaveTextContent("HEALTHY");
  });

  it("falls back to the car payment when no debit is due sooner", async () => {
    const snapshot = await renderDemo("healthy");
    const calculations = calculateFinancials(snapshot, new Date(snapshot.asOf));
    const overview = screen.getByTestId("screen-overview");

    expect(calculations.nextCommitment?.commitment.label).toBe("Car payment");
    expect(overview).toHaveAttribute(
      "data-next-commitment",
      calculations.nextCommitment?.commitment.id,
    );
    expect(overview).toHaveTextContent("Next: Car payment");
    expect(overview).toHaveTextContent("HEALTHY");
  });
});

describe("Upcoming debit reminder", () => {
  it("shows the School fees warning on the notifications screen", async () => {
    const snapshot = await renderDemo("upcoming-debit");

    expect(screen.getByTestId("device")).toHaveAttribute("data-health", "healthy");
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "alerting");

    goTo("notifications");

    const schoolFees = screen.getByRole("button", { name: /School fees due tomorrow/ });
    expect(schoolFees).toHaveAttribute("data-severity", "warning");
    expect(schoolFees).toHaveTextContent("R 8,500.00 due in 1 day.");
    expect(
      calculateFinancials(snapshot, new Date(snapshot.asOf)).upcoming[0]?.commitment.label,
    ).toBe("School fees");
  });
});

describe("Spending screen", () => {
  it("derives the healthy budget, percent and remaining from the calculations", async () => {
    const snapshot = await renderDemo("healthy");
    goTo("spending");

    const calculations = calculateFinancials(snapshot, new Date(snapshot.asOf));
    const spending = screen.getByTestId("screen-spending");

    expect(spending).toHaveAttribute("data-spent-cents", String(calculations.budget.spentCents));
    expect(spending).toHaveAttribute("data-budget-percent", String(calculations.budget.percent));
    expect(spending).toHaveAttribute(
      "data-budget-remaining-cents",
      String(calculations.budget.remainingCents),
    );
    expectTextContaining(
      spending,
      `of ${formatZarDevice(snapshot.budgetCents)} · ${calculations.budget.percent}%`,
    );
  });

  it("derives an 84% budget with R 1,600 remaining", async () => {
    const snapshot = snapshotWithSpent(840_000);
    const calculations = calculateFinancials(snapshot, new Date(snapshot.asOf));

    expect(calculations.budget.spentCents).toBe(840_000);
    expect(calculations.budget.percent).toBe(84);
    expect(calculations.budget.remainingCents).toBe(160_000);

    await renderSnapshot("healthy", snapshot);
    goTo("spending");

    const spending = screen.getByTestId("screen-spending");
    expect(spending).toHaveAttribute("data-spent-cents", "840000");
    expect(spending).toHaveAttribute("data-budget-percent", "84");
    expect(spending).toHaveAttribute("data-budget-remaining-cents", "160000");
    expectTextContaining(spending, `of ${formatZarDevice(snapshot.budgetCents)} · 84%`);
  });

  it("keeps the budget derivation under the upcoming-debit scenario and shows the commitment", async () => {
    const snapshot = await renderDemo("upcoming-debit");
    goTo("spending");

    const calculations = calculateFinancials(snapshot, new Date(snapshot.asOf));
    const spending = screen.getByTestId("screen-spending");

    expect(spending).toHaveAttribute("data-spent-cents", String(calculations.budget.spentCents));
    expect(spending).toHaveAttribute("data-budget-percent", String(calculations.budget.percent));
    expect(spending).toHaveAttribute(
      "data-budget-remaining-cents",
      String(calculations.budget.remainingCents),
    );
    expect(screen.getByTestId("device")).toHaveAttribute("data-phase", "alerting");

    goTo("commitments");
    expect(screen.getByTestId("screen-commitments")).toHaveTextContent("School fees");
  });
});

describe("Savings screen", () => {
  it("shows the 75% milestone, remaining amount and Three quarters label", async () => {
    const snapshot = await renderDemo("savings-milestone");
    goTo("savings");

    const calculations = calculateFinancials(snapshot, new Date(snapshot.asOf));
    const savings = screen.getByTestId("screen-savings");

    expect(calculations.savings.percent).toBe(75);
    expect(calculations.savings.milestone).toEqual({ percent: 75, label: "Three quarters" });
    expect(calculations.savings.remainingCents).toBe(37_500_000);

    expect(savings).toHaveAttribute(
      "data-progress-cents",
      String(calculations.savings.currentCents),
    );
    expect(savings).toHaveAttribute("data-progress-percent", "75");
    expect(savings).toHaveAttribute("data-milestone", "Three quarters");
    expectTextContaining(
      savings,
      `${formatZarDevice(calculations.savings.remainingCents)} to go · 75% · Three quarters`,
    );
    expectTextContaining(savings, formatZarDevice(calculations.savings.currentCents));
    expectTextContaining(savings, formatZarDevice(calculations.savings.targetCents));
  });

  it("shows Halfway for the healthy goal", async () => {
    const snapshot = await renderDemo("healthy");
    goTo("savings");

    const calculations = calculateFinancials(snapshot, new Date(snapshot.asOf));
    const savings = screen.getByTestId("screen-savings");

    expect(calculations.savings.percent).toBe(64);
    expect(calculations.savings.milestone).toEqual({ percent: 50, label: "Halfway" });

    expect(savings).toHaveAttribute("data-progress-percent", "64");
    expect(savings).toHaveAttribute("data-milestone", "Halfway");
    expectTextContaining(
      savings,
      `${formatZarDevice(calculations.savings.remainingCents)} to go · 64% · Halfway`,
    );
  });
});
