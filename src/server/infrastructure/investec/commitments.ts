import type { Commitment } from "../../domain/finance";

// Scheduled bills are user-known local commitments. The read-only Investec
// account/transaction APIs do not expose scheduled future debits, so these are
// local product settings, not bank data.
const TEMPLATES = [
  { id: "local-car-payment", label: "Car payment", cents: 165_000, days: 2 },
  { id: "local-water", label: "Water", cents: 62_000, days: 7 },
  { id: "local-home-insurance", label: "Home insurance", cents: 84_000, days: 15 },
  { id: "local-rent", label: "Rent", cents: 1_250_000, days: 19 },
] as const;

function isoDateInDays(now: Date, days: number): string {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

/** The four scheduled bills the user knows about, relative to `now`. */
export function localCommitments(now: Date): Commitment[] {
  return TEMPLATES.map((template) => ({
    id: template.id,
    label: template.label,
    amountCents: template.cents,
    dueDate: isoDateInDays(now, template.days),
  }));
}
