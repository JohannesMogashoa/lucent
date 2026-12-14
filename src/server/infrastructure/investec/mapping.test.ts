import { describe, expect, it } from "vitest";
import { decimalToCents, mapSnapshot, type MappingInput } from "./mapping";
import {
  parseAccountsResponse,
  parseBalanceResponse,
  parseTransactionsResponse,
  type RawAccount,
  type RawBalance,
  type RawTransaction,
} from "./types";
import { localCommitments } from "./commitments";
import type { InvestecConfig } from "./config";
import { FinanceProviderError } from "./errors";

const NOW = new Date(2026, 11, 14, 12, 0, 0);

const CONFIG: InvestecConfig = {
  clientId: "client-id",
  clientSecret: "client-secret",
  apiKey: "api-key",
  environment: "sandbox",
  baseUrl: "https://sandbox.test",
  tokenUrl: "https://sandbox.test/identity/v2/oauth2/token",
  accountsUrl: "https://sandbox.test/za/pb/v1/accounts",
  timeoutMs: 1000,
  monthlyBudgetCents: 1_000_000,
  savingsGoalTargetCents: 15_000_000,
};

function account(overrides: Partial<RawAccount> = {}): RawAccount {
  const base: RawAccount = {
    accountId: "cheque-1",
    accountName: "Everyday",
    productName: "Private Bank Account",
  };
  return parseAccountsResponse({ data: { accounts: [{ ...base, ...overrides }] } })[0]!;
}

function balance(
  accountId: string,
  currentBalance: number,
  availableBalance: number | null = currentBalance,
): RawBalance {
  return parseBalanceResponse({
    data: { accountId, currentBalance, availableBalance, currency: "ZAR" },
  });
}

function transaction(overrides: Partial<RawTransaction> = {}): RawTransaction {
  const base: RawTransaction = {
    accountId: "cheque-1",
    type: "DEBIT",
    status: "POSTED",
    description: "Car payment",
    amount: 1650,
    transactionDate: "2026-12-10",
    uuid: "uuid-1",
  };
  return parseTransactionsResponse({ data: { transactions: [{ ...base, ...overrides }] } })[0]!;
}

function input(overrides: Partial<MappingInput> = {}): MappingInput {
  return {
    accounts: [
      account({
        accountId: "cheque-1",
        accountName: "Everyday",
        productName: "Private Bank Account",
      }),
      account({ accountId: "savings-1", accountName: "Emergency fund", productName: "PrimeSaver" }),
    ],
    balances: [balance("cheque-1", 18_450), balance("savings-1", 96_400)],
    transactions: [
      transaction({
        accountId: "cheque-1",
        type: "DEBIT",
        amount: 1650,
        transactionDate: "2026-12-10",
        description: "Car payment",
        transactionType: "DirectDebits",
        uuid: "uuid-1",
      }),
    ],
    commitments: localCommitments(NOW),
    now: NOW,
    config: CONFIG,
    ...overrides,
  };
}

describe("decimalToCents", () => {
  it("converts decimal ZAR to integer cents without float drift", () => {
    expect(decimalToCents(0.1 + 0.2)).toBe(30);
    expect(decimalToCents(33607.16)).toBe(3_360_716);
    expect(decimalToCents(-1250.5)).toBe(-125_050);
  });

  it("rejects non-finite amounts", () => {
    expect(() => decimalToCents(Number.NaN)).toThrow(FinanceProviderError);
    expect(() => decimalToCents(Number.POSITIVE_INFINITY)).toThrow(FinanceProviderError);
  });
});

