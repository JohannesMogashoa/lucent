import { describe, expect, it } from "vitest";
import {
  LIVE_SESSION_COOKIE,
  buildSessionCookie,
  clearSessionCookie,
  createSessionCookieValue,
  readCookie,
  verifySessionCookieValue,
} from "./session";

const SECRET = "session-secret-with-enough-entropy";

describe("live session cookies", () => {
  it("creates and verifies a signed session", () => {
    const sid = "1234567890abcdef1234567890abcdef";
    const value = createSessionCookieValue(SECRET, sid, 1_000);

    expect(verifySessionCookieValue(value, SECRET, 1_000)).toEqual({
      sid,
      exp: 1_000 + 8 * 60 * 60 * 1000,
    });
  });

  it("rejects an expired session", () => {
    const sid = "1234567890abcdef1234567890abcdef";
    const value = createSessionCookieValue(SECRET, sid, 1_000);

    expect(verifySessionCookieValue(value, SECRET, 1_000 + 8 * 60 * 60 * 1000 + 1)).toBeNull();
  });

  it("rejects a tampered signature", () => {
    const sid = "1234567890abcdef1234567890abcdef";
    const value = createSessionCookieValue(SECRET, sid, 1_000);
    const tampered = `${value.slice(0, -1)}${value.endsWith("A") ? "B" : "A"}`;

    expect(verifySessionCookieValue(tampered, SECRET, 1_000)).toBeNull();
  });

  it("rejects a session signed with another secret", () => {
    const sid = "1234567890abcdef1234567890abcdef";
    const value = createSessionCookieValue("other-secret-with-enough-entropy", sid, 1_000);

    expect(verifySessionCookieValue(value, SECRET, 1_000)).toBeNull();
  });

  it("rejects malformed values", () => {
    expect(verifySessionCookieValue("", SECRET)).toBeNull();
    expect(verifySessionCookieValue("not-a-signed-value", SECRET)).toBeNull();
    expect(verifySessionCookieValue("a.b", SECRET)).toBeNull();
  });

  it("parses a named cookie from a cookie header", () => {
    expect(
      readCookie("theme=dark; lucent_live_session=abc.def; other=x", "lucent_live_session"),
    ).toBe("abc.def");
    expect(readCookie(null, "lucent_live_session")).toBeNull();
    expect(readCookie("lucent_live_session=abc.def", "missing")).toBeNull();
  });

  it("builds hardened cookies and an expiry cookie", () => {
    const session = buildSessionCookie("value", { secure: true, maxAgeSec: 60 });
    expect(session).toContain(`${LIVE_SESSION_COOKIE}=value`);
    expect(session).toContain("HttpOnly");
    expect(session).toContain("SameSite=Strict");
    expect(session).toContain("Path=/");
    expect(session).toContain("Secure");
    expect(session).toContain("Max-Age=60");

    const cleared = clearSessionCookie({ secure: true });
    expect(cleared).toContain("lucent_live_session=");
    expect(cleared).toContain("Max-Age=0");
    expect(cleared).toContain("HttpOnly");
  });
});
