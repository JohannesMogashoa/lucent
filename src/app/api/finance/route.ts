import "server-only";

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { FinanceProvider } from "../../../server/infrastructure/financeProvider";
import { FinanceProviderError } from "../../../server/infrastructure/investec/errors";
import { createInvestecProvider } from "../../../server/infrastructure/investec/createInvestecProvider";
import { readInvestecConfig } from "../../../server/infrastructure/investec/config";
import { fetchToken, TokenStore } from "../../../server/infrastructure/investec/auth";
import { parseFinanceSnapshot } from "../../../lib/financeSnapshot";
import { effectiveLocalSettings, type LocalSettings } from "../../../server/domain/settings";
import { auditEvent, type AuditOutcome } from "../../../server/lib/audit";
import { resolveLiveSession } from "../../../server/lib/liveSession";
import { getSettings, SettingsStorageError } from "../../../server/lib/settingsStore";
import { localCommitments } from "../../../server/infrastructure/investec/commitments";

const tokenStore = new TokenStore(() => fetchToken(readInvestecConfig()));

let inFlight: Promise<Response> | null = null;
let inFlightAuthenticated = false;

function unauthorizedResponse(): Response {
  return NextResponse.json(
    { error: { code: "unauthorized", message: "Authentication required." } },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}

function notConfiguredResponse(): Response {
  return NextResponse.json(
    { error: { code: "not_configured", message: "Live data is not configured." } },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

function settingsUnavailableResponse(): Response {
  return NextResponse.json(
    {
      error: {
        code: "settings_unavailable",
        message: "Live settings are temporarily unavailable.",
      },
    },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

function outcomeFor(status: number): AuditOutcome {
  if (status >= 200 && status < 300) return "success";
  if (status === 429) return "rate_limited";
  if (status === 503) return "not_configured";
  return "failure";
}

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

export async function GET(request: Request): Promise<Response> {
  const access = resolveLiveSession(request);

  if (access.status === "not_configured") {
    auditEvent("finance_access", { outcome: "not_configured", status: 503 });
    return notConfiguredResponse();
  }

  if (access.status === "unauthorized") {
    auditEvent("finance_access", { outcome: "unauthorized", status: 401 });
    return unauthorizedResponse();
  }

  // Single-flight is scoped to authenticated callers so an anonymous request
  // can never attach to an in-flight authenticated response.
  if (inFlight && inFlightAuthenticated) return inFlight;

  inFlightAuthenticated = true;
  const started = Date.now();

  const request$ = (async () => {
    try {
      const config = readInvestecConfig();
      const fallback: LocalSettings = effectiveLocalSettings({
        budgetCents: config.monthlyBudgetCents,
        savingsTargetCents: config.savingsGoalTargetCents,
        commitments: localCommitments(new Date()),
      });
      const resolved = getSettings(access.principal.operatorId, fallback);
      return await buildResponse(
        createInvestecProvider(config, tokenStore, resolved.settings),
      );
    } catch (error) {
      if (error instanceof SettingsStorageError) {
        auditEvent("finance_access", { outcome: "failure", status: 503 });
        return settingsUnavailableResponse();
      }
      return errorResponse(
        error instanceof FinanceProviderError
          ? error
          : new FinanceProviderError("not_configured", "Investec integration is not configured."),
      );
    } finally {
      inFlight = null;
      inFlightAuthenticated = false;
    }
  })();

  const tracked = request$.then(
    (response) => {
      auditEvent("finance_access", {
        outcome: outcomeFor(response.status),
        status: response.status,
        durationMs: Date.now() - started,
      });
      return response;
    },
    (error) => {
      auditEvent("finance_access", {
        outcome: "failure",
        status: 500,
        durationMs: Date.now() - started,
      });
      throw error;
    },
  );

  inFlight = tracked;
  return tracked;
}

/** Exported for tests so the response mapping can be exercised without the factory. */
export async function financeRoute(provider: FinanceProvider): Promise<Response> {
  return buildResponse(provider);
}
