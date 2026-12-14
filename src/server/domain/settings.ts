import { z } from "zod";

import type { Commitment } from "./finance";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected an ISO date (YYYY-MM-DD).")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Expected a real calendar date.");

const commitmentSchema = z
  .object({
    id: z.string().min(1).max(120),
    label: z.string().min(1).max(120),
    amountCents: z.number().int().positive().max(1_000_000_000),
    dueDate: isoDate,
  })
  .strict();

export const localSettingsSchema = z
  .object({
    budgetCents: z.number().int().positive().max(10_000_000_000),
    savingsTargetCents: z.number().int().positive().max(10_000_000_000),
    commitments: z.array(commitmentSchema).max(50),
  })
  .strict()
  .refine(
    (settings) =>
      new Set(settings.commitments.map((item) => item.id)).size === settings.commitments.length,
    {
      message: "Commitment IDs must be unique.",
    },
  );

export type LocalSettings = z.infer<typeof localSettingsSchema>;

export function effectiveLocalSettings(input: {
  budgetCents: number;
  savingsTargetCents: number;
  commitments: Commitment[];
}): LocalSettings {
  return {
    budgetCents: input.budgetCents,
    savingsTargetCents: input.savingsTargetCents,
    commitments: input.commitments.map((commitment) => ({ ...commitment })),
  };
}

export function parseLocalSettings(value: unknown): LocalSettings {
  const parsed = localSettingsSchema.safeParse(value);
  if (!parsed.success) throw parsed.error;
  return parsed.data;
}

export function serialiseLocalSettings(settings: LocalSettings): string {
  return JSON.stringify(localSettingsSchema.parse(settings));
}

export function deserialiseLocalSettings(value: string): LocalSettings {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("Stored settings are not valid JSON.");
  }
  return parseLocalSettings(parsed);
}
