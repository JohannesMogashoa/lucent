import { formatZar } from "../../lib/format";
import { calculateFinancials } from "./calculations";
import { DEFAULT_THRESHOLDS, evaluateHealth, type Thresholds } from "./health";
import type { FinanceSnapshot, Notification } from "./finance";

const SAVINGS_MILESTONE_PERCENT = 75;
const UPCOMING_HORIZON_DAYS = 3;
const MAX_NOTIFICATIONS = 4;

const SEVERITY_RANK = { critical: 0, warning: 1, info: 2 } as const;

function notification(
  id: string,
  severity: Notification["severity"],
  title: string,
  message: string,
  createdAt: string,
): Notification {
  return { id, severity, title, message, createdAt, acknowledged: false };
}

/**
 * Derives the live notification set from a snapshot: low balance, budget
 * progress, an upcoming bill inside three days, and either a savings milestone
 * or an on-track note. Ids are stable so acknowledgement survives refreshes;
 * the list is capped and ordered critical → warning → info.
 */
export function deriveNotifications(
  snapshot: FinanceSnapshot,
  thresholds: Thresholds = DEFAULT_THRESHOLDS,
): Notification[] {
  const now = new Date(snapshot.asOf);
  const calculations = calculateFinancials(snapshot, now);
  const health = evaluateHealth(snapshot, thresholds);
  const cheque = snapshot.accounts.find((account) => account.kind === "cheque");
  const candidates: Notification[] = [];

  if (cheque && cheque.balanceCents < thresholds.criticalBalanceCents) {
    candidates.push(
      notification(
        "notification-low-balance",
        "critical",
        "Low available balance",
        `Cheque balance is ${formatZar(cheque.balanceCents)}.`,
        snapshot.asOf,
      ),
    );
  }

  if (calculations.budget.ratio >= thresholds.warningBudgetRatio) {
    candidates.push(
      notification(
        "notification-budget",
        "warning",
        `Budget at ${calculations.budget.percent}%`,
        `This month is at ${calculations.budget.percent}% of the ${formatZar(
          calculations.budget.budgetCents,
        )} budget.`,
        snapshot.asOf,
      ),
    );
  }

  const upcoming = calculations.nextCommitment;
  if (upcoming && upcoming.daysUntil <= UPCOMING_HORIZON_DAYS) {
    const days = upcoming.daysUntil;
    const when =
      days < 0
        ? `${-days} ${Math.abs(days) === 1 ? "day" : "days"} overdue`
        : days === 0
          ? "due today"
          : `in ${days} ${days === 1 ? "day" : "days"}`;

    candidates.push(
      notification(
        "notification-upcoming",
        days <= 0 ? "warning" : "info",
        `${upcoming.commitment.label} due soon`,
        `${formatZar(upcoming.commitment.amountCents)} ${when}.`,
        snapshot.asOf,
      ),
    );
  }

  if (calculations.savings.percent >= SAVINGS_MILESTONE_PERCENT) {
    candidates.push(
      notification(
        "notification-savings",
        "info",
        `Savings milestone: ${calculations.savings.percent}%`,
        `${formatZar(calculations.savings.currentCents)} of ${formatZar(
          calculations.savings.targetCents,
        )} saved.`,
        snapshot.asOf,
      ),
    );
  } else if (health === "healthy") {
    candidates.push(
      notification(
        "notification-on-track",
        "info",
        "Spending on track",
        `This month is at ${calculations.budget.percent}% of budget.`,
        snapshot.asOf,
      ),
    );
  }

  const byId = new Map<string, Notification>();
  for (const candidate of candidates) {
    if (!byId.has(candidate.id)) byId.set(candidate.id, candidate);
  }

  return [...byId.values()]
    .sort(
      (a, b) =>
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, MAX_NOTIFICATIONS);
}
