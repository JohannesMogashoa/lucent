import { beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDatabaseForTests, saveSettingsJson } from "./db";
import {
  effectiveLocalSettings,
  parseLocalSettings,
  deserialiseLocalSettings,
  serialiseLocalSettings,
} from "../domain/settings";
import { getSettings, saveSettings, SettingsStorageError } from "./settingsStore";

const NOW = 1_700_000_000_000;

const fallback = effectiveLocalSettings({
  budgetCents: 1_000_000,
  savingsTargetCents: 15_000_000,
  commitments: [
    { id: "rent", label: "Rent", amountCents: 500_000, dueDate: "2026-12-01" },
  ],
});

beforeEach(() => {
  vi.stubEnv("LUCENT_DB_PATH", ":memory:");
  __resetDatabaseForTests();
});

describe("local settings validation", () => {
  it("accepts a complete settings object", () => {
    expect(parseLocalSettings(fallback)).toEqual(fallback);
  });

  it("rejects zero or negative budgets and savings targets", () => {
    expect(() => parseLocalSettings({ ...fallback, budgetCents: 0 })).toThrow();
    expect(() => parseLocalSettings({ ...fallback, savingsTargetCents: -1 })).toThrow();
  });

  it("rejects duplicate commitment ids", () => {
    expect(() =>
      parseLocalSettings({
        ...fallback,
        commitments: [
          fallback.commitments[0],
          { ...fallback.commitments[0], label: "Duplicate" },
        ],
      }),
    ).toThrow();
  });

  it("rejects impossible calendar dates", () => {
    expect(() =>
      parseLocalSettings({
        ...fallback,
        commitments: [{ ...fallback.commitments[0], dueDate: "2026-02-30" }],
      }),
    ).toThrow();
  });

  it("round-trips serialised settings", () => {
    const json = serialiseLocalSettings(fallback);
    expect(deserialiseLocalSettings(json)).toEqual(fallback);
  });
});

describe("settings persistence", () => {
  it("returns deployment defaults before a save", () => {
    const resolved = getSettings("default", fallback);
    expect(resolved.settings).toEqual(fallback);
    expect(resolved.isDefault).toBe(true);
  });

  it("persists and overwrites operator settings", () => {
    const saved = saveSettings("default", { ...fallback, budgetCents: 1_250_000 }, NOW);

    expect(saved.budgetCents).toBe(1_250_000);
    expect(getSettings("default", fallback)).toEqual({
      settings: { ...fallback, budgetCents: 1_250_000 },
      isDefault: false,
    });

    saveSettings("default", { ...fallback, budgetCents: 2_000_000 }, NOW + 1);
    expect(getSettings("default", fallback).settings.budgetCents).toBe(2_000_000);
  });

  it("keeps operators isolated", () => {
    saveSettings("operator-a", { ...fallback, budgetCents: 1_000_000 }, NOW);
    saveSettings("operator-b", { ...fallback, budgetCents: 2_000_000 }, NOW);

    expect(getSettings("operator-a", fallback).settings.budgetCents).toBe(1_000_000);
    expect(getSettings("operator-b", fallback).settings.budgetCents).toBe(2_000_000);
  });

  it("fails closed when stored settings are corrupt", () => {
    saveSettingsJson("default", "{not-json", NOW);

    expect(() => getSettings("default", fallback)).toThrow(SettingsStorageError);
  });

  it("rejects invalid values before writing", () => {
    expect(() => saveSettings("default", { ...fallback, budgetCents: 0 }, NOW)).toThrow();
    expect(getSettings("default", fallback).isDefault).toBe(true);
  });
});
