import type { FinanceSnapshot } from "../server/domain/finance";

const STORAGE_KEY = "lucent.acknowledged_notifications.v1";
const MAX_IDS = 200;

/**
 * Per-browser acknowledgement IDs for demo mode. Live acknowledgements are
 * persisted server-side per operator and merged into this set by the simulator
 * hook, so they survive reloads and are shared across devices.
 */
export function loadAcknowledgedIds(): Set<string> {
  if (typeof window === "undefined") return new Set();

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();

    return new Set(
      parsed.filter(
        (entry): entry is string =>
          typeof entry === "string" && entry.length > 0 && entry.length <= 200,
      ),
    );
  } catch {
    // Private mode, disabled storage or corrupt data must not block the app.
    return new Set();
  }
}

export function saveAcknowledgedIds(ids: Iterable<string>): void {
  if (typeof window === "undefined") return;

  try {
    const unique = [...new Set(ids)].slice(-MAX_IDS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(unique));
  } catch {
    // Storage can be full or unavailable; acknowledgements still apply for
    // the current session, they just do not survive a reload.
  }
}

export function applyAcknowledgedNotifications(
  snapshot: FinanceSnapshot,
  ids: Iterable<string>,
): FinanceSnapshot {
  const acknowledgedIds = new Set(ids);
  if (!snapshot.notifications.some((notification) => acknowledgedIds.has(notification.id))) {
    return snapshot;
  }

  return {
    ...snapshot,
    notifications: snapshot.notifications.map((notification) =>
      acknowledgedIds.has(notification.id) ? { ...notification, acknowledged: true } : notification,
    ),
  };
}
