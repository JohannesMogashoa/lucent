import { summariseMonth, type Commitment, type FinanceSnapshot } from "./finance";

export interface BudgetProgress {
  spentCents: number;
  incomeCents: number;
  budgetCents: number;
  remainingCents: number;
  ratio: number;
  percent: number;
}

export interface UpcomingCommitment {
  commitment: Commitment;
  daysUntil: number;
}

export interface SavingsMilestone {
  percent: number;
  label: string;
}

export interface SavingsProgress {
  currentCents: number;
  targetCents: number;
  remainingCents: number;
  percent: number;
  milestone: SavingsMilestone | null;
}

export interface FinancialCalculations {
  budget: BudgetProgress;
  upcoming: UpcomingCommitment[];
  nextCommitment: UpcomingCommitment | null;
  savings: SavingsProgress;
}

export interface CalculateOptions {
  upcomingHorizonDays?: number;
  milestones?: readonly SavingsMilestone[];
}

export const DEFAULT_UPCOMING_HORIZON_DAYS = 30;

export const DEFAULT_SAVINGS_MILESTONES: readonly SavingsMilestone[] = [
  { percent: 25, label: "Quarter" },
  { percent: 50, label: "Halfway" },
  { percent: 75, label: "Three quarters" },
  { percent: 100, label: "Complete" },
];

function startOfLocalDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function daysUntil(dueDate: string, now: Date): number {
  const due = new Date(`${dueDate}T00:00:00`);
  return Math.round((due.getTime() - startOfLocalDay(now).getTime()) / 86_400_000);
}

export function calculateFinancials(
  snapshot: FinanceSnapshot,
  now: Date = new Date(),
  options: CalculateOptions = {},
): FinancialCalculations {
  const summary = summariseMonth(snapshot.transactions, now);
  const horizon = options.upcomingHorizonDays ?? DEFAULT_UPCOMING_HORIZON_DAYS;
  const milestones = options.milestones ?? DEFAULT_SAVINGS_MILESTONES;

  const budgetRatio = snapshot.budgetCents > 0 ? summary.spentCents / snapshot.budgetCents : 0;
  const budgetPercent = snapshot.budgetCents > 0 ? Math.min(100, Math.round(budgetRatio * 100)) : 0;

  const upcoming = snapshot.commitments
    .map((commitment) => ({ commitment, daysUntil: daysUntil(commitment.dueDate, now) }))
    .filter((entry) => entry.daysUntil <= horizon)
    .sort(
      (a, b) =>
        a.commitment.dueDate.localeCompare(b.commitment.dueDate) ||
        a.commitment.id.localeCompare(b.commitment.id),
    );

  const savingsPercent =
    snapshot.savingsGoal.targetCents > 0
      ? Math.min(
          100,
          Math.round((snapshot.savingsGoal.currentCents / snapshot.savingsGoal.targetCents) * 100),
        )
      : 0;

  const milestone =
    savingsPercent > 0
      ? ([...milestones]
          .filter((entry) => entry.percent <= savingsPercent)
          .sort((a, b) => b.percent - a.percent)[0] ?? null)
      : null;

  return {
    budget: {
      spentCents: summary.spentCents,
      incomeCents: summary.incomeCents,
      budgetCents: snapshot.budgetCents,
      remainingCents: snapshot.budgetCents - summary.spentCents,
      ratio: budgetRatio,
      percent: budgetPercent,
    },
    upcoming,
    nextCommitment: upcoming[0] ?? null,
    savings: {
      currentCents: snapshot.savingsGoal.currentCents,
      targetCents: snapshot.savingsGoal.targetCents,
      remainingCents: snapshot.savingsGoal.targetCents - snapshot.savingsGoal.currentCents,
      percent: savingsPercent,
      milestone,
    },
  };
}
