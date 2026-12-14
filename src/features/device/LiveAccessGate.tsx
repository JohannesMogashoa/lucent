"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { Simulator } from "./Simulator";

type GateState = "checking" | "authenticated" | "login" | "unconfigured" | "error";

type SettingsDraft = {
  budget: string;
  savings: string;
  commitments: Array<{
    id: string;
    label: string;
    amount: string;
    dueDate: string;
  }>;
};

type SettingsResponse = {
  settings: {
    budgetCents: number;
    savingsTargetCents: number;
    commitments: Array<{
      id: string;
      label: string;
      amountCents: number;
      dueDate: string;
    }>;
  };
  isDefault: boolean;
};

const MAX_COMMITMENTS = 50;

function centsToRand(cents: number): string {
  return (cents / 100).toFixed(2);
}

function randToCents(value: string): number {
  const normalized = value.trim().replace(",", ".");
  if (normalized === "") return 0;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
}

function newId(prefix: string): string {
  const random =
    globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  return `${prefix}-${random}`;
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function toDraft(settings: SettingsResponse["settings"]): SettingsDraft {
  return {
    budget: centsToRand(settings.budgetCents),
    savings: centsToRand(settings.savingsTargetCents),
    commitments: settings.commitments.map((commitment) => ({
      id: commitment.id,
      label: commitment.label,
      amount: centsToRand(commitment.amountCents),
      dueDate: commitment.dueDate,
    })),
  };
}

function fromDraft(draft: SettingsDraft): {
  budgetCents: number;
  savingsTargetCents: number;
  commitments: Array<{
    id: string;
    label: string;
    amountCents: number;
    dueDate: string;
  }>;
} {
  const budgetCents = randToCents(draft.budget);
  const savingsTargetCents = randToCents(draft.savings);
  if (budgetCents <= 0 || savingsTargetCents <= 0) {
    throw new Error("Monthly budget and savings target must both be greater than zero.");
  }

  const commitments = draft.commitments.map((commitment, index) => {
    const label = commitment.label.trim();
    if (label === "") throw new Error(`Commitment ${index + 1} needs a label.`);
    const amountCents = randToCents(commitment.amount);
    if (amountCents <= 0) {
      throw new Error(`Commitment ${index + 1} needs an amount greater than zero.`);
    }
    if (!isIsoDate(commitment.dueDate)) {
      throw new Error(`Commitment ${index + 1} has an invalid due date.`);
    }
    return {
      id: commitment.id || newId("local"),
      label,
      amountCents,
      dueDate: commitment.dueDate,
    };
  });

  if (commitments.length > MAX_COMMITMENTS) {
    throw new Error(`You can add at most ${MAX_COMMITMENTS} commitments.`);
  }
  if (new Set(commitments.map((commitment) => commitment.id)).size !== commitments.length) {
    throw new Error("Commitment IDs must be unique.");
  }

  return { budgetCents, savingsTargetCents, commitments };
}

export function LiveAccessGate() {
  const [state, setState] = useState<GateState>("checking");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState<SettingsDraft | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [saving, setSaving] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const check = useCallback(async () => {
    try {
      const response = await fetch("/api/live/session", { cache: "no-store" });
      if (response.status === 503) {
        setState("unconfigured");
        return;
      }
      setState(response.ok ? "authenticated" : "login");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    // Defer the session check to a task so the initial "checking" render is
    // not immediately followed by a cascading setState inside the effect.
    const id = window.setTimeout(() => {
      void check();
    }, 0);
    return () => window.clearTimeout(id);
  }, [check]);

  useEffect(() => {
    if (!settingsOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSettingsOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settingsOpen]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/live/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessCode: code }),
        cache: "no-store",
      });

      if (response.ok) {
        setCode("");
        setDraft(null);
        setSettingsOpen(false);
        setSettingsError(null);
        setNotice(null);
        setState("authenticated");
        return;
      }

      if (response.status === 429) setError("Too many attempts. Wait a minute and try again.");
      else if (response.status === 503) setError("Live access is not configured.");
      else setError("Invalid live access code.");
    } catch {
      setError("Unable to reach the server. Try again.");
    } finally {
      setSubmitting(false);
      setCode("");
    }
  }

  async function handleLogout() {
    try {
      const response = await fetch("/api/live/logout", { method: "POST", cache: "no-store" });
      if (!response.ok) {
        setError("Could not sign out. Please try again.");
        return;
      }
    } catch {
      setError("Could not sign out. Please try again.");
      return;
    }
    setError(null);
    setNotice(null);
    setSettingsOpen(false);
    setState("login");
  }

  async function openSettings() {
    setSettingsOpen(true);
    setSettingsError(null);
    if (draft) return;

    setLoadingSettings(true);
    try {
      const response = await fetch("/api/settings", { cache: "no-store" });
      if (response.status === 401) {
        setSettingsOpen(false);
        setState("login");
        return;
      }
      if (!response.ok) {
        throw new Error("Could not load settings.");
      }
      const data = (await response.json()) as SettingsResponse;
      setDraft(toDraft(data.settings));
    } catch {
      setSettingsError("Could not load your live settings. Try again.");
    } finally {
      setLoadingSettings(false);
    }
  }

  function updateDraft(patch: Partial<SettingsDraft>) {
    setDraft((current) => (current ? { ...current, ...patch } : current));
  }

  function updateCommitment(
    index: number,
    field: "label" | "amount" | "dueDate",
    value: string,
  ) {
    setDraft((current) => {
      if (!current) return current;
      const commitments = current.commitments.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item,
      );
      return { ...current, commitments };
    });
  }

  function addCommitment() {
    setDraft((current) => {
      if (!current) return current;
      if (current.commitments.length >= MAX_COMMITMENTS) return current;
      return {
        ...current,
        commitments: [
          ...current.commitments,
          {
            id: newId("local"),
            label: "",
            amount: "0.00",
            dueDate: new Date().toISOString().slice(0, 10),
          },
        ],
      };
    });
  }

  function removeCommitment(index: number) {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        commitments: current.commitments.filter((_, itemIndex) => itemIndex !== index),
      };
    });
  }

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving) return;

    setSaving(true);
    setSettingsError(null);
    try {
      const settings = fromDraft(draft);
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
        cache: "no-store",
      });

      if (response.ok) {
        setSettingsOpen(false);
        setNotice("Settings saved. Refreshing the device…");
        setReloadKey((value) => value + 1);
        window.setTimeout(() => setNotice(null), 6000);
        return;
      }

      if (response.status === 401) {
        setSettingsOpen(false);
        setState("login");
      } else if (response.status === 400) {
        setSettingsError("Those settings are invalid. Check amounts, labels and dates.");
      } else if (response.status === 503) {
        setSettingsError("Live settings are temporarily unavailable. Try again.");
      } else {
        setSettingsError("Could not save settings.");
      }
    } catch {
      setSettingsError("Could not reach the server. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (state === "authenticated") {
    return (
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-muted">Live session active</p>
            {notice ? (
              <span role="status" className="text-xs text-emerald-700">
                {notice}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => void openSettings()}
              className="text-ink hover:underline"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="text-ink hover:underline"
            >
              Lock
            </button>
          </div>
        </div>

        {settingsOpen ? (
          <section
            aria-labelledby="live-settings-heading"
            className="border-line bg-surface mx-auto mb-4 w-full max-w-2xl rounded-2xl border p-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="live-settings-heading" className="text-lg font-semibold">
                  Live settings
                </h2>
                <p className="text-muted mt-1 text-sm">
                  Budget, savings target and local commitments used by the live device.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="text-sm underline"
              >
                Close
              </button>
            </div>

            {loadingSettings ? (
              <p className="text-muted mt-4 text-sm">Loading settings…</p>
            ) : draft ? (
              <form className="mt-4 space-y-4" onSubmit={handleSaveSettings}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-medium">
                    Monthly budget (R)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={draft.budget}
                      onChange={(event) => updateDraft({ budget: event.target.value })}
                      className="border-line bg-paper text-ink mt-1 w-full rounded-xl border px-3 py-2"
                      required
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    Savings target (R)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={draft.savings}
                      onChange={(event) => updateDraft({ savings: event.target.value })}
                      className="border-line bg-paper text-ink mt-1 w-full rounded-xl border px-3 py-2"
                      required
                    />
                  </label>
                </div>

                <fieldset className="border-line border pt-3">
                  <legend className="px-1 text-sm font-medium">Commitments</legend>
                  <div className="mt-2 space-y-3">
                    {draft.commitments.map((commitment, index) => (
                      <div key={commitment.id} className="border-line rounded-xl border p-3">
                        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px_180px_auto] sm:items-end">
                          <label className="block text-sm font-medium">
                            Label
                            <input
                              type="text"
                              value={commitment.label}
                              onChange={(event) =>
                                updateCommitment(index, "label", event.target.value)
                              }
                              className="border-line bg-paper text-ink mt-1 w-full rounded-xl border px-3 py-2"
                              required
                            />
                          </label>
                          <label className="block text-sm font-medium">
                            Amount (R)
                            <input
                              type="text"
                              inputMode="decimal"
                              value={commitment.amount}
                              onChange={(event) =>
                                updateCommitment(index, "amount", event.target.value)
                              }
                              className="border-line bg-paper text-ink mt-1 w-full rounded-xl border px-3 py-2"
                              required
                            />
                          </label>
                          <label className="block text-sm font-medium">
                            Due date
                            <input
                              type="date"
                              value={commitment.dueDate}
                              onChange={(event) =>
                                updateCommitment(index, "dueDate", event.target.value)
                              }
                              className="border-line bg-paper text-ink mt-1 w-full rounded-xl border px-3 py-2"
                              required
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => removeCommitment(index)}
                            className="text-sm text-red-700 underline"
                            aria-label={`Remove ${commitment.label || `commitment ${index + 1}`}`}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={addCommitment}
                    disabled={draft.commitments.length >= MAX_COMMITMENTS}
                    className="mt-3 text-sm font-medium underline disabled:opacity-50"
                  >
                    Add commitment
                  </button>
                </fieldset>

                {settingsError ? (
                  <p role="alert" className="text-sm text-red-700">
                    {settingsError}
                  </p>
                ) : null}

                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={saving || loadingSettings}
                    className="bg-ink text-paper w-full rounded-xl px-4 py-2 font-medium hover:bg-neutral-800 disabled:opacity-50 sm:w-auto"
                  >
                    {saving ? "Saving…" : "Save settings"}
                  </button>
                  {loadingSettings ? <span className="text-sm text-muted">Loading…</span> : null}
                </div>
              </form>
            ) : (
              <p role="alert" className="text-sm text-red-700">
                {settingsError ?? "Could not load settings."}
              </p>
            )}
          </section>
        ) : null}

        <Simulator key={reloadKey} mode="live" />
      </div>
    );
  }

  if (state === "checking") {
    return <p className="text-muted text-sm">Checking live access…</p>;
  }

  if (state === "unconfigured") {
    return (
      <section
        aria-labelledby="live-unconfigured-heading"
        className="border-line bg-surface mx-auto w-full max-w-md rounded-2xl border p-6"
      >
        <h2 id="live-unconfigured-heading" className="text-lg font-semibold">
          Live access is not configured
        </h2>
        <p className="text-muted mt-2 text-sm">
          This deployment needs a live access code and session secret. Without them, live data
          cannot be shown and the app will not fall back to a fake live view.
        </p>
      </section>
    );
  }

  if (state === "error") {
    return (
      <section
        aria-labelledby="live-error-heading"
        className="border-line bg-surface mx-auto w-full max-w-md rounded-2xl border p-6"
      >
        <h2 id="live-error-heading" className="text-lg font-semibold">
          Unable to check live access
        </h2>
        <button type="button" onClick={() => void check()} className="mt-4 underline">
          Try again
        </button>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="live-login-heading"
      className="border-line bg-surface mx-auto w-full max-w-md rounded-2xl border p-6"
    >
      <h2 id="live-login-heading" className="text-lg font-semibold">
        Live access required
      </h2>
      <p className="text-muted mt-2 text-sm">
        Enter the live access code provided by the operator. This opens read-only financial data for
        this device.
      </p>
      <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
        <label className="block text-sm font-medium" htmlFor="live-access-code">
          Live access code
        </label>
        <input
          id="live-access-code"
          name="accessCode"
          type="password"
          autoComplete="current-password"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          required
          disabled={submitting}
          className="border-line bg-paper text-ink w-full rounded-xl border px-3 py-2"
        />
        {error ? (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={submitting || code.length === 0}
          className="bg-ink text-paper w-full rounded-xl px-4 py-2 font-medium hover:bg-neutral-800 disabled:opacity-50"
        >
          {submitting ? "Unlocking…" : "Unlock live data"}
        </button>
      </form>
    </section>
  );
}