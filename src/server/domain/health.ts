import { summariseMonth, type FinanceSnapshot, type HealthState } from "./finance";

export interface Thresholds {
  warningBudgetRatio: number;
  criticalBalanceCents: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  warningBudgetRatio: 0.85,
  criticalBalanceCents: 250_000, // R 2,500.00
};

export function resolveThresholds(overrides: Partial<Thresholds> = {}): Thresholds {
  const thresholds: Thresholds = { ...DEFAULT_THRESHOLDS, ...overrides };

  if (
    !Number.isFinite(thresholds.warningBudgetRatio) ||
    thresholds.warningBudgetRatio < 0 ||
    thresholds.warningBudgetRatio > 1 ||
    !Number.isFinite(thresholds.criticalBalanceCents) ||
    thresholds.criticalBalanceCents < 0
  ) {
    throw new RangeError("Invalid financial thresholds");
  }

  return thresholds;
}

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
