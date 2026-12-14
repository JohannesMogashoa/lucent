import "server-only";

import { deriveNotifications } from "../../domain/notifications";
import type {
  Account,
  AccountKind,
  Commitment,
  FinanceSnapshot,
  Transaction,
} from "../../domain/finance";
import { FinanceProviderError } from "./errors";
import type { InvestecConfig } from "./config";
import type { RawAccount, RawBalance, RawTransaction } from "./types";

/** Products observed in the sandbox that hold savings rather than day-to-day funds. */
const SAVINGS_PRODUCT_PATTERN = /prime\s*saver|money\s*fund|savings/i;

const MAX_TRANSACTIONS_PER_ACCOUNT = 500;

export interface MappingInput {
  accounts: RawAccount[];
  balances: RawBalance[];
  transactions: RawTransaction[];
  /** Local scheduled bills (not bank data), normally localCommitments(now). */
  commitments: Commitment[];
  now: Date;
  config: InvestecConfig;
  /** Optional per-deployment overrides for the savings target and monthly budget. */
  savingsTargetCents?: number;
  budgetCents?: number;
}

/**
 * Converts a decimal ZAR amount (as returned by the API) into integer cents.
 * Uses fixed-point string arithmetic so values such as 0.1 + 0.2 do not drift.
 */
export function decimalToCents(value: number): number {
  if (!Number.isFinite(value)) {
    throw new FinanceProviderError("invalid_response", "Investec returned a non-finite amount.");
  }

  const sign = value < 0 ? -1 : 1;
  const [whole, fraction = ""] = Math.abs(value).toFixed(2).split(".");
  const cents = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));

  return sign * cents;
}

export function classifyAccountKind(productName: string): AccountKind {
  return SAVINGS_PRODUCT_PATTERN.test(productName) ? "savings" : "cheque";
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function uniqueId(base: string, used: Set<string>): string {
  let id = base;
  let suffix = 2;
  while (used.has(id)) id = `${base}#${suffix}`;
  suffix += 1;
  used.add(id);
  return id;
}

/**
 * Maps verified Investec payloads into the finance domain. Fails closed on any
 * missing balance, orphan transaction or missing cheque account: a partial
 * snapshot would misrepresent the user's position.
 */
export function mapSnapshot(input: MappingInput): FinanceSnapshot {
  const {
    accounts,
    balances,
    transactions,
    commitments,
    now,
    config,
    savingsTargetCents,
    budgetCents,
  } = input;

  const balanceByAccount = new Map<string, RawBalance>();
  for (const balance of balances) {
    if (balanceByAccount.has(balance.accountId)) {
      throw new FinanceProviderError("invalid_response", "Investec returned duplicate balances.");
    }
    balanceByAccount.set(balance.accountId, balance);
  }

  const domainAccounts: Account[] = accounts.map((account) => {
    const balance = balanceByAccount.get(account.accountId);
    if (!balance) {
      throw new FinanceProviderError(
        "invalid_response",
        "Investec returned no balance for one of the accounts.",
      );
    }

    return {
      id: account.accountId,
      name: account.referenceName?.trim() || account.accountName,
      kind: classifyAccountKind(account.productName),
      balanceCents: decimalToCents(balance.availableBalance ?? balance.currentBalance),
    };
  });

  if (!domainAccounts.some((account) => account.kind === "cheque")) {
    throw new FinanceProviderError(
      "invalid_response",
      "Investec returned no cheque (transactional) account.",
    );
  }

  const orderedAccounts = [...domainAccounts].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "cheque" ? -1 : 1;
    return a.id.localeCompare(b.id);
  });

  const accountIds = new Set(orderedAccounts.map((account) => account.id));
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const start = isoDate(monthStart);
  const end = isoDate(nextMonth);

  const byAccount = new Map<string, RawTransaction[]>();
  for (const transaction of transactions) {
    if (!accountIds.has(transaction.accountId)) {
      throw new FinanceProviderError(
        "invalid_response",
        "Investec returned a transaction for an unknown account.",
      );
    }
    // Pending items have no stable uuid and unverified integer units, so they
    // are excluded rather than guessed at.
    if (transaction.status !== "POSTED") continue;
    if (transaction.transactionDate < start || transaction.transactionDate >= end) continue;

    const list = byAccount.get(transaction.accountId) ?? [];
    list.push(transaction);
    byAccount.set(transaction.accountId, list);
  }

  const selected: RawTransaction[] = [];
  for (const items of byAccount.values()) {
    if (items.length > MAX_TRANSACTIONS_PER_ACCOUNT) {
      throw new FinanceProviderError(
        "invalid_response",
        `Investec returned more than ${MAX_TRANSACTIONS_PER_ACCOUNT} transactions for an account.`,
      );
    }
    const newestFirst = [...items].sort(
      (a, b) =>
        b.transactionDate.localeCompare(a.transactionDate) ||
        (b.postedOrder ?? 0) - (a.postedOrder ?? 0),
    );
    selected.push(...newestFirst);
  }

  const usedIds = new Set<string>();
  const mappedTransactions: Transaction[] = selected
    .map((transaction, index) => {
      const magnitude = decimalToCents(Math.abs(transaction.amount));
      const amountCents = transaction.type === "DEBIT" ? -magnitude : magnitude;

      return {
        id: uniqueId(
          transaction.uuid.trim() ||
            `tx-${transaction.accountId}-${transaction.postedOrder ?? index}`,
          usedIds,
        ),
        accountId: transaction.accountId,
        date: transaction.transactionDate,
        amountCents,
        category: transaction.transactionType?.trim() || "Other",
        description:
          transaction.description.trim() || transaction.transactionType?.trim() || "Transaction",
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const savingsCurrentCents = orderedAccounts
    .filter((account) => account.kind === "savings")
    .reduce((total, account) => total + account.balanceCents, 0);

  const snapshot: FinanceSnapshot = {
    asOf: now.toISOString(),
    source: "investec",
    accounts: orderedAccounts,
    transactions: mappedTransactions,
    commitments,
    savingsGoal: {
      id: "emergency",
      name: "Emergency fund",
      targetCents: savingsTargetCents ?? config.savingsGoalTargetCents,
      currentCents: savingsCurrentCents,
    },
    budgetCents: budgetCents ?? config.monthlyBudgetCents,
    notifications: [],
  };

  snapshot.notifications = deriveNotifications(snapshot);

  return snapshot;
}
