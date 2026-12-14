import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetDatabaseForTests,
  addAcknowledgement,
  createSession,
  getActiveSession,
  getDb,
  getSettingsJson,
  listAcknowledged,
  pruneAuditEvents,
  pruneSessions,
  recordAuditEvent,
  revokeSession,
  saveSettingsJson,
} from "./db";

const NOW = 1_700_000_000_000;

beforeEach(() => {
  vi.stubEnv("LUCENT_DB_PATH", ":memory:");
  __resetDatabaseForTests();
});

describe("server-side sessions", () => {
  it("creates and resolves an active session", () => {
    createSession({ id: "session-1", operatorId: "default", expiresAt: NOW + 1000, now: NOW });

    expect(getActiveSession("session-1", NOW + 500)).toEqual({
      id: "session-1",
      operatorId: "default",
    });
  });

  it("rejects an expired session", () => {
    createSession({ id: "session-1", operatorId: "default", expiresAt: NOW - 1, now: NOW });

    expect(getActiveSession("session-1", NOW)).toBeNull();
  });

  it("rejects a revoked session and records the revocation", () => {
    createSession({ id: "session-1", operatorId: "default", expiresAt: NOW + 1000, now: NOW });

    expect(revokeSession("session-1", NOW)).toBe(true);
    expect(getActiveSession("session-1", NOW + 1)).toBeNull();
  });

  it("prunes expired and revoked sessions", () => {
    createSession({ id: "expired", operatorId: "default", expiresAt: NOW - 1, now: NOW });
    createSession({ id: "revoked", operatorId: "default", expiresAt: NOW + 1000, now: NOW });
    revokeSession("revoked", NOW);

    pruneSessions(NOW);

    expect(getActiveSession("expired", NOW)).toBeNull();
    expect(getActiveSession("revoked", NOW)).toBeNull();
  });
});

describe("server-side settings", () => {
  it("stores and overwrites operator settings", () => {
    expect(getSettingsJson("default")).toBeNull();

    saveSettingsJson("default", '{"budgetCents":1000}', NOW);
    saveSettingsJson("default", '{"budgetCents":2000}', NOW + 1);

    expect(getSettingsJson("default")).toBe('{"budgetCents":2000}');
  });

  it("keeps settings isolated per operator", () => {
    saveSettingsJson("operator-a", '{"budgetCents":1000}', NOW);
    saveSettingsJson("operator-b", '{"budgetCents":2000}', NOW);

    expect(getSettingsJson("operator-a")).toBe('{"budgetCents":1000}');
    expect(getSettingsJson("operator-b")).toBe('{"budgetCents":2000}');
  });
});

describe("server-side acknowledgements", () => {
  it("records unique acknowledgements per operator", () => {
    addAcknowledgement("operator-a", "low-balance", NOW);
    addAcknowledgement("operator-a", "low-balance", NOW + 1);
    addAcknowledgement("operator-b", "low-balance", NOW + 2);

    expect(listAcknowledged("operator-a")).toEqual(["low-balance"]);
    expect(listAcknowledged("operator-b")).toEqual(["low-balance"]);
  });
});

describe("server-side audit events", () => {
  it("records an event and prunes beyond the retention window", () => {
    recordAuditEvent({
      timestamp: new Date(NOW).toISOString(),
      event: "finance_access",
      outcome: "success",
      status: 200,
      durationMs: 12,
      now: NOW,
    });
    recordAuditEvent({
      timestamp: new Date(NOW - 40 * 24 * 60 * 60 * 1000).toISOString(),
      event: "finance_access",
      outcome: "success",
      status: 200,
      durationMs: 8,
      now: NOW - 40 * 24 * 60 * 60 * 1000,
    });

    pruneAuditEvents(30, NOW);

    const row = getDb().prepare("SELECT COUNT(*) AS count FROM audit_events").get() as {
      count: number;
    };
    expect(row.count).toBe(1);
  });
});
