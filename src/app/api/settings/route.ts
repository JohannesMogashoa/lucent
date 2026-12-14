import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";

import { effectiveLocalSettings, localSettingsSchema, type LocalSettings } from "../../../server/domain/settings";
import { auditEvent } from "../../../server/lib/audit";
import { resolveLiveSession } from "../../../server/lib/liveSession";
import { getSettings, saveSettings, SettingsStorageError } from "../../../server/lib/settingsStore";
import { localCommitments } from "../../../server/infrastructure/investec/commitments";
import { readInvestecConfig } from "../../../server/infrastructure/investec/config";

const bodySchema = z.object({ settings: localSettingsSchema }).strict();

function json(body: unknown, status: number): Response {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function unauthorized(): Response {
  return json({ error: { code: "unauthorized", message: "Authentication required." } }, 401);
}

function notConfigured(): Response {
  return json(
    { error: { code: "not_configured", message: "Live settings are not configured." } },
    503,
  );
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function defaultSettings(now: Date): LocalSettings {
  const config = readInvestecConfig();
  return effectiveLocalSettings({
    budgetCents: config.monthlyBudgetCents,
    savingsTargetCents: config.savingsGoalTargetCents,
    commitments: localCommitments(now),
  });
}

async function operator(request: Request):
  Promise<
    | { operatorId: string }
    | { response: Response }
  > {
  const access = resolveLiveSession(request);
  if (access.status === "unauthorized") return { response: unauthorized() };
  if (access.status === "not_configured") return { response: notConfigured() };
  return { operatorId: access.principal.operatorId };
}

export async function GET(request: Request): Promise<Response> {
  const auth = await operator(request);
  if ("response" in auth) return auth.response;

  let fallback: LocalSettings;
  try {
    fallback = defaultSettings(new Date());
  } catch {
    auditEvent("settings_update", { outcome: "not_configured", status: 503 });
    return notConfigured();
  }

  try {
    const resolved = getSettings(auth.operatorId, fallback);
    return json({ settings: resolved.settings, isDefault: resolved.isDefault }, 200);
  } catch (error) {
    if (error instanceof SettingsStorageError) {
      auditEvent("settings_update", { outcome: "failure", status: 503 });
      return json(
        {
          error: {
            code: "settings_unavailable",
            message: "Live settings are temporarily unavailable.",
          },
        },
        503,
      );
    }
    throw error;
  }
}

export async function PUT(request: Request): Promise<Response> {
  if (!sameOrigin(request)) {
    auditEvent("settings_update", { outcome: "failure", status: 403 });
    return json({ error: { code: "invalid_origin", message: "Invalid request origin." } }, 403);
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return json({ error: { code: "invalid_content_type", message: "Expected JSON." } }, 415);
  }

  const auth = await operator(request);
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    auditEvent("settings_update", { outcome: "failure", status: 400 });
    return json({ error: { code: "invalid_body", message: "Invalid request body." } }, 400);
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    auditEvent("settings_update", { outcome: "failure", status: 400 });
    return json(
      { error: { code: "invalid_settings", message: "The settings are invalid." } },
      400,
    );
  }

  try {
    const saved = saveSettings(auth.operatorId, parsed.data.settings, Date.now());
    auditEvent("settings_update", { outcome: "success", status: 200 });
    return json({ settings: saved }, 200);
  } catch (error) {
    if (error instanceof SettingsStorageError) {
      auditEvent("settings_update", { outcome: "failure", status: 503 });
      return json(
        {
          error: {
            code: "settings_unavailable",
            message: "Live settings are temporarily unavailable.",
          },
        },
        503,
      );
    }
    throw error;
  }
}