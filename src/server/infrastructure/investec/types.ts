import { z } from "zod";

/**
 * Raw Investec Private Bank payload shapes captured from the official docs and
 * verified against the live sandbox on 2026-12-14 (see docs/investec-api-notes.md).
 *
 * Posted transactions are decimal ZAR magnitudes with the sign in `type`; pending
 * items carry an empty uuid, integer amounts and null posting dates, so they are
 * filtered out before mapping.
 */
export const rawAccountSchema = z.strictObject({
  accountId: z.string().min(1),
  accountName: z.string().min(1),
  productName: z.string().min(1),
  referenceName: z.string().optional(),
  accountNumber: z.string().optional(),
  kycCompliant: z.boolean().optional(),
  profileId: z.string().optional(),
  profileName: z.string().optional(),
});

export const rawBalanceSchema = z.strictObject({
  accountId: z.string().min(1),
  currentBalance: z.number(),
  availableBalance: z.number().nullable().optional(),
  currency: z.string().min(3),
  budgetBalance: z.number().optional(),
  straightBalance: z.number().optional(),
  cashBalance: z.number().optional(),
});

export const rawTransactionSchema = z.strictObject({
  accountId: z.string().min(1),
  type: z.enum(["DEBIT", "CREDIT"]),
  status: z.enum(["POSTED", "PENDING"]),
  description: z.string(),
  amount: z.number(),
  transactionDate: z.iso.date(),
  uuid: z.string(),
  transactionType: z.string().nullable().optional(),
  postedOrder: z.number().int().optional(),
  postingDate: z.iso.date().nullable().optional(),
  valueDate: z.iso.date().nullable().optional(),
  actionDate: z.iso.date().nullable().optional(),
  runningBalance: z.number().optional(),
  cardNumber: z.string().optional(),
});

const accountsResponseSchema = z.object({
  data: z.strictObject({ accounts: z.array(rawAccountSchema) }),
});

const balanceResponseSchema = z.object({
  data: rawBalanceSchema,
});

const transactionsResponseSchema = z.object({
  data: z.strictObject({ transactions: z.array(rawTransactionSchema) }),
  meta: z.object({ totalPages: z.number().int().nonnegative() }).optional(),
});

export type RawAccount = z.infer<typeof rawAccountSchema>;
export type RawBalance = z.infer<typeof rawBalanceSchema>;
export type RawTransaction = z.infer<typeof rawTransactionSchema>;

export function parseAccountsResponse(value: unknown): RawAccount[] {
  return accountsResponseSchema.parse(value).data.accounts;
}

export function parseBalanceResponse(value: unknown): RawBalance {
  return balanceResponseSchema.parse(value).data;
}

export function parseTransactionsResponse(value: unknown): RawTransaction[] {
  return parseTransactionsPage(value).transactions;
}

export interface TransactionsPage {
  transactions: RawTransaction[];
  totalPages: number;
}

export function parseTransactionsPage(value: unknown): TransactionsPage {
  const parsed = transactionsResponseSchema.parse(value);
  return {
    transactions: parsed.data.transactions,
    totalPages: parsed.meta?.totalPages ?? 1,
  };
}
