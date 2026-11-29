// The shapes shared by the morning script, the server and the browser.

export interface BriefStory {
  id: string;
  headline: string;
  summary: string;
  source: string;
  link: string;
  publishedAt: string | null;
}

export interface BriefSection {
  /** Section key — "politics", "tech", "business", "markets", "sports", "world". */
  id: string;
  title: string;
  /** Spoken-word script for this section. */
  script: string;
  stories: BriefStory[];
}

export interface AudioMarker {
  /** Segment id: "intro", a section id, or "outro". */
  id: string;
  startSec: number;
}

export interface BriefAudio {
  /** Where the MP3 lives. The file name carries a version, so a re-voiced
   *  brief gets a new URL and no cache can replay the old recording. */
  url: string;
  durationSec: number;
  markers: AudioMarker[];
}

/** What the browser receives. */
export interface Brief {
  date: string; // YYYY-MM-DD (Africa/Lagos)
  dateLabel: string;
  generatedAt: string; // ISO timestamp
  intro: string;
  outro: string;
  sections: BriefSection[];
  /** null until the voice is recorded. */
  audio: BriefAudio | null;
  /** Feeds that could not be fetched, and sections the model failed on. */
  sourcesFailed: { source: string; error: string }[];
  sectionsFailed: { section: string; error: string }[];
}

/**
 * What is saved on disk: the brief plus each story's article text, which
 * grounds the chat. That text is most of the file's size and the page never
 * reads it, so `toWire` drops it before a brief is sent to the browser.
 */
export interface StoredStory extends BriefStory {
  content: string;
}

export interface StoredSection extends Omit<BriefSection, "stories"> {
  stories: StoredStory[];
}

export interface StoredBrief extends Omit<Brief, "sections"> {
  sections: StoredSection[];
}

export function toWire(brief: StoredBrief): Brief {
  return {
    ...brief,
    sections: brief.sections.map((section) => ({
      ...section,
      // An allow-list, so a field added to StoredStory later stays server-side
      // until someone chooses to send it.
      stories: section.stories.map(({ id, headline, summary, source, link, publishedAt }) => ({
        id,
        headline,
        summary,
        source,
        link,
        publishedAt,
      })),
    })),
  };
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * A question about the brief. Set `storyId` to ask about one story, or
 * `segmentId` ("intro", a section id, "outro") to ask about what is playing.
 * The last message is the question; earlier ones are the conversation so far.
 */
export interface AskRequest {
  date: string;
  storyId?: string;
  segmentId?: string;
  messages: ChatMessage[];
}

export interface AskResponse {
  reply: string;
}
