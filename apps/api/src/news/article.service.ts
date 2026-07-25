import { Injectable, Logger } from "@nestjs/common";
import { decodeEntities } from "./html";

/** Non-content structural blocks we drop before pulling paragraph text. */
const BLOCK_TAGS = ["script", "style", "noscript", "nav", "header", "footer", "aside"];

const FETCH_TIMEOUT_MS = 6_000;
const MAX_BODY_BYTES = 600_000; // ~600KB cap on the raw HTML we read.
const MAX_TEXT_CHARS = 8_000; // Cap on the clean text we hand to the LLM.
const MIN_TEXT_CHARS = 200; // Below this the extraction is treated as a miss.

// A "tell me more" conversation asks several questions about ONE story, and
// every turn re-grounds in the same article — so without this the same page is
// downloaded and re-parsed on each turn, adding its timeout to every reply.
const CACHE_TTL_MS = 10 * 60_000;
const MISS_TTL_MS = 30_000; // Retry sooner after a failure — it's often transient.
const CACHE_MAX_ENTRIES = 50;

@Injectable()
export class ArticleService {
  private readonly logger = new Logger(ArticleService.name);

  // Bounded so a long-running server can't accumulate articles. Entries hold
  // the already-truncated text, never the raw HTML body.
  private readonly cache = new Map<
    string,
    { text: string | null; expires: number }
  >();

  private stripHtml(html = ""): string {
    const text = html.replace(/<[^>]+>/g, " ");
    return decodeEntities(text).replace(/\s+/g, " ").trim();
  }

  /**
   * Fetches a web article and returns its main body text, or null. Never throws:
   * any network, protocol, content-type, or parsing problem yields null so the
   * caller can quietly fall back to the RSS summary.
   *
   * Results are memoized briefly (see CACHE_TTL_MS) because callers re-ask about
   * the same story across a conversation. A single always-on instance makes an
   * in-process map the right depth here — no shared cache needed.
   */
  async fetchArticleText(url: string): Promise<string | null> {
    const now = Date.now();
    const hit = this.cache.get(url);
    if (hit && hit.expires > now) return hit.text;

    const text = await this.fetchUncached(url);
    this.remember(url, text, now);
    return text;
  }

  /** Insert, evicting the oldest entry once the cache is full. */
  private remember(url: string, text: string | null, now: number): void {
    this.cache.delete(url);
    if (this.cache.size >= CACHE_MAX_ENTRIES) {
      // Map iterates in insertion order, so the first key is the oldest.
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(url, {
      text,
      expires: now + (text ? CACHE_TTL_MS : MISS_TTL_MS),
    });
  }

  private async fetchUncached(url: string): Promise<string | null> {
    try {
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        return null;
      }
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return null;
      }

      const res = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 NaijaBrief/1.0",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
      });

      if (!res.ok) return null;

      const contentType = res.headers.get("content-type") || "";
      if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) return null;

      const html = await this.readCapped(res);
      if (!html) return null;

      const text = this.extractArticle(html);
      if (!text || text.length < MIN_TEXT_CHARS) return null;
      return text.slice(0, MAX_TEXT_CHARS);
    } catch (err) {
      this.logger.debug(
        `fetchArticleText(${url}) failed: ${(err as Error)?.message ?? err}`,
      );
      return null;
    }
  }

  /** Reads the response body but stops once ~MAX_BODY_BYTES have arrived. */
  private async readCapped(res: Response): Promise<string> {
    const body = res.body;
    if (!body) {
      const full = await res.text();
      return full.slice(0, MAX_BODY_BYTES);
    }

    const reader = body.getReader();
    const decoder = new TextDecoder();
    let out = "";
    let bytes = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        out += decoder.decode(value, { stream: true });
        if (bytes >= MAX_BODY_BYTES) break;
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    out += decoder.decode();
    return out;
  }

  /**
   * Pulls the main article text out of a full HTML page: drop non-content
   * blocks, collect <p> inner text, then strip/decode/collapse what's left.
   */
  private extractArticle(html: string): string {
    let cleaned = html;
    for (const tag of BLOCK_TAGS) {
      cleaned = cleaned.replace(
        new RegExp(`<${tag}[\\s\\S]*?<\\/${tag}>`, "gi"),
        " ",
      );
    }

    const paragraphs: string[] = [];
    const pRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
    let match: RegExpExecArray | null;
    while ((match = pRegex.exec(cleaned)) !== null) {
      const paragraph = this.stripHtml(match[1]);
      if (paragraph) paragraphs.push(paragraph);
    }

    const joined =
      paragraphs.length > 0 ? paragraphs.join("\n\n") : this.stripHtml(cleaned);
    return joined.trim();
  }
}
