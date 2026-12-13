const zar = new Intl.NumberFormat("en-ZA", {
  style: "currency",
  currency: "ZAR",
});

const zarWhole = new Intl.NumberFormat("en-ZA", {
  style: "currency",
  currency: "ZAR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const zarCents = new Intl.NumberFormat("en-ZA", {
  style: "currency",
  currency: "ZAR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats integer cents as ZAR. Display-only; domain code keeps integer cents. */
export function formatZar(cents: number): string {
  return zar.format(cents / 100);
}

/** Device display: whole rands at or above R 1,000, cents below that. */
export function formatZarDevice(cents: number): string {
  return Math.abs(cents) >= 100_000 ? zarWhole.format(cents / 100) : zarCents.format(cents / 100);
}

const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
] as const;

/** DD MON YY HH:MM in the viewer's local timezone. */
export function formatDeviceTime(iso: string): string {
  const date = new Date(iso);
  const day = String(date.getDate()).padStart(2, "0");
  const month = MONTHS[date.getMonth()];
  const year = String(date.getFullYear()).slice(-2);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day} ${month} ${year} ${hours}:${minutes}`;
}

/** DD MON for a YYYY-MM-DD calendar date. */
export function formatShortDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  const day = String(date.getDate()).padStart(2, "0");
  const month = MONTHS[date.getMonth()];
  return `${day} ${month}`;
}
