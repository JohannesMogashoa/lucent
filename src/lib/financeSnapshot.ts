import { z } from "zod";

const accountSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(["cheque", "savings"]),
  balanceCents: z.number().int(),
});

const transactionSchema = z.strictObject({
  id: z.string().min(1),
  accountId: z.string().min(1),
  date: z.iso.date(),
  amountCents: z.number().int(),
  category: z.string().min(1),
  description: z.string().min(1),
});

const commitmentSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  amountCents: z.number().int(),
  dueDate: z.iso.date(),
});

const savingsGoalSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  targetCents: z.number().int().positive(),
  currentCents: z.number().int(),
});

const notificationSchema = z.strictObject({
  id: z.string().min(1),
  severity: z.enum(["info", "warning", "critical"]),
  title: z.string().min(1),
  message: z.string().min(1),
  createdAt: z.iso.datetime(),
  acknowledged: z.boolean(),
});

export const financeSnapshotSchema = z.strictObject({
  asOf: z.iso.datetime(),
  source: z.enum(["demo", "investec"]),
  accounts: z.array(accountSchema).min(1),
  transactions: z.array(transactionSchema),
  commitments: z.array(commitmentSchema),
  savingsGoal: savingsGoalSchema,
  budgetCents: z.number().int().positive(),
  notifications: z.array(notificationSchema),
});

export type FinanceSnapshotWire = z.infer<typeof financeSnapshotSchema>;

export function parseFinanceSnapshot(value: unknown): FinanceSnapshotWire {
  return financeSnapshotSchema.parse(value);
}
