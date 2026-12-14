import "server-only";

import { NextResponse } from "next/server";

import { auditEvent } from "../../../../server/lib/audit";
import { resolveLiveSession } from "../../../../server/lib/liveSession";

export async function GET(request: Request): Promise<Response> {
  const access = resolveLiveSession(request);
  const authenticated = access.status === "authenticated";

  auditEvent("live_session", {
    outcome: authenticated
      ? "success"
      : access.status === "not_configured"
        ? "not_configured"
        : "unauthorized",
    status: authenticated ? 200 : access.status === "not_configured" ? 503 : 401,
  });

  if (access.status === "not_configured") {
    return NextResponse.json(
      { error: { code: "not_configured", message: "Live access is not configured." } },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { authenticated },
    { status: authenticated ? 200 : 401, headers: { "Cache-Control": "no-store" } },
  );
}
