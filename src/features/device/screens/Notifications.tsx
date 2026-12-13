import type { SimulatorEvent, SimulatorState } from "../../../server/domain/device";

export function Notifications({
  state,
}: {
  state: SimulatorState;
  onEvent: (event: SimulatorEvent) => void;
}) {
  return <div data-testid="screen-stub">{state.device.screen}</div>;
}
