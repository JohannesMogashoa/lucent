import "server-only";

import { z } from "zod";
import type { InvestecConfig } from "./config";
import { FinanceProviderError } from "./errors";
import { requestJson } from "./http";

const tokenResponseSchema = z.strictObject({
  access_token: z.string().min(1),
  token_type: z.literal("Bearer"),
  expires_in: z.number().int().positive(),
  // The live token response also returns the granted scopes; it is validated
  // but not required so a future scope-free token still works.
  scope: z.string().optional(),
});

export interface TokenResponse {
  accessToken: string;
  expiresInSec: number;
}

/**
 * Requests an access token with the 2-legged client-credentials grant.
 *
 * The token is returned to the caller only; it is never logged, and errors are
 * mapped to the shared provider codes (401/403 -> authentication_failed).
 */
export async function fetchToken(config: InvestecConfig): Promise<TokenResponse> {
  const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");

  const response = await requestJson<unknown>(
    config.tokenUrl,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "x-api-key": config.apiKey,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: "grant_type=client_credentials",
    },
    config.timeoutMs,
  );

  const parsed = tokenResponseSchema.safeParse(response);
  if (!parsed.success) {
    throw new FinanceProviderError(
      "invalid_response",
      "Investec returned an unexpected token response.",
    );
  }

  return {
    accessToken: parsed.data.access_token,
    expiresInSec: parsed.data.expires_in,
  };
}

/**
 * Per-process token cache. Tokens are never persisted: each server instance holds
 * one in memory and refreshes when less than `refreshSkewMs` remains.
 *
 * Concurrent callers share a single in-flight request, so a burst of refreshes
 * cannot produce duplicate token requests.
 */
export class TokenStore {
  private token: string | null = null;
  private expiresAt = 0;
  private inFlight: Promise<string> | null = null;

  constructor(
    private readonly obtain: () => Promise<TokenResponse>,
    private readonly refreshSkewMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  async get(): Promise<string> {
    if (this.token !== null && this.now() < this.expiresAt - this.refreshSkewMs) {
      return this.token;
    }
    if (this.inFlight !== null) return this.inFlight;

    this.inFlight = this.obtain()
      .then((response) => {
        this.token = response.accessToken;
        this.expiresAt = this.now() + response.expiresInSec * 1000;
        return response.accessToken;
      })
      .finally(() => {
        this.inFlight = null;
      });

    return this.inFlight;
  }
}

export function createTokenStore(config: InvestecConfig): TokenStore {
  return new TokenStore(() => fetchToken(config));
}
