import { describe, expect, it } from "vitest";
import { formatZar } from "./format";

describe("formatZar", () => {
  // en-ZA uses U+00A0 after "R", between digit groups, and "," before decimals.
  // Lock the exact characters so the tests do not silently "tidy" them to ASCII.
  it("formats zero", () => {
    expect(formatZar(0)).toBe("R\u00a00,00");
  });

  it("formats cents with a comma decimal", () => {
    expect(formatZar(150)).toBe("R\u00a01,50");
  });

  it("formats large amounts with South African grouping", () => {
    // formatZar takes integer cents: 184_500_000 cents = R 1 845 000.00
    expect(formatZar(184_500_000)).toBe("R\u00a01\u00a0845\u00a0000,00");
    expect(formatZar(184_500_001)).toBe("R\u00a01\u00a0845\u00a0000,01");
  });
});
