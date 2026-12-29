// The shapes shared by the morning script, the server and the browser.

/** The full story, written in our own words so nobody has to leave the app. */
export interface FullStory {
  /** "What happened", "Why it matters" and so on. */
  parts: { heading: string; text: string }[];
}

export interface BriefStory {
  id: string;
  /** For the screen: figures and symbols, not spelled-out numbers. */
  headline: string;
  summary: string;
  /**
   * Three short points: the story at a glance. They come with the summary, in
   * the same model call, so a card always has them even when the full story
   * could not be written.
   */
  points: string[];
  source: string;
  link: string;
  publishedAt: string | null;
  /** null when it could not be written; the summary still stands. */
  full: FullStory | null;
}

export interface BriefSection {
  /** Section key — "politics", "tech", "business", "markets", "sports", "world". */
  id: string;
  title: string;
  stories: BriefStory[];
}

export interface AudioMarker {
  /** Segment id: "intro", a story id, or "outro". */
  id: string;
  startSec: number;
}

/** The marker id of a story's full-length recording. */
export const fullId = (storyId: string) => `${storyId}:full`;

export interface BriefAudio {
  /** Where the MP3 lives. The file name carries a version, so a re-voiced
   *  brief gets a new URL and no cache can replay the old recording. */
  url: string;
  durationSec: number;
  /**
   * One marker per segment, in recording order: the intro, the top stories,
   * the sign-off, then every other story. The brief ends at the sign-off;
   * what follows is there so any story can be played on its own.
   */
  markers: AudioMarker[];
}

/** What the browser receives. */
export interface Brief {
  date: string; // YYYY-MM-DD (Africa/Lagos)
  dateLabel: string;
  generatedAt: string; // ISO timestamp
  intro: string;
  outro: string;
  /** Ids of the day's top stories, in the order they are shown and read. */
  top: string[];
  sections: BriefSection[];
  /** null until the voice is recorded. */
  audio: BriefAudio | null;
  /** Feeds that could not be fetched, and sections the model failed on. */
  sourcesFailed: { source: string; error: string }[];
  sectionsFailed: { section: string; error: string }[];
}

/**
 * What is saved on disk: the brief plus, for each story, the words read aloud
 * and the article text that grounds the chat. The page reads neither, so
 * `toWire` leaves them out of what goes to the browser.
 */
export interface StoredStory extends BriefStory {
  /** Read aloud: numbers written out the way they are said. */
  spoken: string;
  /** The full story as a script for the voice. Only the top stories have one. */
  fullSpoken?: string;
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
      stories: section.stories.map(
        ({ id, headline, summary, points, source, link, publishedAt, full }) => ({
          id,
          headline,
          summary,
          points,
          source,
          link,
          publishedAt,
          full,
        }),
      ),
    })),
  };
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * A question about the brief. With `storyId` it is about that story; without,
 * about the day's brief as a whole. The last message is the question; earlier
 * ones are the conversation so far.
 */
export interface AskRequest {
  date: string;
  storyId?: string;
  messages: ChatMessage[];
}

export interface AskResponse {
  reply: string;
}
