import { describe, expect, it } from "vitest";
import { resolveMode } from "./mode";

describe("resolveMode", () => {
  it("is demo when the environment is unset", () => {
    expect(resolveMode({})).toBe("demo");
  });

  it("is demo when the environment is empty", () => {
    expect(resolveMode({ INVESTEC_ENVIRONMENT: "" })).toBe("demo");
  });

  it("is live for sandbox and production", () => {
    expect(resolveMode({ INVESTEC_ENVIRONMENT: "sandbox" })).toBe("live");
    expect(resolveMode({ INVESTEC_ENVIRONMENT: "production" })).toBe("live");
  });

  it("ignores unrelated variables and unknown environments", () => {
    expect(resolveMode({ PATH: "usr/bin", INVESTEC_ENVIRONMENT: "staging" })).toBe("demo");
  });
});
