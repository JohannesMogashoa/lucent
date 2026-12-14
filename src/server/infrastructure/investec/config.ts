import "server-only";

import { z } from "zod";
import { FinanceProviderError } from "./errors";

// process.env carries unrelated variables, so the schema is intentionally
// non-strict: unknown keys must not make the integration look unconfigured.
const envSchema = z.object({
  INVESTEC_CLIENT_ID: z.string().min(1),
  INVESTEC_CLIENT_SECRET: z.string().min(1),
  INVESTEC_API_KEY: z.string().min(1),
  INVESTEC_ENVIRONMENT: z.enum(["sandbox", "production"]),
  INVESTEC_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  INVESTEC_MONTHLY_BUDGET_CENTS: z.coerce.number().int().positive().default(1_000_000),
  INVESTEC_SAVINGS_GOAL_TARGET_CENTS: z.coerce.number().int().positive().default(15_000_000),
});

const BASE_URLS = {
  sandbox: "https://openapisandbox.investec.com",
  production: "https://openapi.investec.com",
} as const;

export interface InvestecConfig {
  clientId: string;
  clientSecret: string;
  apiKey: string;
  environment: "sandbox" | "production";
  baseUrl: string;
  tokenUrl: string;
  accountsUrl: string;
  timeoutMs: number;
  monthlyBudgetCents: number;
  savingsGoalTargetCents: number;
}

/**
 * Reads and validates Investec configuration. Throws `not_configured` (never a
 * detailed message) when required values are missing or invalid, so a live
 * request can fail visibly instead of silently using demo data.
 */
export function readInvestecConfig(
  env: Record<string, string | undefined> = process.env,
): InvestecConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new FinanceProviderError(
      "not_configured",
      "Investec integration is not configured.",
    );
  }

  const environment = parsed.data.INVESTEC_ENVIRONMENT;
  const baseUrl = BASE_URLS[environment];

  return {
    clientId: parsed.data.INVESTEC_CLIENT_ID,
    clientSecret: parsed.data.INVESTEC_CLIENT_SECRET,
    apiKey: parsed.data.INVESTEC_API_KEY,
    environment: environment,
    baseUrl,
    tokenUrl: `${baseUrl}/identity/v2/oauth2/token`,
    accountsUrl: `${baseUrl}/za/pb/v1/accounts`,
    timeoutMs: parsed.data.INVESTEC_TIMEOUT_MS,
    monthlyBudgetCents: parsed.data.INVESTEC_MONTHLY_BUDGET_CENTS,
    savingsGoalTargetCents: parsed.data.INVESTEC_SAVINGS_GOAL_TARGET_CENTS,
  };
}