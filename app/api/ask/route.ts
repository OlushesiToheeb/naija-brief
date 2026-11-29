import { askBrief, askStory, NotFoundError } from "../../../lib/chat";
import { DATE_RE } from "../../../lib/dates";
import { loadBrief } from "../../../lib/store";
import type { AskRequest, AskResponse, ChatMessage } from "../../../lib/types";

const MAX_MESSAGES = 20;
const MAX_ID_CHARS = 80;

const isId = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= MAX_ID_CHARS;

function parse(body: unknown): AskRequest | null {
  const b = body as Partial<AskRequest> | null;
  if (!b || typeof b.date !== "string" || !DATE_RE.test(b.date)) return null;
  if (!Array.isArray(b.messages) || !b.messages.length || b.messages.length > MAX_MESSAGES) {
    return null;
  }
  const valid = b.messages.every(
    (m: ChatMessage) =>
      m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string",
  );
  if (!valid || b.messages.at(-1)?.role !== "user") return null;
  // A story id, when given, must look like one. Without it the question is
  // about the whole brief.
  if (b.storyId !== undefined && !isId(b.storyId)) return null;
  return b as AskRequest;
}

const error = (message: string, status: number) => Response.json({ message }, { status });

// The one endpoint that spends money: every call is a paid model request.
export async function POST(request: Request): Promise<Response> {
  const ask = parse(await request.json().catch(() => null));
  if (!ask) return error("Invalid request.", 400);

  const brief = await loadBrief(ask.date);
  if (!brief) return error("Brief not found.", 404);

  try {
    const reply = ask.storyId
      ? await askStory(brief, ask.storyId, ask.messages)
      : await askBrief(brief, ask.messages);
    return Response.json({ reply } satisfies AskResponse);
  } catch (err) {
    if (err instanceof NotFoundError) return error(err.message, 404);
    console.error("ask failed:", err);
    return error("The assistant couldn't answer just now. Try again.", 502);
  }
}
