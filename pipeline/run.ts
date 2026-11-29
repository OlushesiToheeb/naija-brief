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

import { formatDateLabel, todayKey } from "../lib/dates";
import { loadBrief, prune, saveAudio, saveBrief } from "../lib/store";
import type { StoredBrief, StoredSection } from "../lib/types";
import { fetchAllSections } from "./news";
import { summarizeSection, writeIntroOutro } from "./summarize";
import { record } from "./tts";

const KEEP_DAYS = 30;

const log = (msg: string) => console.log(`[brief] ${msg}`);

async function writeBrief(date: string): Promise<StoredBrief> {
  const dateLabel = formatDateLabel();

  log("Fetching headlines from Nigerian and world feeds");
  const { sections: fetched, failures } = await fetchAllSections();
  const total = fetched.reduce((n, s) => n + s.stories.length, 0);
  if (total === 0) throw new Error("No stories could be fetched from any feed.");

  log(`Summarizing ${total} stories across ${fetched.length} sections`);
  const sectionsFailed: { section: string; error: string }[] = [];
  const summarized: StoredSection[] = await Promise.all(
    fetched.map(async (section) => {
      try {
        return await summarizeSection(section);
      } catch (err) {
        // One section failing shouldn't sink the others.
        const error = err instanceof Error ? err.message : String(err);
        log(`section "${section.id}" failed: ${error}`);
        sectionsFailed.push({ section: section.title, error });
        return { id: section.id, title: section.title, script: "", stories: [] };
      }
    }),
  );

  const sections = summarized.filter((s) => s.stories.length || s.script);
  if (sections.length === 0) {
    throw new Error("Every section failed to summarize. Check the OpenRouter key and model.");
  }

  log("Writing the intro and sign-off");
  const { intro, outro } = await writeIntroOutro(dateLabel, sections).catch((err) => {
    log(`intro/outro failed: ${err instanceof Error ? err.message : err}`);
    return {
      intro: `Good morning. It's ${dateLabel}. Here is your Naija Brief.`,
      outro: "That's your briefing. Have a great day.",
    };
  });

  return {
    date,
    dateLabel,
    generatedAt: new Date().toISOString(),
    intro,
    outro,
    sections,
    audio: null,
    sourcesFailed: failures,
    sectionsFailed,
  };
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

  const { mp3, durationSec, markers } = await record(
    [
      { id: "intro", text: brief.intro },
      ...brief.sections.map((s) => ({ id: s.id, text: s.script })),
      { id: "outro", text: brief.outro },
    ],
    log,
  );
  const url = await saveAudio(date, mp3);
  await saveBrief({ ...brief, audio: { url, durationSec, markers } });
  log(`Audio saved: ${(mp3.length / 1e6).toFixed(1)} MB, ${durationSec}s`);

  const removed = await prune(KEEP_DAYS, { date, audioUrl: url });
  if (removed) log(`Removed ${removed} old file(s)`);
}

// Load .env for local runs; in CI the variables come from the environment.
try {
  process.loadEnvFile();
} catch {
  // No .env file — fine.
}

// Exit explicitly: a feed that timed out can leave its socket open, and that
// alone would keep the finished script running until the CI job is killed.
main().then(
  () => process.exit(0),
  (err) => {
    console.error(`[brief] FAILED: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  },
);
