import { decodeEntities } from "./html";

/** Non-content structural blocks dropped before pulling paragraph text. */
const BLOCK_TAGS = ["script", "style", "noscript", "nav", "header", "footer", "aside"];

const FETCH_TIMEOUT_MS = 6_000;
const MAX_HTML_CHARS = 600_000;
const MAX_TEXT_CHARS = 8_000; // Cap on the clean text handed to the model.
const MIN_TEXT_CHARS = 200; // Below this the extraction is treated as a miss.

export function stripHtml(html = ""): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

/**
 * Fetch a web article and return its main body text, or null. Never throws:
 * any network, protocol, content-type or parsing problem yields null, so the
 * caller can fall back to the text saved with the brief.
 */
export async function fetchArticleText(url: string): Promise<string | null> {
  try {
    const { protocol } = new URL(url);
    if (protocol !== "http:" && protocol !== "https:") return null;

    const res = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 NaijaBrief/2.0",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    if (!res.ok) return null;
    if (!/text\/html|application\/xhtml\+xml/i.test(res.headers.get("content-type") || "")) {
      return null;
    }

    const text = extractArticle((await res.text()).slice(0, MAX_HTML_CHARS));
    return text.length < MIN_TEXT_CHARS ? null : text.slice(0, MAX_TEXT_CHARS);
  } catch {
    return null;
  }
}

/**
 * Pull the main text out of a full HTML page: drop non-content blocks, collect
 * the text of each <p>, and fall back to the whole page if there are none.
 */
export function extractArticle(html: string): string {
  let cleaned = html;
  for (const tag of BLOCK_TAGS) {
    cleaned = cleaned.replace(new RegExp(`<${tag}[\\s\\S]*?<\\/${tag}>`, "gi"), " ");
  }
  const paragraphs = [...cleaned.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => stripHtml(m[1]))
    .filter(Boolean);
  return (paragraphs.length ? paragraphs.join("\n\n") : stripHtml(cleaned)).trim();
}
