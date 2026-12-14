import "server-only";

import { z } from "zod";
import { FinanceProviderError } from "../infrastructure/investec/errors";

// process.env carries unrelated variables, so the schema is intentionally
// non-strict: unknown keys must not make live access look unconfigured.
const envSchema = z.object({
  INVESTEC_ACCESS_TOKEN: z.string().min(32),
  INVESTEC_SESSION_SECRET: z.string().min(32),
});

export interface LiveAccessConfig {
  accessToken: string;
  sessionSecret: string;
}

/**
 * Reads the single-operator live access credentials. Throws `not_configured`
 * with a generic message when either value is missing or too short. The access
 * token is only used at login; the session secret only signs cookies.
 */
export function readLiveAccessConfig(
  env: Record<string, string | undefined> = process.env,
): LiveAccessConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new FinanceProviderError("not_configured", "Live access is not configured.");
  }

  return {
    accessToken: parsed.data.INVESTEC_ACCESS_TOKEN,
    sessionSecret: parsed.data.INVESTEC_SESSION_SECRET,
  };
}
