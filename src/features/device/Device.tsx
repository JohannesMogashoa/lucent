"use client";

import {
  useEffect,
  useRef,
  type ComponentType,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from "react";
import {
  SCREENS,
  findActiveAlert,
  type DevicePhase,
  type SimulatorEvent,
  type SimulatorState,
} from "../../server/domain/device";
import { formatDeviceTime } from "../../lib/format";
import { DEFAULT_STALE_AFTER_MS, type FreshnessState } from "../../server/domain/freshness";
import { Overview } from "./screens/Overview";
import { Spending } from "./screens/Spending";
import { Commitments } from "./screens/Commitments";
import { Savings } from "./screens/Savings";
import { Notifications } from "./screens/Notifications";
import styles from "./device.module.css";

type ScreenProps = { state: SimulatorState; onEvent: (event: SimulatorEvent) => void };

function isStale(phase: DevicePhase): boolean {
  return phase === "disconnected" || phase === "reconnecting";
}

function formatStaleAfter(ms: number): string {
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds % 60 === 0) {
    const minutes = totalSeconds / 60;
    return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  }
  return `${totalSeconds} second${totalSeconds === 1 ? "" : "s"}`;
}

function NoDataPanel({ phase, error }: { phase: DevicePhase; error: string | null }) {
  return (
    <div className={styles.screenInner} data-testid="screen-no-data">
      <span className={styles.eyebrow}>{phase === "disconnected" ? "No data" : "Waiting"}</span>
      <span className={styles.value}>OFFLINE</span>
      <span className={styles.meta}>
        {phase === "disconnected" ? "CONNECTION LOST" : "RECONNECTING"}
      </span>
      {error ? <span className={styles.meta}>{error}</span> : null}
      <span className={styles.meta}>Press the main button to retry.</span>
    </div>
  );
}

function StaleBanner({
  phase,
  lastUpdatedAt,
  error,
  freshness,
  staleAfterMs,
}: {
  phase: DevicePhase;
  lastUpdatedAt: string;
  error: string | null;
  freshness: FreshnessState;
  staleAfterMs: number;
}) {
  const connectionStale = isStale(phase);
  const ageStale = freshness === "stale" && !connectionStale;
  const title = connectionStale
    ? phase === "disconnected"
      ? "CONNECTION LOST"
      : "RECONNECTING"
    : "DATA STALE";
  const meta = [
    `LAST UPDATED ${formatDeviceTime(lastUpdatedAt)}`,
    error,
    ageStale ? `older than ${formatStaleAfter(staleAfterMs)}` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" · ");

  return (
    <div
      className={styles.staleBanner}
      data-testid="stale-banner"
      data-phase={phase}
      data-freshness={freshness}
      data-reason={ageStale ? "age" : "connection"}
    >
      <span className={styles.staleTitle}>{title}</span>
      <span className={styles.meta}>{meta}</span>
    </div>
  );
}

const SCREENS_BY_ID: Record<string, ComponentType<ScreenProps>> = {
  overview: Overview,
  spending: Spending,
  commitments: Commitments,
  savings: Savings,
  notifications: Notifications,
};

export interface DeviceProps {
  state: SimulatorState;
  onEvent: (event: SimulatorEvent) => void;
  holdMs?: number;
  freshness: FreshnessState;
  staleAfterMs?: number;
}

