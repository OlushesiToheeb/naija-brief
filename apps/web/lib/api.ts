import type {
  AskResponse,
  Brief,
  ChatMessage,
  ChatResponse,
  GenerationStatus,
} from "@naija-brief/shared";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function json<T>(res: Response): Promise<T> {
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const message =
      (data && (data.message || data.error)) || `Request failed (${res.status})`;
    throw new ApiError(
      Array.isArray(message) ? message.join(", ") : String(message),
      res.status,
    );
  }
  return data as T;
}

/**
 * A date's audio keeps one stable address. Its CONTENT changes whenever the
 * brief is re-voiced, and the server says so: it serves an ETag with
 * `must-revalidate`, so the browser re-checks and picks up new audio on its own
 * rather than replaying whatever it cached.
 */
export function audioUrl(date: string): string {
  return `${API_BASE}/api/audio/${date}`;
}

export async function fetchBrief(date?: string): Promise<Brief> {
  const url = date
    ? `${API_BASE}/api/brief?date=${encodeURIComponent(date)}`
    : `${API_BASE}/api/brief`;
  return json<Brief>(await fetch(url, { cache: "no-store" }));
}

export async function fetchStatus(): Promise<GenerationStatus> {
  return json<GenerationStatus>(
    await fetch(`${API_BASE}/api/status`, { cache: "no-store" }),
  );
}

export async function startGeneration(): Promise<void> {
  const res = await fetch(`${API_BASE}/api/generate`, { method: "POST" });
  // 202 accepted or 400 "already running" both mean a run is in flight.
  if (!res.ok && res.status !== 400) {
    throw new ApiError(`Could not start generation (${res.status})`, res.status);
  }
}

export async function askAboutStory(
  date: string,
  storyId: string,
  messages: ChatMessage[],
): Promise<string> {
  const res = await fetch(`${API_BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ date, storyId, messages }),
  });
  const data = await json<ChatResponse>(res);
  return data.reply;
}

/** Live "interrupt and ask" about the segment currently playing. */
export async function askSegment(
  date: string,
  segmentId: string,
  question: string,
  messages: ChatMessage[] = [],
): Promise<string> {
  const res = await fetch(`${API_BASE}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ date, segmentId, question, messages }),
  });
  const data = await json<AskResponse>(res);
  return data.reply;
}
