import "server-only";

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 5 * 60 * 1000;

interface Entry {
  count: number;
  resetAt: number;
}

const entries = new Map<string, Entry>();

function prune(now: number): void {
  for (const [key, entry] of entries) {
    if (entry.resetAt <= now) entries.delete(key);
  }
}

/** Throws when the key has exhausted its login attempts for the window. */
export function assertLoginAllowed(key: string, now = Date.now()): void {
  prune(now);
  const entry = entries.get(key);
  if (entry && entry.resetAt > now && entry.count >= MAX_ATTEMPTS) {
    const error = new Error("Too many login attempts");
    error.name = "LoginRateLimited";
    throw error;
  }
}

export function recordLoginFailure(key: string, now = Date.now()): void {
  const entry = entries.get(key) ?? { count: 0, resetAt: now + WINDOW_MS };
  entry.count += 1;
  entry.resetAt = Math.max(entry.resetAt, now + WINDOW_MS);
  entries.set(key, entry);
}

export function recordLoginSuccess(key: string): void {
  entries.delete(key);
}

export function __resetLoginLimiterForTests(): void {
  entries.clear();
}

export const LOGIN_MAX_ATTEMPTS = MAX_ATTEMPTS;
export const LOGIN_WINDOW_MS = WINDOW_MS;
