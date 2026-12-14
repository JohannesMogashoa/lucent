import "server-only";

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { FinanceProvider } from "../../../server/infrastructure/financeProvider";
import { FinanceProviderError } from "../../../server/infrastructure/investec/errors";
import { createInvestecProvider } from "../../../server/infrastructure/investec/createInvestecProvider";
import { readInvestecConfig } from "../../../server/infrastructure/investec/config";
import { fetchToken, TokenStore } from "../../../server/infrastructure/investec/auth";
import { parseFinanceSnapshot } from "../../../lib/financeSnapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const tokenStore = new TokenStore(() => fetchToken(readInvestecConfig()));

let inFlight: Promise<Response> | null = null;

function errorResponse(error: FinanceProviderError): Response {
  const status =
    error.code === "authentication_failed"
      ? 502
      : error.code === "rate_limited"
        ? 429
        : error.code === "invalid_response"
          ? 502
          : 503;

  return NextResponse.json(
    {
      error: {
        code: error.code,
        message:
          error.code === "not_configured"
            ? "Live data is not configured."
            : "Live data is temporarily unavailable.",
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(error.retryAfterMs
          ? { "Retry-After": String(Math.max(1, Math.ceil(error.retryAfterMs / 1000))) }
          : {}),
      },
    },
  );
}

async function buildResponse(provider: FinanceProvider): Promise<Response> {
  try {
    const snapshot = await provider.getSnapshot(new Date());
    return NextResponse.json(parseFinanceSnapshot(snapshot), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof FinanceProviderError) return errorResponse(error);
    if (error instanceof ZodError) {
      return errorResponse(
        new FinanceProviderError("invalid_response", "Live data could not be processed."),
      );
    }
    return errorResponse(
      new FinanceProviderError("unavailable", "Live data is temporarily unavailable."),
    );
  }
}

export async function GET(): Promise<Response> {
  inFlight ??= (async () => {
    try {
      return await buildResponse(createInvestecProvider(readInvestecConfig(), tokenStore));
    } catch (error) {
      return errorResponse(
        error instanceof FinanceProviderError
          ? error
          : new FinanceProviderError("not_configured", "Investec integration is not configured."),
      );
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

/** Exported for tests so the response mapping can be exercised without the factory. */
export async function financeRoute(provider: FinanceProvider): Promise<Response> {
  return buildResponse(provider);
}