describe("mapSnapshot", () => {
  it("classifies savings products and orders the cheque first", () => {
    const snapshot = mapSnapshot(input());

    expect(snapshot.accounts.map((entry) => [entry.id, entry.kind])).toEqual([
      ["cheque-1", "cheque"],
      ["savings-1", "savings"],
    ]);
    expect(snapshot.accounts[0]?.name).toBe("Everyday");
    expect(snapshot.accounts[1]?.name).toBe("Emergency fund");
  });

  it("falls back to the account name when no reference name exists", () => {
    const snapshot = mapSnapshot(input());

    expect(snapshot.accounts[0]?.name).toBe("Everyday");
  });

  it("maps debit to negative and credit to positive cents", () => {
    const snapshot = mapSnapshot(
      input({
        transactions: [
          transaction({ uuid: "d1", type: "DEBIT", amount: 1650, transactionDate: "2026-12-10" }),
          transaction({ uuid: "c1", type: "CREDIT", amount: 4500, transactionDate: "2026-12-11" }),
        ],
      }),
    );

    expect(snapshot.transactions.map((entry) => entry.amountCents)).toEqual([-165_000, 450_000]);
  });

  it("uses availableBalance when present and currentBalance otherwise", () => {
    const snapshot = mapSnapshot(
      input({ balances: [balance("cheque-1", 20_000, 19_999.5), balance("savings-1", 96_400)] }),
    );

    expect(snapshot.accounts[0]?.balanceCents).toBe(1_999_950);
  });

  it("filters transactions to the current calendar month", () => {
    const snapshot = mapSnapshot(
      input({
        transactions: [
          transaction({ uuid: "nov", transactionDate: "2026-11-30", amount: 999 }),
          transaction({ uuid: "dec", transactionDate: "2026-12-01", amount: 500 }),
        ],
      }),
    );

    expect(snapshot.transactions.map((entry) => entry.id)).toEqual(["dec"]);
  });

  it("drops pending transactions whose id and units are not stable", () => {
    const snapshot = mapSnapshot(
      input({
        transactions: [
          transaction({
            uuid: "p1",
            status: "PENDING",
            amount: 999,
            transactionDate: "2026-12-14",
          }),
        ],
      }),
    );

    expect(snapshot.transactions).toHaveLength(0);
  });

  it("generates stable ids when the API has no uuid", () => {
    const first = mapSnapshot(
      input({
        transactions: [
          transaction({ uuid: "", postedOrder: 42, amount: 100, transactionDate: "2026-12-10" }),
        ],
      }),
    );
    const second = mapSnapshot(
      input({
        transactions: [
          transaction({ uuid: "", postedOrder: 42, amount: 100, transactionDate: "2026-12-10" }),
        ],
      }),
    );

    expect(first.transactions[0]?.id).toBe("tx-cheque-1-42");
    expect(first.transactions[0]?.id).toBe(second.transactions[0]?.id);
  });

  it("throws when an account has no balance", () => {
    expect(() => mapSnapshot(input({ balances: [balance("savings-1", 96_400)] }))).toThrow(
      FinanceProviderError,
    );
    expect(() => mapSnapshot(input({ balances: [balance("savings-1", 96_400)] }))).toThrow(
      /balance/i,
    );
  });

  it("throws when there is no cheque account", () => {
    expect(() =>
      mapSnapshot(
        input({
          accounts: [account({ accountId: "savings-1", productName: "PrimeSaver" })],
          balances: [balance("savings-1", 96_400)],
        }),
      ),
    ).toThrow(/cheque/i);
  });

  it("includes local commitments, configured budget/target and derived notifications", () => {
    const snapshot = mapSnapshot(input());

    expect(snapshot.commitments).toHaveLength(4);
    expect(snapshot.budgetCents).toBe(1_000_000);
    expect(snapshot.savingsGoal).toMatchObject({
      id: "emergency",
      name: "Emergency fund",
      targetCents: 15_000_000,
      currentCents: 9_640_000,
    });
    expect(snapshot.notifications.length).toBeGreaterThan(0);
    expect(snapshot.notifications.some((entry) => entry.id === "notification-upcoming")).toBe(true);
  });

  it("sets asOf to the fetch time and source to investec", () => {
    const snapshot = mapSnapshot(input());

    expect(snapshot.asOf).toBe(NOW.toISOString());
    expect(snapshot.source).toBe("investec");
  });

  it("keeps at most the newest 500 transactions per account", () => {
    const many = [
      ...Array.from({ length: 300 }, (_, index) =>
        transaction({
          uuid: `old-${index}`,
          amount: 10,
          transactionDate: "2026-12-01",
          postedOrder: index,
        }),
      ),
      ...Array.from({ length: 300 }, (_, index) =>
        transaction({
          uuid: `new-${index}`,
          amount: 20,
          transactionDate: "2026-12-31",
          postedOrder: 300 + index,
        }),
      ),
    ];

    const snapshot = mapSnapshot(input({ transactions: many }));

    expect(snapshot.transactions).toHaveLength(500);
    expect(snapshot.transactions.filter((entry) => entry.date === "2026-12-31")).toHaveLength(300);
    expect(snapshot.transactions.filter((entry) => entry.date === "2026-12-01")).toHaveLength(200);
    expect(snapshot.transactions[0]?.date).toBe("2026-12-01");
    expect(snapshot.transactions.at(-1)?.date).toBe("2026-12-31");
  });
});
