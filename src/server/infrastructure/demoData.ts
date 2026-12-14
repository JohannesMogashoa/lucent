import type { Commitment, FinanceSnapshot, Notification, Transaction } from "../domain/finance";

export type DemoPresetId =
  "healthy" | "warning" | "critical" | "upcoming-debit" | "savings-milestone";

const BUDGET_CENTS = 1_000_000; // R 10,000.00

const SAVINGS_GOAL_TARGET_CENTS: Record<DemoPresetId, number> = {
  healthy: 15_000_000,
  warning: 15_000_000,
  critical: 15_000_000,
  "upcoming-debit": 15_000_000,
  "savings-milestone": 150_000_000,
};

const CHEQUE_BALANCE_CENTS: Record<DemoPresetId, number> = {
  healthy: 1_845_000,
  warning: 1_845_000,
  critical: 125_000,
  "upcoming-debit": 1_845_000,
  "savings-milestone": 1_845_000,
};

const SAVINGS_CURRENT_CENTS: Record<DemoPresetId, number> = {
  healthy: 9_640_000,
  warning: 9_640_000,
  critical: 9_640_000,
  "upcoming-debit": 9_640_000,
  "savings-milestone": 112_500_000,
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
  "upcoming-debit": [
    {
      severity: "warning",
      title: "School fees due tomorrow",
      message: "R 8,500.00 due in 1 day.",
    },
    { severity: "info", title: "Car payment due soon", message: "R 1,650.00 due in 2 days." },
    {
      severity: "info",
      title: "Emergency fund progress",
      message: "R 96,400.00 of R 150,000.00 saved.",
    },
  ],
  "savings-milestone": [
    {
      severity: "info",
      title: "Savings milestone: 75%",
      message: "R 1,125,000.00 of R 1,500,000.00 saved.",
    },
    { severity: "info", title: "Car payment due soon", message: "R 1,650.00 due in 2 days." },
    { severity: "info", title: "Spending on track", message: "This month is at 66% of budget." },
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
  "upcoming-debit": [
    { category: "Groceries", cents: 298_040 },
    { category: "Transport", cents: 124_000 },
    { category: "Utilities", cents: 118_000 },
    { category: "Dining", cents: 64_000 },
    { category: "Subscriptions", cents: 24_000 },
    { category: "Health", cents: 30_000 },
  ],
  "savings-milestone": [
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

export interface DemoSnapshotOptions {
  seed?: number;
}

const DEFAULT_DEMO_SEED = 20_261_213;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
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
  random: () => number,
): Transaction[] {
  const parts = 1 + Math.floor(random() * 3);
  const safeParts = Math.max(1, Math.min(parts, Math.max(1, Math.floor(total / 100))));
  const chunks = splitCents(total, safeParts);
  const startDay = 1 + Math.floor(random() * Math.max(1, now.getDate() - chunks.length));

  return chunks
    .map((amount, index) => ({
      id: `tx-${preset}-${category.replace(/\s+/g, "-")}-${startIndex + index}`,
      accountId: "cheque",
      date: dayInCurrentMonth(now, startDay + index),
      amountCents: -amount,
      category,
      description: `${category} purchase`,
    }))
    .filter((transaction) => transaction.amountCents !== 0);
}

export function createDemoSnapshot(
  now: Date,
  preset: DemoPresetId,
  options: DemoSnapshotOptions = {},
): FinanceSnapshot {
  const random = mulberry32(options.seed ?? DEFAULT_DEMO_SEED);
  const commitments: Commitment[] = [
    ...COMMITMENT_TEMPLATES.map((template, index) => ({
      id: `commitment-${index + 1}`,
      label: template.label,
      amountCents: template.cents,
      dueDate: daysFromNow(now, template.days),
    })),
    ...(preset === "upcoming-debit"
      ? [
          {
            id: "commitment-upcoming",
            label: "School fees",
            amountCents: 850_000,
            dueDate: daysFromNow(now, 1),
          },
        ]
      : []),
  ];
  const savingsCurrentCents = SAVINGS_CURRENT_CENTS[preset];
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
      transactionsForCategory(preset, entry.category, entry.cents, now, categoryIndex, random),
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
    source: "demo",
    accounts: [
      {
        id: "cheque",
        name: "Everyday",
        kind: "cheque",
        balanceCents: CHEQUE_BALANCE_CENTS[preset],
      },
      { id: "savings", name: "Emergency fund", kind: "savings", balanceCents: savingsCurrentCents },
    ],
    transactions,
    commitments,
    savingsGoal: {
      id: "emergency",
      name: "Emergency fund",
      targetCents: SAVINGS_GOAL_TARGET_CENTS[preset],
      currentCents: savingsCurrentCents,
    },
    budgetCents: BUDGET_CENTS,
    notifications,
  };
}
