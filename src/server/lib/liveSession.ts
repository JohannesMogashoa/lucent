import "server-only";

import { getActiveSession } from "./db";
import { readLiveAccessConfig } from "./liveAccessConfig";
import { LIVE_SESSION_COOKIE, readCookie, verifySessionCookieValue } from "./session";

export type LiveSessionAccess =
  | { status: "authenticated"; principal: { sessionId: string; operatorId: string } }
  | { status: "unauthorized" }
  | { status: "not_configured" };

/** Reads the single operator account id from configuration. */
export function readOperatorId(): string {
  return process.env.LUCENT_OPERATOR_ID?.trim() || "default";
}

/**
 * Resolves the caller's live session against the server-side session store.
 * Expired, revoked, unknown and malformed cookies are unauthenticated;
 * configuration or storage failures fail closed as not-configured so callers
 * can return 503 instead of pretending authentication succeeded.
 */
export function resolveLiveSession(request: Request): LiveSessionAccess {
  try {
    const config = readLiveAccessConfig();
    const token = readCookie(request.headers.get("cookie"), LIVE_SESSION_COOKIE);
    if (!token) return { status: "unauthorized" };

    const payload = verifySessionCookieValue(token, config.sessionSecret);
    if (!payload) return { status: "unauthorized" };

    const session = getActiveSession(payload.sid, Date.now());
    if (!session) return { status: "unauthorized" };

    return {
      status: "authenticated",
      principal: { sessionId: session.id, operatorId: session.operatorId },
    };
  } catch {
    return { status: "not_configured" };
  }
}
