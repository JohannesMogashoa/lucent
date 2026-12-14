import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

export const LIVE_SESSION_COOKIE = "lucent_live_session";
export const LIVE_SESSION_TTL_MS = 8 * 60 * 60 * 1000;

interface SessionPayload {
  sid: string;
  exp: number;
}

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

/** Creates an opaque, HMAC-signed session cookie value carrying a session id. */
export function createSessionCookieValue(
  secret: string,
  sid: string,
  now = Date.now(),
): string {
  const body = Buffer.from(
    JSON.stringify({ sid, exp: now + LIVE_SESSION_TTL_MS } satisfies SessionPayload),
  ).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

/** Verifies the signature and expiry without trusting the cookie contents. */
export function verifySessionCookieValue(
  value: string,
  secret: string,
  now = Date.now(),
): SessionPayload | null {
  const separator = value.indexOf(".");
  if (separator <= 0) return null;

  const body = value.slice(0, separator);
  const signature = value.slice(separator + 1);
  const expected = sign(body, secret);
  const actual = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (actual.length !== expectedBuffer.length || !timingSafeEqual(actual, expectedBuffer)) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as Partial<SessionPayload>;
    if (
      typeof payload.sid !== "string" ||
      payload.sid.length < 16 ||
      payload.sid.length > 200 ||
      typeof payload.exp !== "number" ||
      !Number.isFinite(payload.exp) ||
      payload.exp <= now
    ) {
      return null;
    }
    return { sid: payload.sid, exp: payload.exp };
  } catch {
    return null;
  }
}

export function buildSessionCookie(
  value: string,
  options: { secure?: boolean; maxAgeSec?: number } = {},
): string {
  const maxAge = Math.floor(options.maxAgeSec ?? LIVE_SESSION_TTL_MS / 1000);
  const secure = options.secure ?? process.env.NODE_ENV === "production";
  return `${LIVE_SESSION_COOKIE}=${value}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${maxAge}${
    secure ? "; Secure" : ""
  }`;
}

export function clearSessionCookie(options: { secure?: boolean } = {}): string {
  const secure = options.secure ?? process.env.NODE_ENV === "production";
  return `${LIVE_SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${
    secure ? "; Secure" : ""
  }`;
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;

  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;

    const raw = part.slice(index + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  return null;
}
