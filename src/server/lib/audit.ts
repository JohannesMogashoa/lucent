import "server-only";

import { pruneAuditEvents, recordAuditEvent } from "./db";

export type AuditOutcome =
  | "success"
  | "failure"
  | "rate_limited"
  | "unauthorized"
  | "not_configured"
  | "unavailable";

const DEFAULT_AUDIT_RETENTION_DAYS = 30;

function readAuditRetentionDays(): number {
  const raw = Number(process.env.LUCENT_AUDIT_RETENTION_DAYS);
  if (!Number.isFinite(raw) || raw < 1 || raw > 3650) return DEFAULT_AUDIT_RETENTION_DAYS;
  return Math.floor(raw);
}

/**
 * Emits one structured line per security-relevant event and appends it to the
 * durable audit table. Details are deliberately limited to the event, outcome
 * and HTTP status: no access codes, cookies, tokens, account numbers, balances
 * or personal data. If persistence fails, the event remains in the host log
 * rather than failing the user-facing request.
 */
export function auditEvent(
  event:
    | "live_login"
    | "live_logout"
    | "live_session"
    | "finance_access"
    | "settings_update"
    | "acknowledgement",
  details: { outcome: AuditOutcome; status: number; durationMs?: number },
): void {
  const now = Date.now();

  console.info(
    JSON.stringify({
      timestamp: new Date(now).toISOString(),
      event,
      outcome: details.outcome,
      status: details.status,
      ...(details.durationMs === undefined ? {} : { durationMs: details.durationMs }),
    }),
  );

  if (process.env.NEXT_PHASE === "phase-production-build") return;

  try {
    recordAuditEvent({
      timestamp: new Date(now).toISOString(),
      event,
      outcome: details.outcome,
      status: details.status,
      durationMs: details.durationMs ?? null,
      now,
    });
    pruneAuditEvents(readAuditRetentionDays(), now);
  } catch {
    console.error(
      JSON.stringify({
        timestamp: new Date(now).toISOString(),
        event,
        outcome: details.outcome,
        status: details.status,
        error: "audit_persist_failed",
      }),
    );
  }
}
