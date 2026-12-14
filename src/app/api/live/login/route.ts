import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { createSession, pruneSessions } from "../../../../server/lib/db";
import { auditEvent } from "../../../../server/lib/audit";
import {
  LOGIN_WINDOW_MS,
  assertLoginAllowed,
  recordLoginFailure,
  recordLoginSuccess,
} from "../../../../server/lib/loginLimiter";
import { readLiveAccessConfig } from "../../../../server/lib/liveAccessConfig";
import { readOperatorId } from "../../../../server/lib/liveSession";
import {
  LIVE_SESSION_TTL_MS,
  buildSessionCookie,
  createSessionCookieValue,
} from "../../../../server/lib/session";

const bodySchema = z.object({ accessCode: z.string().min(1).max(256) });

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

function timingSafeEqualText(left: string, right: string): boolean {
  const leftDigest = createHash("sha256").update(left).digest();
  const rightDigest = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

function json(body: unknown, status: number, headers: Record<string, string> = {}): Response {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

export async function POST(request: Request): Promise<Response> {
  const started = Date.now();

  if (!sameOrigin(request)) {
    auditEvent("live_login", { outcome: "failure", status: 403 });
    return json({ error: { code: "invalid_origin", message: "Invalid request origin." } }, 403);
  }

  const key = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

  try {
    assertLoginAllowed(key);
  } catch {
    auditEvent("live_login", { outcome: "rate_limited", status: 429 });
    return json(
      { error: { code: "rate_limited", message: "Too many attempts. Try again later." } },
      429,
      { "Retry-After": String(Math.ceil(LOGIN_WINDOW_MS / 1000)) },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: { code: "invalid_body", message: "Invalid request body." } }, 400);
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return json({ error: { code: "invalid_body", message: "Invalid request body." } }, 400);
  }

  let config;
  try {
    config = readLiveAccessConfig();
  } catch {
    auditEvent("live_login", { outcome: "not_configured", status: 503 });
    return json(
      { error: { code: "not_configured", message: "Live access is not configured." } },
      503,
    );
  }

  if (!timingSafeEqualText(parsed.data.accessCode, config.accessToken)) {
    recordLoginFailure(key);
    auditEvent("live_login", { outcome: "failure", status: 401 });
    return json({ error: { code: "invalid_access", message: "Invalid live access code." } }, 401);
  }

  recordLoginSuccess(key);

  const now = Date.now();
  const sid = randomBytes(32).toString("base64url");

  try {
    createSession({
      id: sid,
      operatorId: readOperatorId(),
      expiresAt: now + LIVE_SESSION_TTL_MS,
      now,
    });
    try {
      pruneSessions(now);
    } catch {
      // Housekeeping must not fail an otherwise valid sign-in.
    }
  } catch {
    auditEvent("live_login", { outcome: "not_configured", status: 503 });
    return json(
      {
        error: {
          code: "unavailable",
          message: "Live sign-in is temporarily unavailable.",
        },
      },
      503,
    );
  }

  const cookie = buildSessionCookie(
    createSessionCookieValue(config.sessionSecret, sid, now),
    {
      secure: process.env.NODE_ENV === "production",
      maxAgeSec: LIVE_SESSION_TTL_MS / 1000,
    },
  );

  const response = json({ authenticated: true }, 200);
  response.headers.append("Set-Cookie", cookie);
  auditEvent("live_login", {
    outcome: "success",
    status: 200,
    durationMs: Date.now() - started,
  });
  return response;
}
