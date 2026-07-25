import type { Brief, BriefSection, BriefStory } from "@naija-brief/shared";

/**
 * The server-side view of a brief.
 *
 * Identical to the client contract except each story also carries `content` —
 * the article text the drill-down chat is grounded in. That text is up to
 * 2500 characters per story and, across ~6 sections, is a large fraction of the
 * brief payload, so it never goes to the browser: it exists only for
 * ChatService. BriefController calls `toWire` on the way out.
 *
 * A StoredBrief is structurally assignable to a Brief (StoredStory extends
 * BriefStory), so internal callers that only need the client fields don't have
 * to care — but they also can't accidentally serve one, because the controller
 * strips it explicitly.
 */
export interface StoredStory extends BriefStory {
  /** Full article text used to ground chat. Server-side only. */
  content: string;
}

export interface StoredSection extends Omit<BriefSection, "stories"> {
  stories: StoredStory[];
}

export interface StoredBrief extends Omit<Brief, "sections"> {
  sections: StoredSection[];
}

/** Drop the server-only fields so a stored brief is safe to send to a client. */
export function toWire(brief: StoredBrief): Brief {
  return {
    ...brief,
    sections: brief.sections.map((section) => ({
      ...section,
      stories: section.stories.map(({ content: _content, ...story }) => story),
    })),
  };
}
