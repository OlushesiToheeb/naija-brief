// The morning job: fetch the feeds, write the brief, record it, save it, exit.
//
//   npm run brief              make today's brief (or finish one that has no audio)
//   npm run brief -- --force   rewrite today's brief from scratch
//
// The text is saved before the recording starts. If recording fails, run the
// command again: it finds today's text, skips the model, and only records. A
// failed recording never pays for the model twice.
//
// Flags for local work: MOCK_LLM=1 (no model, no key) and SKIP_TTS=1 (no audio).

import { fetchArticleText } from "../lib/article";
import { formatDateLabel, todayKey } from "../lib/dates";
import { loadBrief, prune, saveAudio, saveBrief } from "../lib/store";
import { topStories } from "../lib/top";
import { fullId, type StoredBrief, type StoredSection, type StoredStory } from "../lib/types";
import { fetchAllSections } from "./news";
import { summarizeSection, writeFullStory, writeIntroOutro } from "./summarize";
import { record } from "./tts";

const KEEP_DAYS = 30;
const TOP_COUNT = 5;

const log = (msg: string) => console.log(`[brief] ${msg}`);
const message = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 300);

async function writeBrief(date: string): Promise<StoredBrief> {
  const dateLabel = formatDateLabel();

  log("Fetching headlines from Nigerian and world feeds");
  const { sections: fetched, failures } = await fetchAllSections();
  const total = fetched.reduce((n, s) => n + s.stories.length, 0);
  if (total === 0) throw new Error("No stories could be fetched from any feed.");

  log(`Choosing from ${total} stories across ${fetched.length} sections`);
  const sectionsFailed: { section: string; error: string }[] = [];
  const summarized: StoredSection[] = [];
  // One at a time. OpenRouter reserves credit for every request in flight, so
  // six at once can be refused on a low balance even when each would fit.
  for (const section of fetched) {
    try {
      summarized.push(await summarizeSection(section));
    } catch (err) {
      // One section failing shouldn't sink the others.
      log(`section "${section.id}" failed: ${message(err)}`);
      sectionsFailed.push({ section: section.title, error: message(err) });
    }
  }

  // A brief missing most of its sections is not worth publishing or recording.
  // Stop before saving, so the next run starts again instead of finding
  // "today's brief" already done.
  if (sectionsFailed.length > fetched.length / 2) {
    throw new Error(
      `${sectionsFailed.length} of ${fetched.length} sections failed, so nothing was saved. First error: ${sectionsFailed[0].error}`,
    );
  }
  const sections = summarized.filter((s) => s.stories.length);
  if (sections.length === 0) throw new Error("No section had any news to report.");

  const top = topStories(sections, TOP_COUNT).map((t) => t.story as StoredStory);
  const rest = sections.flatMap((s) => s.stories).filter((s) => !top.includes(s));

  // The full version of every story, top stories first so they are the ones
  // done if the credit runs out. A story whose full version fails keeps its
  // summary; it is not worth losing the brief over.
  const stories = [...top, ...rest];
  log(`Writing ${stories.length} full stories`);
  let written = 0;
  for (const story of stories) {
    try {
      // The feed carries an excerpt. Fetch the article itself when we can.
      const article = await fetchArticleText(story.link);
      if (article && article.length > story.content.length) story.content = article;
      // The top stories also get a script for the voice, so "read more on
      // this" can be heard and not only read.
      const { full, spoken } = await writeFullStory(story, { spoken: top.includes(story) });
      story.full = full;
      if (spoken) story.fullSpoken = spoken;
      written++;
    } catch (err) {
      log(`full story "${story.id}" failed: ${message(err)}`);
    }
  }
  log(`${written} of ${stories.length} full stories written`);

  log("Writing the intro and sign-off");
  const { intro, outro } = await writeIntroOutro(dateLabel, top).catch((err) => {
    log(`intro/outro failed: ${message(err)}`);
    return {
      intro: `Good morning. It's ${dateLabel}. Here is your Naija Brief.`,
      outro: "That's your brief. You're caught up.",
    };
  });

  return {
    date,
    dateLabel,
    generatedAt: new Date().toISOString(),
    intro,
    outro,
    top: top.map((s) => s.id),
    sections,
    audio: null,
    sourcesFailed: failures,
    sectionsFailed,
  };
}

/**
 * The order things are recorded in. The brief is the intro, the top stories
 * and the sign-off. After it come every other story, and then the full-length
 * versions of the top stories, so any of them can be played on its own.
 */
export function recordingOrder(brief: StoredBrief): { id: string; text: string }[] {
  const all = brief.sections.flatMap((s) => s.stories);
  const top = brief.top.flatMap((id) => all.filter((s) => s.id === id));
  const rest = all.filter((s) => !brief.top.includes(s.id));
  const say = (s: StoredStory) => ({ id: s.id, text: s.spoken });
  return [
    { id: "intro", text: brief.intro },
    ...top.map(say),
    { id: "outro", text: brief.outro },
    ...rest.map(say),
    ...top.flatMap((s) => (s.fullSpoken ? [{ id: fullId(s.id), text: s.fullSpoken }] : [])),
  ];
}

async function main(): Promise<void> {
  const force = process.argv.includes("--force");
  const date = todayKey();

  let brief = force ? null : await loadBrief(date);
  if (brief?.audio) {
    log(`Today's brief (${date}) already has audio. Use --force to rewrite it.`);
    return;
  }

  if (brief) {
    log(`Found today's text (${date}) without audio; recording only`);
  } else {
    brief = await writeBrief(date);
    await saveBrief(brief);
    log("Brief text saved");
  }

  if (process.env.SKIP_TTS === "1") {
    log("SKIP_TTS=1, leaving the brief without audio");
    return;
  }

  const { mp3, durationSec, markers } = await record(recordingOrder(brief), log);
  const url = await saveAudio(date, mp3);
  await saveBrief({ ...brief, audio: { url, durationSec, markers } });
  log(`Audio saved: ${(mp3.length / 1e6).toFixed(1)} MB, ${durationSec}s`);

  const removed = await prune(KEEP_DAYS, { date, audioUrl: url });
  if (removed) log(`Removed ${removed} old file(s)`);
}

// Run only when this file is the script, so tests can import from it.
if (process.argv[1]?.endsWith("run.ts")) {
  // Load .env for local runs; in CI the variables come from the environment.
  try {
    process.loadEnvFile();
  } catch {
    // No .env file — fine.
  }

  // Never call process.exit() here. Once the voice model has run, a forced
  // exit crashes its native threads ("mutex lock failed", status 134) and
  // fails the job after the work is done. Set the exit code and let it end.
  main().catch((err) => {
    console.error(`[brief] FAILED: ${message(err)}`);
    process.exitCode = 1;
  });
}
