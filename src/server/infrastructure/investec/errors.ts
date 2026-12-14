import "server-only";

export type FinanceProviderErrorCode =
  | "not_configured"
  | "authentication_failed"
  | "rate_limited"
  | "unavailable"
  | "invalid_response";

/**
 * Typed failure for every Investec provider call. Messages are deliberately
 * generic: they never contain credentials, tokens, account numbers or upstream
 * response bodies.
 */
export class FinanceProviderError extends Error {
  readonly code: FinanceProviderErrorCode;
  readonly retryAfterMs?: number;

  constructor(code: FinanceProviderErrorCode, message: string, retryAfterMs?: number) {
    super(message);
    this.name = "FinanceProviderError";
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}