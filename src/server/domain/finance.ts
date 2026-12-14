export type HealthState = "healthy" | "warning" | "critical" | "unknown";

export type AccountKind = "cheque" | "savings";

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  balanceCents: number;
}

export interface Transaction {
  id: string;
  accountId: string;
  /** YYYY-MM-DD, local calendar date. */
  date: string;
  /** Debits are negative, credits are positive. Integer cents. */
  amountCents: number;
  category: string;
  description: string;
}

export interface Commitment {
  id: string;
  label: string;
  amountCents: number;
  /** YYYY-MM-DD, local calendar date. */
  dueDate: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetCents: number;
  currentCents: number;
}

export interface Notification {
  id: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  /** ISO 8601 timestamp. */
  createdAt: string;
  acknowledged: boolean;
}

export type FinanceSource = "demo" | "investec";

export interface FinanceSnapshot {
  /** ISO 8601 timestamp for the snapshot. */
  asOf: string;
  /** Provenance of the data; screens and the header badge render it rather than trusting a prop. */
  source: FinanceSource;
  accounts: Account[];
  transactions: Transaction[];
  commitments: Commitment[];
  savingsGoal: SavingsGoal;
  budgetCents: number;
  notifications: Notification[];
}

const EXCLUDED_CATEGORIES = new Set(["Rent", "Savings transfer"]);

export interface MonthSummary {
  spentCents: number;
  incomeCents: number;
  categories: { category: string; spentCents: number }[];
}

export function summariseMonth(transactions: readonly Transaction[], now: Date): MonthSummary {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const spentByCategory = new Map<string, number>();
  let spentCents = 0;
  let incomeCents = 0;

  for (const transaction of transactions) {
    const date = new Date(`${transaction.date}T00:00:00`);
    if (date < start || date >= end) continue;
    if (transaction.amountCents >= 0) {
      incomeCents += transaction.amountCents;
      continue;
    }
    if (EXCLUDED_CATEGORIES.has(transaction.category)) continue;

    const amount = -transaction.amountCents;
    spentCents += amount;
    spentByCategory.set(
      transaction.category,
      (spentByCategory.get(transaction.category) ?? 0) + amount,
    );
  }

  const categories = [...spentByCategory.entries()]
    .map(([category, spent]) => ({ category, spentCents: spent }))
    .sort((a, b) => b.spentCents - a.spentCents || a.category.localeCompare(b.category));

  return { spentCents, incomeCents, categories };
}
