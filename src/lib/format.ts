const zar = new Intl.NumberFormat("en-ZA", {
  style: "currency",
  currency: "ZAR",
});

/** Formats integer cents as ZAR. Display-only; domain code keeps integer cents. */
export function formatZar(cents: number): string {
  return zar.format(cents / 100);
}
