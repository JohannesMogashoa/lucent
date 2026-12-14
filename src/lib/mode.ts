export type SimulatorMode = "demo" | "live";

/**
 * Resolves the data mode from the deployment environment. Live requires an
 * explicit sandbox/production value; empty, unset or anything else is demo, so
 * the simulator keeps working with no configuration.
 */
export function resolveMode(env: Record<string, string | undefined>): SimulatorMode {
  const environment = env.INVESTEC_ENVIRONMENT;
  return environment === "sandbox" || environment === "production" ? "live" : "demo";
}
