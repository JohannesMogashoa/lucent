import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { useSimulator } from "./useSimulator";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import { createDemoSnapshot } from "../../server/infrastructure/demoData";

function Harness({ provider, bootMs }: { provider: FinanceProvider; bootMs?: number }) {
  const { state } = useSimulator({ provider, bootMs });
  const cheque = state.finance.accounts.find((account) => account.kind === "cheque");

  return (
    <div>
      <span data-testid="phase">{state.device.phase}</span>
      <span data-testid="health">{state.health}</span>
      <span data-testid="balance">{cheque?.balanceCents ?? -1}</span>
      <span data-testid="lastUpdated">{state.device.lastUpdatedAt ?? ""}</span>
      <span data-testid="error">{state.device.refreshError ?? ""}</span>
    </div>
  );
}

describe("useSimulator", () => {
  it("loads the current snapshot after mount and boots with it", async () => {
    const getSnapshot = vi.fn(async (now: Date) => createDemoSnapshot(now, "critical"));
    render(<Harness provider={{ getSnapshot }} bootMs={0} />);

    await waitFor(() => expect(screen.getByTestId("phase")).toHaveTextContent("alerting"));
    expect(getSnapshot).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("balance")).toHaveTextContent("125000");
    expect(screen.getByTestId("lastUpdated")).not.toHaveTextContent("");
  });

  it("keeps the boot phase until the boot timer elapses", async () => {
    const getSnapshot = vi.fn(async (now: Date) => createDemoSnapshot(now, "healthy"));
    render(<Harness provider={{ getSnapshot }} bootMs={300} />);

    await waitFor(() => expect(screen.getByTestId("lastUpdated")).not.toHaveTextContent(""));
    expect(screen.getByTestId("phase")).toHaveTextContent("booting");

    await waitFor(() => expect(screen.getByTestId("phase")).toHaveTextContent("ready"), {
      timeout: 2000,
    });
  });

  it("records an initial load failure", async () => {
    const getSnapshot = vi.fn(async () => {
      throw new Error("Unavailable");
    });
    render(<Harness provider={{ getSnapshot }} bootMs={0} />);

    await waitFor(() => expect(screen.getByTestId("error")).toHaveTextContent("Unavailable"));
    expect(screen.getByTestId("phase")).toHaveTextContent("disconnected");
  });
});
