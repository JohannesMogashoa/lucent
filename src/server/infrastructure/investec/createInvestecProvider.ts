import "server-only";

import type { FinanceProvider } from "../financeProvider";
import type { FinanceSnapshot } from "../../domain/finance";
import type { InvestecConfig } from "./config";
import { TokenStore, fetchToken } from "./auth";
import { requestJson } from "./http";
import type { LocalSettings } from "../../domain/settings";
import { mapSnapshot } from "./mapping";
import { localCommitments } from "./commitments";
import { parseAccountsResponse, parseBalanceResponse, parseTransactionsPage } from "./types";
import { FinanceProviderError } from "./errors";

const MAX_ACCOUNTS = 20;
const MAX_CONCURRENCY = 2;
const TRANSACTIONS_PATH = "/za/pb/v1/accounts";

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  run: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const worker = async () => {
    for (;;) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      results[index] = await run(items[index]!);
    }
  };

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));

  return results;
}

function isoDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}`, Accept: "application/json" };
}

/**
 * Server-side, read-only Investec provider. Talks to the account, balance and
 * posted-transaction endpoints only; there is no write path in this codebase.
 */
export function createInvestecProvider(
  config: InvestecConfig,
  tokenStore: TokenStore = new TokenStore(() => fetchToken(config)),
  settings?: LocalSettings,
): FinanceProvider {
  return {
    async getSnapshot(now: Date): Promise<FinanceSnapshot> {
      const token = await tokenStore.get();
      const headers = authHeaders(token);

      const accounts = parseAccountsResponse(
        await requestJson(config.accountsUrl, { headers }, config.timeoutMs),
      );
      if (accounts.length === 0) {
        throw new FinanceProviderError("invalid_response", "Investec returned no accounts.");
      }
      if (accounts.length > MAX_ACCOUNTS) {
        throw new FinanceProviderError("invalid_response", "Investec returned too many accounts.");
      }

      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const from = isoDate(monthStart);
      const to = isoDate(monthEnd);

      const details = await mapWithConcurrency(accounts, MAX_CONCURRENCY, async (account) => {
        const accountPath = `${TRANSACTIONS_PATH}/${encodeURIComponent(account.accountId)}`;
        const fetchTransactions = async () => {
          const page = parseTransactionsPage(
            await requestJson(
              `${config.baseUrl}${accountPath}/transactions?fromDate=${from}&toDate=${to}`,
              { headers },
              config.timeoutMs,
            ),
          );
          if (page.totalPages > 1) {
            throw new FinanceProviderError(
              "invalid_response",
              "Investec returned multiple pages; pagination is not implemented.",
            );
          }
          return page.transactions;
        };

        const [balance, transactions] = await Promise.all([
          requestJson(
            `${config.baseUrl}${accountPath}/balance`,
            { headers },
            config.timeoutMs,
          ).then(parseBalanceResponse),
          fetchTransactions(),
        ]);

        return { account, balance, transactions };
      });

      return mapSnapshot({
        accounts: details.map((detail) => detail.account),
        balances: details.map((detail) => detail.balance),
        transactions: details.flatMap((detail) => detail.transactions),
        commitments: settings?.commitments ?? localCommitments(now),
        now,
        config,
        budgetCents: settings?.budgetCents,
        savingsTargetCents: settings?.savingsTargetCents,
      });
    },
  };
}
