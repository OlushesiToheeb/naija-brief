import Parser from "rss-parser";
import { stripHtml } from "../lib/article";
import {
  MAX_ITEMS_PER_SECTION,
  MAX_STORY_AGE_HOURS,
  SECTIONS,
  type FeedSource,
  type SectionConfig,
} from "./sections";

export interface RawStory {
  title: string;
  link: string;
  source: string;
  publishedAt: string | null;
  content: string;
}

export interface FetchedSection extends SectionConfig {
  stories: RawStory[];
}

type FeedItem = Parser.Item & { contentEncoded?: string };

const parser = new Parser<object, FeedItem>({
  customFields: { item: [["content:encoded", "contentEncoded"]] },
});

function toStory(item: FeedItem, source: string): RawStory {
  const html = (item.contentEncoded || item.content || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ");
  return {
    title: (item.title || "").trim(),
    link: item.link || "",
    source,
    publishedAt: item.isoDate || null,
    content: stripHtml(html).slice(0, 2500),
  };
}

async function fetchFeed(feed: FeedSource): Promise<RawStory[]> {
  // fetch, not the parser's own downloader: on a timeout that one leaves its
  // socket open, and an open socket keeps the finished script from exiting.
  const res = await fetch(feed.url, {
    signal: AbortSignal.timeout(20_000),
    headers: {
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) NaijaBrief/2.0",
      Accept: "application/rss+xml, application/xml, text/xml, */*",
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const parsed = await parser.parseString(await res.text());
  return (parsed.items || []).slice(0, 12).map((i) => toStory(i, feed.source));
}

/** Newest first, no stale stories, no repeated headlines, capped per section. */
export function selectStories(items: RawStory[], now = Date.now()): RawStory[] {
  const cutoff = now - MAX_STORY_AGE_HOURS * 3600 * 1000;
  const seen = new Set<string>();
  return items
    .filter((s) => s.title)
    .filter((s) => !s.publishedAt || new Date(s.publishedAt).getTime() >= cutoff)
    .sort(
      (a, b) =>
        new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime(),
    )
    .filter((s) => {
      const key = s.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_ITEMS_PER_SECTION);
}

/**
 * Fetch every configured feed. One feed failing doesn't sink the brief; it is
 * recorded so the page can say which sources were missing.
 */
export async function fetchAllSections(
  fetcher: (feed: FeedSource) => Promise<RawStory[]> = fetchFeed,
): Promise<{
  sections: FetchedSection[];
  failures: { source: string; error: string }[];
}> {
  const failures: { source: string; error: string }[] = [];

  const sections = await Promise.all(
    SECTIONS.map(async (section): Promise<FetchedSection> => {
      const results = await Promise.allSettled(section.feeds.map(fetcher));
      const items: RawStory[] = [];
      results.forEach((result, i) => {
        if (result.status === "fulfilled") {
          items.push(...result.value);
          return;
        }
        const error = String(result.reason?.message ?? result.reason);
        failures.push({ source: section.feeds[i].source, error });
      });
      return { ...section, stories: selectStories(items) };
    }),
  );

  return { sections, failures };
}
