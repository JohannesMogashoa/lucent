import { describe, expect, it } from "vitest";
import { readInvestecConfig } from "./config";
import { FinanceProviderError } from "./errors";

const SENTINEL_SECRET = "do-not-leak-123";

function validEnv(overrides: Record<string, string> = {}): Record<string, string | undefined> {
  return {
    INVESTEC_CLIENT_ID: "client-id",
    INVESTEC_CLIENT_SECRET: SENTINEL_SECRET,
    INVESTEC_API_KEY: "api-key",
    INVESTEC_ENVIRONMENT: "sandbox",
    ...overrides,
  };
}

describe("readInvestecConfig", () => {
  it("throws not_configured when any required variable is missing", () => {
    expect(() => readInvestecConfig(validEnv({ INVESTEC_CLIENT_SECRET: "" }))).toThrow(
      FinanceProviderError,
    );
    expect(() => readInvestecConfig(validEnv({ INVESTEC_ENVIRONMENT: "" }))).toThrow(
      FinanceProviderError,
    );
  });

  it("maps the sandbox environment to the sandbox base and accounts URL", () => {
    const config = readInvestecConfig(validEnv());

    expect(config.environment).toBe("sandbox");
    expect(config.baseUrl).toBe("https://openapisandbox.investec.com");
    expect(config.tokenUrl).toBe("https://openapisandbox.investec.com/identity/v2/oauth2/token");
    expect(config.accountsUrl).toBe("https://openapisandbox.investec.com/za/pb/v1/accounts");
    expect(config.apiKey).toBe("api-key");
  });

  it("maps the production environment to the production base and accounts URL", () => {
    const config = readInvestecConfig(validEnv({ INVESTEC_ENVIRONMENT: "production" }));

    expect(config.baseUrl).toBe("https://openapi.investec.com");
    expect(config.accountsUrl).toBe("https://openapi.investec.com/za/pb/v1/accounts");
  });

  it("rejects an unknown environment instead of defaulting to production", () => {
    expect(() => readInvestecConfig(validEnv({ INVESTEC_ENVIRONMENT: "staging" }))).toThrow(
      FinanceProviderError,
    );
  });

  it("applies safe defaults for timeout and budget", () => {
    const config = readInvestecConfig(validEnv());

    expect(config.timeoutMs).toBe(10_000);
    expect(config.monthlyBudgetCents).toBe(1_000_000);
    expect(config.savingsGoalTargetCents).toBe(15_000_000);
  });

  it("parses custom timeout and budget values", () => {
    const config = readInvestecConfig(
      validEnv({
        INVESTEC_TIMEOUT_MS: "2500",
        INVESTEC_MONTHLY_BUDGET_CENTS: "250000",
        INVESTEC_SAVINGS_GOAL_TARGET_CENTS: "3000000",
      }),
    );

    expect(config.timeoutMs).toBe(2500);
    expect(config.monthlyBudgetCents).toBe(250_000);
    expect(config.savingsGoalTargetCents).toBe(3_000_000);
  });

  it("ignores unrelated environment variables", () => {
    const config = readInvestecConfig({ ...validEnv(), PATH: "/usr/bin", NEXT_PUBLIC_X: "1" });

    expect(config.clientId).toBe("client-id");
  });

  it("never includes a secret in the error message", () => {
    try {
      readInvestecConfig(validEnv({ INVESTEC_CLIENT_SECRET: "" }));
      throw new Error("expected readInvestecConfig to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(FinanceProviderError);
      expect((error as FinanceProviderError).message).not.toContain(SENTINEL_SECRET);
      expect((error as FinanceProviderError).message).toContain("not configured");
    }
  });
});
