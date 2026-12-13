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
    { severity: "info", title: "Spending on track", message: "This month is at 66% of budget." },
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

interface CategoryTotal {
  category: string;
  cents: number;
}

const PRESET_CATEGORIES: Record<DemoPresetId, CategoryTotal[]> = {
  healthy: [
    { category: "Groceries", cents: 298_040 },
    { category: "Transport", cents: 124_000 },
    { category: "Utilities", cents: 118_000 },
    { category: "Dining", cents: 64_000 },
    { category: "Subscriptions", cents: 24_000 },
    { category: "Health", cents: 30_000 },
  ],
  warning: [
    { category: "Groceries", cents: 438_000 },
    { category: "Transport", cents: 198_000 },
    { category: "Utilities", cents: 118_000 },
    { category: "Dining", cents: 116_000 },
  ],
  critical: [
    { category: "Groceries", cents: 298_040 },
    { category: "Transport", cents: 124_000 },
    { category: "Utilities", cents: 118_000 },
    { category: "Dining", cents: 64_000 },
    { category: "Subscriptions", cents: 24_000 },
    { category: "Health", cents: 30_000 },
  ],
};

function dayInCurrentMonth(now: Date, day: number): string {
  const safeDay = Math.min(Math.max(day, 1), now.getDate());
  const date = new Date(now.getFullYear(), now.getMonth(), safeDay);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function splitCents(total: number, parts: number): number[] {
  const safeParts = Math.max(1, Math.min(parts, total));
  const base = Math.floor(total / safeParts);
  const remainder = total % safeParts;
  return Array.from({ length: safeParts }, (_, index) => base + (index < remainder ? 1 : 0));
}

function transactionsForCategory(
  preset: DemoPresetId,
  category: string,
  total: number,
  now: Date,
  startIndex: number,
): Transaction[] {
  const chunks = splitCents(total, Math.min(3, now.getDate()));
  return chunks
    .map((amount, index) => ({
      id: `tx-${preset}-${category.replace(/\s+/g, "-")}-${startIndex + index}`,
      accountId: "cheque",
      date: dayInCurrentMonth(now, index + 1),
      amountCents: -amount,
      category,
      description: `${category} purchase`,
    }))
    .filter((transaction) => transaction.amountCents !== 0);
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
  const transactions: Transaction[] = [
    ...PRESET_CATEGORIES[preset].flatMap((entry, categoryIndex) =>
      transactionsForCategory(preset, entry.category, entry.cents, now, categoryIndex),
    ),
    {
      id: `tx-${preset}-rent`,
      accountId: "cheque",
      date: dayInCurrentMonth(now, Math.min(5, now.getDate())),
      amountCents: -1_250_000,
      category: "Rent",
      description: "Rent payment",
    },
    {
      id: `tx-${preset}-savings-transfer`,
      accountId: "savings",
      date: dayInCurrentMonth(now, Math.min(10, now.getDate())),
      amountCents: -300_000,
      category: "Savings transfer",
      description: "Transfer to savings",
    },
    {
      id: `tx-${preset}-salary`,
      accountId: "cheque",
      date: dayInCurrentMonth(now, 1),
      amountCents: 4_500_000,
      category: "Salary",
      description: "Monthly salary",
    },
  ].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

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
