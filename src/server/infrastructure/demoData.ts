import type {
  Account,
  Commitment,
  FinanceSnapshot,
  Notification,
  SavingsGoal,
  Transaction,
} from "../domain/finance";

export type DemoPresetId = "healthy" | "warning" | "critical";

const BUDGET_CENTS = 1_000_000; // R 10,000.00
const SAVINGS_BALANCE_CENTS = 9_640_000; // R 96,400.00
const SAVINGS_GOAL_TARGET_CENTS = 15_000_000; // R 150,000.00

const CHEQUE_BALANCE_CENTS: Record<DemoPresetId, number> = {
  healthy: 1_845_000,
  warning: 1_845_000,
  critical: 125_000,
};

const COMMITMENT_TEMPLATES = [
  { label: "Car payment", cents: 165_000, days: 2 },
  { label: "Water", cents: 62_000, days: 7 },
  { label: "Home insurance", cents: 84_000, days: 15 },
  { label: "Rent", cents: 1_250_000, days: 19 },
] as const;

type NotificationTemplate = Omit<Notification, "id" | "createdAt" | "acknowledged">;

const NOTIFICATION_TEMPLATES: Record<DemoPresetId, NotificationTemplate[]> = {
  healthy: [
    { severity: "info", title: "Spending on track", message: "This month is at 63% of budget." },
    { severity: "info", title: "Car payment due soon", message: "R 1,650.00 due in 2 days." },
    {
      severity: "info",
      title: "Emergency fund progress",
      message: "R 96,400.00 of R 150,000.00 saved.",
    },
  ],
  warning: [
    {
      severity: "warning",
      title: "Budget at 87%",
      message: "Spending is close to the R 10,000.00 monthly budget.",
    },
    { severity: "info", title: "Car payment due soon", message: "R 1,650.00 due in 2 days." },
    {
      severity: "info",
      title: "Emergency fund progress",
      message: "R 96,400.00 of R 150,000.00 saved.",
    },
  ],
  critical: [
    {
      severity: "critical",
      title: "Low available balance",
      message: "Cheque balance is R 1,250.00.",
    },
    { severity: "info", title: "Car payment due soon", message: "R 1,650.00 due in 2 days." },
    {
      severity: "info",
      title: "Emergency fund progress",
      message: "R 96,400.00 of R 150,000.00 saved.",
    },
  ],
};

function daysFromNow(now: Date, days: number): string {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

export function createDemoSnapshot(now: Date, preset: DemoPresetId): FinanceSnapshot {
  const accounts: Account[] = [
    { id: "cheque", name: "Everyday", kind: "cheque", balanceCents: CHEQUE_BALANCE_CENTS[preset] },
    { id: "savings", name: "Emergency fund", kind: "savings", balanceCents: SAVINGS_BALANCE_CENTS },
  ];
  const savingsGoal: SavingsGoal = {
    id: "emergency",
    name: "Emergency fund",
    targetCents: SAVINGS_GOAL_TARGET_CENTS,
    currentCents: SAVINGS_BALANCE_CENTS,
  };
  const commitments: Commitment[] = COMMITMENT_TEMPLATES.map((template, index) => ({
    id: `commitment-${index + 1}`,
    label: template.label,
    amountCents: template.cents,
    dueDate: daysFromNow(now, template.days),
  }));
  const notifications: Notification[] = NOTIFICATION_TEMPLATES[preset].map((template, index) => ({
    ...template,
    id: `notification-${preset}-${index + 1}`,
    createdAt: new Date(
      now.getTime() -
        (index === 0
          ? 2 * 60 * 60 * 1000
          : index === 1
            ? 24 * 60 * 60 * 1000
            : 2 * 24 * 60 * 60 * 1000),
    ).toISOString(),
    acknowledged: false,
  }));
  const transactions: Transaction[] = [];

  return {
    asOf: now.toISOString(),
    accounts,
    transactions,
    commitments,
    savingsGoal,
    budgetCents: BUDGET_CENTS,
    notifications,
  };
}
