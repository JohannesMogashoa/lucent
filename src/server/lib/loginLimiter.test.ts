import { beforeEach, describe, expect, it } from "vitest";
import {
  LOGIN_WINDOW_MS,
  __resetLoginLimiterForTests,
  assertLoginAllowed,
  recordLoginFailure,
  recordLoginSuccess,
} from "./loginLimiter";

const KEY = "203.0.113.10";

describe("login rate limiter", () => {
  beforeEach(() => {
    __resetLoginLimiterForTests();
  });

  it("allows five failures and blocks the sixth within the window", () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(() => assertLoginAllowed(KEY, 0)).not.toThrow();
      recordLoginFailure(KEY, 0);
    }

    expect(() => assertLoginAllowed(KEY, 0)).toThrow(/Too many login attempts/);
  });

  it("resets after the window", () => {
    for (let attempt = 0; attempt < 5; attempt += 1) recordLoginFailure(KEY, 0);

    expect(() => assertLoginAllowed(KEY, LOGIN_WINDOW_MS + 1)).not.toThrow();
  });

  it("clears the counter after a successful login", () => {
    recordLoginFailure(KEY, 0);
    recordLoginFailure(KEY, 0);
    recordLoginSuccess(KEY);

    expect(() => assertLoginAllowed(KEY, 0)).not.toThrow();
  });

  it("tracks keys independently", () => {
    recordLoginFailure(KEY, 0);
    recordLoginFailure(KEY, 0);
    recordLoginFailure(KEY, 0);
    recordLoginFailure(KEY, 0);
    recordLoginFailure(KEY, 0);

    expect(() => assertLoginAllowed("203.0.113.11", 0)).not.toThrow();
  });
});
