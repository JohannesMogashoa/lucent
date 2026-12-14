import { describe, expect, it } from "vitest";
import { FinanceProviderError } from "../infrastructure/investec/errors";
import { readLiveAccessConfig } from "./liveAccessConfig";

const ACCESS_TOKEN = "a".repeat(40);
const SESSION_SECRET = "b".repeat(40);

describe("live access config", () => {
  it("reads both secrets", () => {
    expect(
      readLiveAccessConfig({
        INVESTEC_ACCESS_TOKEN: ACCESS_TOKEN,
        INVESTEC_SESSION_SECRET: SESSION_SECRET,
      }),
    ).toEqual({ accessToken: ACCESS_TOKEN, sessionSecret: SESSION_SECRET });
  });

  it("ignores unrelated environment variables", () => {
    expect(
      readLiveAccessConfig({
        INVESTEC_ACCESS_TOKEN: ACCESS_TOKEN,
        INVESTEC_SESSION_SECRET: SESSION_SECRET,
        NEXT_PUBLIC_SOMETHING: "public",
      }),
    ).toEqual({ accessToken: ACCESS_TOKEN, sessionSecret: SESSION_SECRET });
  });

  it("fails closed when either secret is missing", () => {
    expect(() => readLiveAccessConfig({ INVESTEC_SESSION_SECRET: SESSION_SECRET })).toThrow(
      FinanceProviderError,
    );
    expect(() => readLiveAccessConfig({ INVESTEC_ACCESS_TOKEN: ACCESS_TOKEN })).toThrow(
      FinanceProviderError,
    );
  });

  it("fails closed when a secret is too short", () => {
    expect(() =>
      readLiveAccessConfig({
        INVESTEC_ACCESS_TOKEN: "too-short",
        INVESTEC_SESSION_SECRET: SESSION_SECRET,
      }),
    ).toThrow(FinanceProviderError);
  });
});
