/**
 * Client helpers for server-side acknowledgements. Live acknowledgements are
 * persisted per operator by the API; demo acknowledgements remain local.
 */

async function parseIds(response: Response): Promise<string[]> {
  const body: unknown = await response.json();
  if (
    typeof body !== "object" ||
    body === null ||
    !Array.isArray((body as { notificationIds?: unknown }).notificationIds) ||
    !(body as { notificationIds: unknown[] }).notificationIds.every(
      (entry) => typeof entry === "string",
    )
  ) {
    throw new Error("Invalid acknowledgement response.");
  }
  return (body as { notificationIds: string[] }).notificationIds;
}

export async function fetchServerAcknowledgedIds(): Promise<string[]> {
  const response = await fetch("/api/acknowledgements", { cache: "no-store" });
  if (!response.ok) throw new Error("Unable to load acknowledgements.");
  return parseIds(response);
}

export async function saveServerAcknowledgedIds(ids: string[]): Promise<string[]> {
  const response = await fetch("/api/acknowledgements", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ notificationIds: ids }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Unable to save acknowledgements.");
  return parseIds(response);
}
