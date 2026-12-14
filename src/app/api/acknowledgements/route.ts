import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";

import { addAcknowledgement, listAcknowledged } from "../../../server/lib/db";
import { auditEvent } from "../../../server/lib/audit";
import { resolveLiveSession } from "../../../server/lib/liveSession";

const bodySchema = z
  .object({
    notificationIds: z.array(z.string().min(1).max(120)).max(50),
  })
  .strict();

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
    { error: { code: "not_configured", message: "Live acknowledgements are not configured." } },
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

async function operator(
  request: Request,
): Promise<{ operatorId: string } | { response: Response }> {
  const access = resolveLiveSession(request);
  if (access.status === "unauthorized") return { response: unauthorized() };
  if (access.status === "not_configured") return { response: notConfigured() };
  return { operatorId: access.principal.operatorId };
}

export async function GET(request: Request): Promise<Response> {
  const auth = await operator(request);
  if ("response" in auth) return auth.response;

  return json({ notificationIds: listAcknowledged(auth.operatorId) }, 200);
}

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) {
    auditEvent("acknowledgement", { outcome: "failure", status: 403 });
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
    auditEvent("acknowledgement", { outcome: "failure", status: 400 });
    return json({ error: { code: "invalid_body", message: "Invalid request body." } }, 400);
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    auditEvent("acknowledgement", { outcome: "failure", status: 400 });
    return json({ error: { code: "invalid_body", message: "Invalid request body." } }, 400);
  }

  const now = Date.now();
  try {
    for (const notificationId of parsed.data.notificationIds) {
      addAcknowledgement(auth.operatorId, notificationId, now);
    }
    auditEvent("acknowledgement", { outcome: "success", status: 200 });
    return json({ notificationIds: listAcknowledged(auth.operatorId) }, 200);
  } catch {
    auditEvent("acknowledgement", { outcome: "failure", status: 503 });
    return json(
      {
        error: {
          code: "acknowledgements_unavailable",
          message: "Acknowledgements are temporarily unavailable.",
        },
      },
      503,
    );
  }
}
