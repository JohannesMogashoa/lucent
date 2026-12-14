import { financeSnapshotSchema } from "../../lib/financeSnapshot";
import type { FinanceProvider } from "../../server/infrastructure/financeProvider";
import type { FinanceSnapshot } from "../../server/domain/finance";

const GENERIC_UNAVAILABLE = "Live data is temporarily unavailable.";
const GENERIC_UNREADABLE = "Live data could not be read.";

/**
 * Browser-safe client for GET /api/finance. Contains no secrets and imports no
 * server-only module; the route is the only place Investec credentials live.
 */
export function createHttpFinanceProvider(
  url = "/api/finance",
  timeoutMs = 10_000,
): FinanceProvider {
  return {
    async getSnapshot(now: Date): Promise<FinanceSnapshot> {
      // The provider interface takes a timestamp; the HTTP route fetches fresh
      // data itself, so the argument is intentionally unused.
      void now;
      const response = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      }).catch(() => {
        // Network failures and aborts are generic to the device; never surface
        // browser error text or upstream detail.
        throw new Error(GENERIC_UNAVAILABLE);
      });

      if (!response.ok) throw new Error(GENERIC_UNAVAILABLE);

      let json: unknown;
      try {
        json = await response.json();
      } catch {
        throw new Error(GENERIC_UNREADABLE);
      }

      const parsed = financeSnapshotSchema.safeParse(json);
      if (!parsed.success) throw new Error(GENERIC_UNREADABLE);

      return parsed.data as FinanceSnapshot;
    },
  };
}
