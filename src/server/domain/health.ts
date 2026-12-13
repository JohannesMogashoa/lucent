import { summariseMonth, type FinanceSnapshot, type HealthState } from "./finance";

export interface Thresholds {
  warningBudgetRatio: number;
  criticalBalanceCents: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  warningBudgetRatio: 0.85,
  criticalBalanceCents: 250_000, // R 2,500.00
};

export function evaluateHealth(
  snapshot: FinanceSnapshot,
  thresholds: Thresholds = DEFAULT_THRESHOLDS,
): HealthState {
  const cheque = snapshot.accounts.find((account) => account.kind === "cheque");
  if (!cheque || snapshot.budgetCents <= 0) return "unknown";

  const spent = summariseMonth(snapshot.transactions, new Date(snapshot.asOf)).spentCents;
  const ratio = spent / snapshot.budgetCents;

  if (cheque.balanceCents < thresholds.criticalBalanceCents) return "critical";
  if (ratio >= thresholds.warningBudgetRatio) return "warning";
  return "healthy";
}
