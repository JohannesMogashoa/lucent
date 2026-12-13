import type { FinanceSnapshot } from "../domain/finance";

export interface FinanceProvider {
  getSnapshot(now: Date): Promise<FinanceSnapshot>;
}
