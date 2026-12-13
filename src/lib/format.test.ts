import { describe, expect, it } from "vitest";
import { formatDeviceTime, formatShortDate, formatZar, formatZarDevice } from "./format";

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

describe("device formatting", () => {
  it("drops cents at or above R 1,000", () => {
    expect(formatZarDevice(100_000)).toBe("R\u00a01\u00a0000");
    expect(formatZarDevice(184_500_000)).toBe("R\u00a01\u00a0845\u00a0000");
  });

  it("keeps cents below R 1,000", () => {
    expect(formatZarDevice(99_999)).toBe("R\u00a0999,99");
  });

  it("formats device time", () => {
    expect(formatDeviceTime(new Date(2026, 11, 13, 22, 8).toISOString())).toBe("13 DEC 26 22:08");
  });

  it("formats short dates", () => {
    expect(formatShortDate("2026-12-15")).toBe("15 DEC");
  });
});
