import { decodeEntities } from "./html";

/** Non-content structural blocks dropped before pulling paragraph text. */
const BLOCK_TAGS = ["script", "style", "noscript", "nav", "header", "footer", "aside"];

const FETCH_TIMEOUT_MS = 6_000;
const MAX_HTML_CHARS = 600_000;
const MAX_TEXT_CHARS = 8_000; // Cap on the clean text handed to the model.
const MIN_TEXT_CHARS = 200; // Below this the extraction is treated as a miss.

// A tag, allowing ">" inside a quoted attribute value. A plain /<[^>]+>/ stops
// at the first ">", so an attribute like href="a->b" would leak into the text.
const TAG = /<(?:"[^"]*"|'[^']*'|[^'">])*>/g;

// Lines publishers add around the story that are not the story.
const BOILERPLATE = [
  /^kindly share this story:?\s*/i,
  /\s*read more:?\s*https?:\/\/\S*\s*$/i,
  /\s*the post .{0,200} appeared first on .{0,80}\.?\s*$/i,
];
const PROMO = /^(download .{0,40} app|share this|follow us|subscribe to|all rights reserved|copyright)\b/i;

export function stripHtml(html = ""): string {
  let text = decodeEntities(html.replace(/<!--[\s\S]*?-->/g, " ").replace(TAG, " "))
    .replace(/\s+/g, " ")
    .trim();
  for (const pattern of BOILERPLATE) text = text.replace(pattern, "");
  return text.trim();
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
  // Comments first: publishers leave commented-out markup in their pages, and
  // a <p> inside a comment is not part of the article.
  let cleaned = html.replace(/<!--[\s\S]*?-->/g, " ");
  for (const tag of BLOCK_TAGS) {
    cleaned = cleaned.replace(new RegExp(`<${tag}[\\s\\S]*?<\\/${tag}>`, "gi"), " ");
  }
  const paragraphs = [...cleaned.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => stripHtml(m[1]))
    .filter((p) => p && !PROMO.test(p));
  return (paragraphs.length ? paragraphs.join("\n\n") : stripHtml(cleaned)).trim();
}
