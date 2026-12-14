import "server-only";

import { FinanceProviderError } from "./errors";

export interface RequestOptions {
  headers?: Record<string, string>;
  method?: string;
  body?: string;
}

const RETRYABLE_STATUSES = new Set([408, 500, 502, 503, 504]);
const RETRY_DELAY_MS = 300;
const MAX_RETRY_AFTER_SECONDS = 60;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  return Math.min(seconds, MAX_RETRY_AFTER_SECONDS) * 1000;
}

function unavailable(): FinanceProviderError {
  return new FinanceProviderError("unavailable", "Investec is temporarily unavailable.");
}

/**
 * One JSON request with a timeout and at most one retry for transient failures
 * (network errors, 408 and 5xx). Retry-After is honoured on 429. Error messages
 * are generic and never include the URL, headers or upstream bodies, so query
 * parameters and tokens cannot leak through logs or responses.
 */
export async function requestJson<T>(
  url: string,
  options: RequestOptions,
  timeoutMs: number,
): Promise<T> {
  let lastError: FinanceProviderError = unavailable();

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) await sleep(RETRY_DELAY_MS);

    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      // AbortSignal.timeout rejects with a TimeoutError; that is not retried,
      // because retrying would only double the latency for a dead dependency.
      // Other failures (connection resets, DNS) are retried once.
      if (error instanceof DOMException && error.name === "TimeoutError") throw unavailable();
      lastError = unavailable();
      if (attempt === 0) continue;
      throw lastError;
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new FinanceProviderError(
          "authentication_failed",
          "Investec rejected the credentials.",
        );
      }
      if (response.status === 429) {
        throw new FinanceProviderError(
          "rate_limited",
          "Investec rate limited the request.",
          parseRetryAfterMs(response.headers.get("retry-after")),
        );
      }
      if (RETRYABLE_STATUSES.has(response.status)) {
        lastError = unavailable();
        if (attempt === 0) continue;
        throw lastError;
      }
      throw new FinanceProviderError(
        "invalid_response",
        "Investec returned an unexpected response.",
      );
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new FinanceProviderError(
        "invalid_response",
        "Investec returned a response that could not be read.",
      );
    }
  }

  throw lastError;
}
