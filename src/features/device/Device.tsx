"use client";

import type { ComponentType, CSSProperties } from "react";
import { SCREENS, type SimulatorEvent, type SimulatorState } from "../../server/domain/device";
import { Overview } from "./screens/Overview";
import { Spending } from "./screens/Spending";
import { Commitments } from "./screens/Commitments";
import { Savings } from "./screens/Savings";
import { Notifications } from "./screens/Notifications";
import styles from "./device.module.css";

type ScreenProps = { state: SimulatorState; onEvent: (event: SimulatorEvent) => void };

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
}

export function Device({ state, onEvent }: DeviceProps) {
  const Screen = SCREENS_BY_ID[state.device.screen];

  return (
    <div
      className={styles.device}
      data-testid="device"
      data-health={state.health}
      data-phase={state.device.phase}
    >
      <div
        className={styles.screen}
        data-testid="screen"
        data-screen={state.device.screen}
        aria-live="polite"
      >
        {state.device.phase === "booting" ? (
          <div className={styles.bootScreen}>
            <span className={styles.bootWordmark}>LUCENT</span>
            <span className={styles.bootStatus}>BOOTING</span>
          </div>
        ) : (
          <Screen state={state} onEvent={onEvent} />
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
      >
        <span className={styles.mainIcon} aria-hidden="true">
          +
        </span>
      </button>

      <span className={styles.wordmark}>LUCENT</span>
    </div>
  );
}
