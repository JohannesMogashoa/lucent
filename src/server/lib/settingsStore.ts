import "server-only";

import type { LocalSettings } from "../domain/settings";
import {
  deserialiseLocalSettings,
  parseLocalSettings,
  serialiseLocalSettings,
} from "../domain/settings";
import { getSettingsJson, saveSettingsJson } from "./db";

export class SettingsStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SettingsStorageError";
  }
}

export interface ResolvedSettings {
  settings: LocalSettings;
  isDefault: boolean;
}

/**
 * Returns stored settings for an operator, or the deployment defaults when no
 * row exists. A corrupt stored row is an error rather than a silent fallback,
 * because falling back could change the user's budget or commitments behind
 * their back.
 */
export function getSettings(operatorId: string, fallback: LocalSettings): ResolvedSettings {
  const raw = getSettingsJson(operatorId);
  if (raw === null) return { settings: fallback, isDefault: true };

  try {
    return { settings: deserialiseLocalSettings(raw), isDefault: false };
  } catch {
    throw new SettingsStorageError("Stored settings are invalid.");
  }
}

export function saveSettings(
  operatorId: string,
  settings: LocalSettings,
  now: number,
): LocalSettings {
  const parsed = parseLocalSettings(settings);
  saveSettingsJson(operatorId, serialiseLocalSettings(parsed), now);
  return parsed;
}
