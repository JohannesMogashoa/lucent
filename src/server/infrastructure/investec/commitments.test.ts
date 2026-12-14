import { describe, expect, it } from "vitest";
import { localCommitments } from "./commitments";

const NOW = new Date(2026, 11, 14, 15, 30, 0);

function isoDate(days: number): string {
  const date = new Date(2026, 11, 14 + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

describe("localCommitments", () => {
  it("returns the four local scheduled bills", () => {
    expect(localCommitments(NOW).map((commitment) => commitment.label)).toEqual([
      "Car payment",
      "Water",
      "Home insurance",
      "Rent",
    ]);
  });

  it("keeps the demo amounts", () => {
    const amounts = localCommitments(NOW).map((commitment) => commitment.amountCents);

    expect(amounts).toEqual([165_000, 62_000, 84_000, 1_250_000]);
  });

  it("places each bill relative to the supplied date", () => {
    const commitments = localCommitments(NOW);

    expect(commitments.map((commitment) => commitment.dueDate)).toEqual([
      isoDate(2),
      isoDate(7),
      isoDate(15),
      isoDate(19),
    ]);
  });

  it("uses stable unique ids and only commitment fields", () => {
    const commitments = localCommitments(NOW);

    expect(new Set(commitments.map((commitment) => commitment.id)).size).toBe(4);
    for (const commitment of commitments) {
      expect(Object.keys(commitment).sort()).toEqual([
        "amountCents",
        "dueDate",
        "id",
        "label",
      ]);
    }
  });

  it("is stable across calls for the same date", () => {
    expect(localCommitments(NOW)).toEqual(localCommitments(new Date(2026, 11, 14, 8, 0, 0)));
  });

  it("rolls across a month boundary", () => {
    const commitments = localCommitments(new Date(2026, 11, 30));

    expect(commitments[0]?.dueDate).toBe("2027-01-01");
    expect(commitments[3]?.dueDate).toBe("2027-01-18");
  });
});