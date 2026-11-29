import type { BriefSection, BriefStory } from "./types";

const words = (headline: string) =>
  new Set(headline.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);

/** Two headlines about the same news: same link, or mostly the same words. */
function sameNews(a: BriefStory, b: BriefStory): boolean {
  if (a.link && a.link === b.link) return true;
  const wa = words(a.headline);
  const wb = words(b.headline);
  const shared = [...wa].filter((w) => wb.has(w)).length;
  return shared >= 3 && shared / (wa.size + wb.size - shared) >= 0.3;
}

/**
 * The day at a glance: one story from each section, in running order. Each
 * section lists its most important story first, so that is the pick — unless
 * an earlier section already led with the same news (business and markets
 * often do), in which case the section's next story stands in.
 */
export function topStories<S extends BriefStory>(
  sections: (Omit<BriefSection, "stories"> & { stories: S[] })[],
  count: number,
): { section: Omit<BriefSection, "stories">; story: S }[] {
  const picked: { section: Omit<BriefSection, "stories">; story: S }[] = [];
  for (const section of sections) {
    if (picked.length === count) break;
    const story = section.stories.find((s) => !picked.some((p) => sameNews(p.story, s)));
    if (story) picked.push({ section, story });
  }
  return picked;
}
