import "server-only";

import { mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  operator_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER
);

CREATE TABLE IF NOT EXISTS acknowledgements (
  operator_id TEXT NOT NULL,
  notification_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (operator_id, notification_id)
);

CREATE TABLE IF NOT EXISTS settings (
  operator_id TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TEXT NOT NULL,
  event TEXT NOT NULL,
  outcome TEXT NOT NULL,
  status INTEGER NOT NULL,
  duration_ms INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS audit_created_at ON audit_events(created_at);
`;

let database: DatabaseSync | null = null;

function databasePath(): string {
  return process.env.LUCENT_DB_PATH ?? "data/lucent.sqlite";
}

export function getDb(): DatabaseSync {
  if (database) return database;

  const path = databasePath();
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });

  database = new DatabaseSync(path);
  database.exec("PRAGMA foreign_keys = ON;");
  database.exec("PRAGMA journal_mode = WAL;");
  database.exec(SCHEMA);
  return database;
}

export function createSession(input: {
  id: string;
  operatorId: string;
  expiresAt: number;
  now: number;
}): void {
  getDb()
    .prepare(
      "INSERT INTO sessions (id, operator_id, created_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, NULL)",
    )
    .run(input.id, input.operatorId, input.now, input.expiresAt);
}

export function getActiveSession(
  sessionId: string,
  now: number,
): { id: string; operatorId: string } | null {
  const row = getDb()
    .prepare(
      "SELECT id, operator_id FROM sessions WHERE id = ? AND revoked_at IS NULL AND expires_at > ?",
    )
    .get(sessionId, now) as { id: string; operator_id: string } | undefined;

  return row ? { id: row.id, operatorId: row.operator_id } : null;
}

export function revokeSession(sessionId: string, now: number): boolean {
  const result = getDb()
    .prepare("UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL")
    .run(now, sessionId);
  return Number(result.changes) > 0;
}

export function pruneSessions(now: number): void {
  getDb().prepare("DELETE FROM sessions WHERE expires_at <= ? OR revoked_at IS NOT NULL").run(now);
}

export function getSettingsJson(operatorId: string): string | null {
  const row = getDb()
    .prepare("SELECT value_json FROM settings WHERE operator_id = ?")
    .get(operatorId) as { value_json: string } | undefined;
  return row?.value_json ?? null;
}

export function saveSettingsJson(operatorId: string, valueJson: string, now: number): void {
  getDb()
    .prepare(
      `INSERT INTO settings (operator_id, value_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(operator_id) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    )
    .run(operatorId, valueJson, now);
}

export function addAcknowledgement(operatorId: string, notificationId: string, now: number): void {
  getDb()
    .prepare(
      `INSERT INTO acknowledgements (operator_id, notification_id, created_at) VALUES (?, ?, ?)
       ON CONFLICT(operator_id, notification_id) DO UPDATE SET created_at = excluded.created_at`,
    )
    .run(operatorId, notificationId, now);
}

export function listAcknowledged(operatorId: string): string[] {
  const rows = getDb()
    .prepare("SELECT notification_id FROM acknowledgements WHERE operator_id = ? ORDER BY notification_id")
    .all(operatorId) as { notification_id: string }[];
  return rows.map((row) => row.notification_id);
}

export function recordAuditEvent(input: {
  timestamp: string;
  event: string;
  outcome: string;
  status: number;
  durationMs: number | null;
  now: number;
}): void {
  getDb()
    .prepare(
      `INSERT INTO audit_events (timestamp, event, outcome, status, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.timestamp,
      input.event,
      input.outcome,
      input.status,
      input.durationMs,
      input.now,
    );
}

export function pruneAuditEvents(retentionDays: number, now: number): void {
  const cutoff = now - retentionDays * 24 * 60 * 60 * 1000;
  getDb().prepare("DELETE FROM audit_events WHERE created_at < ?").run(cutoff);
}

/** Closes the singleton and removes a file-backed database for isolated tests. */
export function __resetDatabaseForTests(): void {
  database?.close();
  database = null;

  const path = databasePath();
  if (path !== ":memory:") {
    rmSync(path, { force: true });
    rmSync(`${path}-wal`, { force: true });
    rmSync(`${path}-shm`, { force: true });
  }

  getDb();
}