export function Device({
  state,
  onEvent,
  holdMs = 600,
  freshness,
  staleAfterMs = DEFAULT_STALE_AFTER_MS,
}: DeviceProps) {
  const Screen = SCREENS_BY_ID[state.device.screen];
  const chequeBalance = state.finance.accounts.find(
    (account) => account.kind === "cheque",
  )?.balanceCents;
  const connectionStale = isStale(state.device.phase);
  const ageStale = freshness === "stale" && state.device.lastUpdatedAt !== null;
  const showStaleBanner = connectionStale || ageStale;
  const lastUpdatedAt = state.device.lastUpdatedAt;
  const drag = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    distance: number;
    moved: boolean;
  } | null>(null);
  const draggedRef = useRef(false);
  const holdTimer = useRef<number | null>(null);
  const holdFiredRef = useRef(false);

  function activeAlertId(): string | null {
    const active = findActiveAlert(state.finance);
    return active?.id ?? null;
  }

  function handleMainPointerDown() {
    holdFiredRef.current = false;
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => {
      holdFiredRef.current = true;
      const id = activeAlertId();
      if (id) onEvent({ type: "ALERT_ACKNOWLEDGED", notificationId: id });
      else onEvent({ type: "REFRESH_REQUESTED" });
    }, holdMs);
  }

  function handleMainPointerUp() {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
    if (!holdFiredRef.current) onEvent({ type: "REFRESH_REQUESTED" });
  }

  function handleMainClick(event: MouseEvent<HTMLButtonElement>) {
    if (event.detail === 0) onEvent({ type: "REFRESH_REQUESTED" });
  }

  useEffect(() => {
    return () => {
      if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    };
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        onEvent({ type: "SCREEN_NEXT" });
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        onEvent({ type: "SCREEN_PREV" });
      } else if (event.key.toLowerCase() === "r") {
        onEvent({ type: "REFRESH_REQUESTED" });
      } else if (event.key.toLowerCase() === "a") {
        const active = findActiveAlert(state.finance);
        if (active) onEvent({ type: "ALERT_ACKNOWLEDGED", notificationId: active.id });
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onEvent, state.finance]);

  function handleDialPointerDown(event: PointerEvent<HTMLButtonElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      distance: 0,
      moved: false,
    };
    draggedRef.current = false;
  }

  function handleDialPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current) return;
    const dx = event.clientX - current.lastX;
    const dy = event.clientY - current.lastY;
    current.lastX = event.clientX;
    current.lastY = event.clientY;
    const dominant = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
    current.distance += Math.abs(dominant);
    if (current.distance >= 28) {
      current.distance = 0;
      current.moved = true;
      draggedRef.current = true;
      onEvent({ type: dominant > 0 ? "SCREEN_NEXT" : "SCREEN_PREV" });
    }
  }

  function endDialDrag() {
    drag.current = null;
  }

  function handleDialClick(event: MouseEvent<HTMLButtonElement>) {
    if (draggedRef.current) {
      event.preventDefault();
      draggedRef.current = false;
      return;
    }
    onEvent({ type: "SCREEN_NEXT" });
  }

  return (
    <div
      className={styles.device}
      data-testid="device"
      data-health={state.health}
      data-phase={state.device.phase}
      data-freshness={freshness}
    >
      <div
        className={styles.screen}
        data-testid="screen"
        data-screen={state.device.screen}
        data-stale={showStaleBanner ? "true" : undefined}
        data-balance-cents={state.device.screen === "overview" ? chequeBalance : undefined}
        aria-live="polite"
      >
        {state.device.phase === "booting" ? (
          <div className={styles.bootScreen}>
            <span className={styles.bootWordmark}>LUCENT</span>
            <span className={styles.bootStatus}>BOOTING</span>
          </div>
        ) : lastUpdatedAt === null ? (
          <NoDataPanel phase={state.device.phase} error={state.device.refreshError} />
        ) : (
          <>
            {showStaleBanner ? (
              <StaleBanner
                phase={state.device.phase}
                lastUpdatedAt={lastUpdatedAt}
                error={state.device.refreshError}
                freshness={freshness}
                staleAfterMs={staleAfterMs}
              />
            ) : null}
            <Screen state={state} onEvent={onEvent} />
          </>
        )}
      </div>

      <div
        className={styles.led}
        data-testid="status-led"
        data-health={state.health}
        aria-hidden="true"
      />

      <button
        type="button"
        className={styles.dial}
        data-testid="dial"
        aria-label="Rotate device screen"
        onPointerDown={handleDialPointerDown}
        onPointerMove={handleDialPointerMove}
        onPointerUp={endDialDrag}
        onPointerCancel={endDialDrag}
        onClick={handleDialClick}
      >
        <span
          className={styles.knob}
          style={{ "--rot": `${SCREENS.indexOf(state.device.screen) * 45}deg` } as CSSProperties}
        />
      </button>

      <button
        type="button"
        className={styles.mainButton}
        data-testid="main-button"
        aria-label="Refresh financial information; hold to acknowledge an alert"
        onPointerDown={handleMainPointerDown}
        onPointerUp={handleMainPointerUp}
        onPointerCancel={handleMainPointerUp}
        onClick={handleMainClick}
      >
        <span className={styles.mainIcon} aria-hidden="true">
          +
        </span>
      </button>

      <span className={styles.wordmark}>LUCENT</span>
    </div>
  );
}
