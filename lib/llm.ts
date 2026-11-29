const API_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "z-ai/glm-5.2";
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** MOCK_LLM=1 runs the whole app without a key: no model is called. */
export const mockMode = () => process.env.MOCK_LLM === "1";

export async function chat(
  messages: LlmMessage[],
  opts: { temperature?: number; maxTokens?: number } = {},
): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error(
      "OPENROUTER_API_KEY is not set. Add it to .env (https://openrouter.ai/keys), or set MOCK_LLM=1 to run without a key.",
    );
  }

  const body = JSON.stringify({
    model: process.env.OPENROUTER_MODEL || DEFAULT_MODEL,
    messages,
    temperature: opts.temperature ?? 0.4,
    max_tokens: opts.maxTokens ?? 1400,
    // Summarizing and answering from supplied text needs no reasoning pass, and
    // reasoning tokens eat the completion budget — a truncated reply is
    // invalid JSON.
    reasoning: { effort: "none" },
  });

  let lastError: Error | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1500 * attempt));
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "X-Title": "Naija Brief",
        },
        body,
        signal: AbortSignal.timeout(120_000),
      });

      if (!res.ok) {
        const detail = (await res.text().catch(() => "")).slice(0, 500);
        const err = new Error(`OpenRouter ${res.status}: ${detail}`);
        // A bad key or a bad request won't get better on a second try.
        if (!RETRYABLE.has(res.status)) throw Object.assign(err, { fatal: true });
        throw err;
      }

      // Parsed inside the try so a truncated 200 body retries like any other
      // transient failure.
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error(
          `OpenRouter returned no content: ${JSON.stringify(data).slice(0, 300)}`,
        );
      }
      return content;
    } catch (err) {
      const e = err as Error & { fatal?: boolean };
      if (e.fatal) throw e;
      lastError = new Error(`OpenRouter request failed: ${e.message}`);
    }
  }
  throw lastError ?? new Error("OpenRouter request failed");
}

/** Models sometimes wrap JSON in prose or code fences; dig the object out. */
export function parseJson<T = unknown>(text: string): T {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
    throw new Error(`Could not parse model reply as JSON: ${text.slice(0, 200)}`);
  }
}
