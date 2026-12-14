import "server-only";

import { NextResponse } from "next/server";

import { revokeSession } from "../../../../server/lib/db";
import { auditEvent } from "../../../../server/lib/audit";
import { readLiveAccessConfig } from "../../../../server/lib/liveAccessConfig";
import {
  LIVE_SESSION_COOKIE,
  clearSessionCookie,
  readCookie,
  verifySessionCookieValue,
} from "../../../../server/lib/session";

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

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) {
    auditEvent("live_logout", { outcome: "failure", status: 403 });
    return NextResponse.json(
      { error: { code: "invalid_origin", message: "Invalid request origin." } },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const config = readLiveAccessConfig();
    const token = readCookie(request.headers.get("cookie"), LIVE_SESSION_COOKIE);
    const payload = token ? verifySessionCookieValue(token, config.sessionSecret) : null;

    if (payload) {
      try {
        revokeSession(payload.sid, Date.now());
      } catch {
        auditEvent("live_logout", { outcome: "not_configured", status: 503 });
        return NextResponse.json(
          {
            error: {
              code: "unavailable",
              message: "Sign-out is temporarily unavailable. Please try again.",
            },
          },
          { status: 503, headers: { "Cache-Control": "no-store" } },
        );
      }
    }
  } catch {
    auditEvent("live_logout", { outcome: "not_configured", status: 503 });
    return NextResponse.json(
      {
        error: {
          code: "not_configured",
          message: "Live access is not configured.",
        },
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const response = NextResponse.json(
    { authenticated: false },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.headers.append("Set-Cookie", clearSessionCookie());
  auditEvent("live_logout", { outcome: "success", status: 200 });
  return response;
}
