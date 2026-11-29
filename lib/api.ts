import type { AskRequest, AskResponse } from "./types";

/** Ask about one story (`storyId`) or about what is playing (`segmentId`). */
export async function ask(request: AskRequest): Promise<string> {
  const res = await fetch("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  const data = (await res.json().catch(() => null)) as (AskResponse & { message?: string }) | null;
  if (!res.ok || !data) {
    throw new Error(data?.message || `Request failed (${res.status})`);
  }
  return data.reply;
}
