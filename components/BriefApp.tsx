"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { todayKey } from "../lib/dates";
import { fmtLength, fmtTime, lagosTime } from "../lib/format";
import type { Brief, BriefStory } from "../lib/types";
import { useAudioPlayer, type StopEvent } from "../lib/useAudioPlayer";
import { PlayerBar } from "./PlayerBar";
import { StoryPage } from "./StoryPage";
import { VoiceAsk } from "./VoiceAsk";
import { BackIcon } from "./icons";

interface Item {
  story: BriefStory;
  section: string;
}

/** What the browser's back button should return to. */
interface Screen {
  browsing: boolean;
  story: string | null;
}

export function BriefApp({ brief }: { brief: Brief }) {
  const { items, top } = useMemo(() => {
    const items = new Map<string, Item>();
    for (const s of brief.sections) {
      for (const story of s.stories) items.set(story.id, { story, section: s.title });
    }
    const top = brief.top.flatMap((id) => items.get(id) ?? []);
    return { items, top };
  }, [brief]);
  const count = top.length;

  // Which card is up: 0 to count-1 is a story, and `count` means "caught up".
  const [index, setIndex] = useState(0);
  const [screen, setScreen] = useState<Screen>({ browsing: false, story: null });
  const [asking, setAsking] = useState<{ resume: boolean } | null>(null);

  // The intro belongs with the first card and the sign-off with the last.
  const cardFor = useCallback(
    (segment: string | undefined) =>
      segment === "outro" ? count - 1 : Math.max(0, top.findIndex((t) => t.story.id === segment)),
    [top, count],
  );

  // When the brief stops, leave the screen where the voice was. When it
  // finishes, move on to "caught up".
  const onStop = useCallback(
    (e: StopEvent) => {
      if (e.mode === "brief") setIndex(e.finished ? count : cardFor(e.id));
    },
    [count, cardFor],
  );
  const player = useAudioPlayer(brief.audio, onStop);
  const hasAudio = Boolean(brief.audio) && !player.unavailable;

  // While the brief plays, the screen follows the voice: put the phone down
  // and the cards change on their own.
  const briefPlaying = player.isPlaying && player.mode === "brief";
  const shown = briefPlaying ? cardFor(player.currentId) : index;
  const caughtUp = shown >= count;
  const open = screen.story ? items.get(screen.story) : undefined;

  const go = (to: number) => {
    // While playing, the furthest forward is the last story: the voice ends
    // the brief, not a tap.
    const next = Math.max(0, Math.min(to, briefPlaying ? count - 1 : count));
    setIndex(next);
    if (briefPlaying) player.playFrom(top[next].story.id, "brief");
  };

  // ── Screens and the back button ──────────────────────────────────────────
  // Opening a story or the full list adds a history entry, so the phone's
  // back button closes it instead of leaving the app.
  const show = (next: Screen) => {
    history.pushState(next, "");
    setScreen(next);
  };
  useEffect(() => {
    const onPop = (e: PopStateEvent) =>
      setScreen((e.state as Screen | null) ?? { browsing: false, story: null });
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // ── The play button ──────────────────────────────────────────────────────
  const toggleBrief = () => {
    if (player.isPlaying) return player.pause();
    if (caughtUp) return player.playFrom("intro", "brief");
    // Paused part-way through this card: carry on from the same word.
    const pausedHere =
      player.started && player.mode === "brief" && cardFor(player.currentId) === shown;
    if (pausedHere && player.currentTime < player.briefEnd - 0.5) return player.resume();
    player.playFrom(!player.started && shown === 0 ? "intro" : top[shown].story.id, "brief");
  };

  const openSpan = open ? player.span(open.story.id) : undefined;
  const playingOpen = Boolean(open) && player.isPlaying && player.currentId === open?.story.id;
  const toggleStory = () => {
    if (!open) return;
    if (playingOpen) player.pause();
    else player.playFrom(open.story.id, "single");
  };

  const startAsking = () => {
    setAsking({ resume: player.isPlaying });
    player.pause();
  };
  const stopAsking = () => {
    if (asking?.resume) player.resume();
    setAsking(null);
  };
  const askAbout = open ?? (caughtUp ? undefined : top[shown]);

  // ── Keys, taps and swipes ────────────────────────────────────────────────
  const onCards = !open && !screen.browsing && !caughtUp;
  useEffect(() => {
    if (!onCards) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") go(shown + 1);
      if (e.key === "ArrowLeft") go(shown - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const touchX = useRef<number | null>(null);
  const onCardClick = (e: React.MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest("button, a")) return;
    const box = e.currentTarget.getBoundingClientRect();
    // The right two-thirds goes on, the left third goes back.
    go(shown + (e.clientX - box.left > box.width * 0.34 ? 1 : -1));
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) > 48) {
      e.preventDefault(); // a swipe, not a tap: don't also fire the click
      go(shown + (dx < 0 ? 1 : -1));
    }
  };

  // ── Lock-screen controls ─────────────────────────────────────────────────
  const nowPlaying = items.get(player.currentId ?? "")?.story.headline ?? "Today's brief";
  useEffect(() => {
    if (!("mediaSession" in navigator) || !brief.audio) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: nowPlaying,
      artist: "Naija Brief",
      album: brief.dateLabel,
      artwork: [{ src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }],
    });
  }, [nowPlaying, brief]);
  useEffect(() => {
    if (!("mediaSession" in navigator) || !brief.audio) return;
    const set = (action: MediaSessionAction, handler: (() => void) | null) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // This browser doesn't offer that button.
      }
    };
    set("play", () => player.resume());
    set("pause", () => player.pause());
    set("nexttrack", briefPlaying ? () => go(shown + 1) : null);
    set("previoustrack", briefPlaying ? () => go(shown - 1) : null);
  });

  // ── What the player bar says ─────────────────────────────────────────────
  const bar = !hasAudio
    ? {
        title: player.unavailable ? "The audio couldn't be played" : "The audio isn't ready yet",
        detail: player.unavailable ? "Everything is still here to read" : "Refresh in a few minutes",
        disabled: true,
        playing: false,
        onToggle: toggleBrief,
        progress: undefined,
      }
    : open
      ? {
          title: playingOpen ? "Playing this story" : "Listen to this story",
          detail: openSpan ? fmtLength(openSpan.end - openSpan.start) : "",
          disabled: !openSpan,
          playing: playingOpen,
          onToggle: toggleStory,
          progress:
            playingOpen && openSpan
              ? (player.currentTime - openSpan.start) / (openSpan.end - openSpan.start)
              : undefined,
        }
      : {
          title: briefPlaying
            ? player.currentId === "intro"
              ? "Good morning"
              : player.currentId === "outro"
                ? "Signing off"
                : `Story ${shown + 1} of ${count}`
            : player.isPlaying
              ? "Playing a story"
              : caughtUp
                ? "Play the brief again"
                : player.started
                  ? "Keep listening"
                  : "Play today's brief",
          detail: briefPlaying
            ? `${fmtTime(player.currentTime)} of ${fmtTime(player.briefEnd)}`
            : `${count} stories, ${fmtLength(player.briefEnd)}`,
          disabled: false,
          playing: player.isPlaying,
          onToggle: toggleBrief,
          progress: briefPlaying ? player.currentTime / player.briefEnd : undefined,
        };

  const notToday = brief.date !== todayKey();

  return (
    <>
      {screen.browsing || caughtUp ? (
        <StoryList
          brief={brief}
          caughtUp={!screen.browsing}
          count={count}
          onOpen={(id) => show({ browsing: screen.browsing, story: id })}
          onBack={() => history.back()}
          onAgain={() => setIndex(0)}
        />
      ) : (
        <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-28">
          <header className="pt-4">
            <div className="flex gap-1" aria-hidden="true">
              {top.map((t, i) => (
                <span
                  key={t.story.id}
                  className={`h-[3px] flex-1 rounded-full ${i <= shown ? "bg-ink" : "bg-line"}`}
                />
              ))}
            </div>
            <div className="mt-1 flex items-center justify-between">
              <p className="font-semibold">
                Naija Brief
                {notToday && <span className="ml-2 font-normal text-moss">{brief.dateLabel}</span>}
              </p>
              <button
                onClick={() => show({ browsing: true, story: null })}
                className="-mr-2 min-h-11 px-2 text-[0.9375rem] font-semibold text-leaf"
              >
                All stories
              </button>
            </div>
          </header>

          <main
            className="flex flex-1 cursor-pointer flex-col justify-center py-6"
            onClick={onCardClick}
            onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
            onTouchEnd={onTouchEnd}
          >
            <p className="text-[0.8125rem]">
              <span className="font-semibold text-leaf">{top[shown].section}</span>
              <span className="ml-2 text-moss">
                {shown + 1} of {count}
              </span>
            </p>
            <h1 className="mt-3 text-[2rem] font-bold leading-[1.1] tracking-tight">
              {top[shown].story.headline}
            </h1>
            <p className="mt-4 text-[1.0625rem] leading-relaxed text-ink/80">
              {top[shown].story.summary}
            </p>
            <div className="mt-7 flex gap-3">
              <button
                onClick={() => show({ browsing: false, story: top[shown].story.id })}
                className="min-h-12 flex-1 rounded-2xl bg-ink font-semibold text-white"
              >
                Full story
              </button>
              <button
                onClick={startAsking}
                className="min-h-12 flex-1 rounded-2xl bg-paper font-semibold"
              >
                Ask
              </button>
            </div>
          </main>

          <nav className="flex justify-between text-[0.9375rem] font-semibold text-moss">
            <button
              onClick={() => go(shown - 1)}
              disabled={shown === 0}
              className="-ml-2 min-h-11 px-2 disabled:invisible"
            >
              Back
            </button>
            <button onClick={() => go(shown + 1)} className="-mr-2 min-h-11 px-2 text-ink">
              {shown === count - 1 ? "Finish" : "Next"}
            </button>
          </nav>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-20 overflow-y-auto bg-paper">
          <StoryPage
            story={open.story}
            sectionTitle={open.section}
            date={brief.date}
            onBack={() => history.back()}
          />
        </div>
      )}

      {!asking && <PlayerBar {...bar} onAsk={startAsking} />}

      {asking && (
        <VoiceAsk
          date={brief.date}
          storyId={askAbout?.story.id}
          about={askAbout?.story.headline ?? "today's brief"}
          onClose={stopAsking}
        />
      )}
    </>
  );
}

/** Every story by section: the "caught up" screen, and "All stories". */
function StoryList({
  brief,
  caughtUp,
  count,
  onOpen,
  onBack,
  onAgain,
}: {
  brief: Brief;
  caughtUp: boolean;
  count: number;
  onOpen: (id: string) => void;
  onBack: () => void;
  onAgain: () => void;
}) {
  // After the brief, offer what it left out. From "All stories", offer it all.
  const sections = brief.sections
    .map((s) => ({
      ...s,
      stories: caughtUp ? s.stories.filter((st) => !brief.top.includes(st.id)) : s.stories,
    }))
    .filter((s) => s.stories.length);

  const missing = [
    brief.sourcesFailed.length &&
      `Couldn't reach ${brief.sourcesFailed.map((f) => f.source).join(", ")}.`,
    brief.sectionsFailed.length &&
      `Couldn't write ${brief.sectionsFailed.map((f) => f.section).join(", ")}.`,
  ].filter(Boolean);

  return (
    <div className="mx-auto min-h-dvh max-w-md px-6 pb-32 pt-4">
      {caughtUp ? (
        <header className="pt-10">
          <h1 className="text-[2rem] font-bold leading-[1.1] tracking-tight">You&apos;re caught up</h1>
          <p className="mt-3 text-[1.0625rem] leading-relaxed text-ink/80">
            That was today&apos;s {count}. The next brief arrives at 6am.
          </p>
          <button
            onClick={onAgain}
            className="mt-5 min-h-12 rounded-2xl bg-paper px-5 font-semibold"
          >
            Go through them again
          </button>
          {sections.length > 0 && <h2 className="mt-10 text-lg font-bold">More from today</h2>}
        </header>
      ) : (
        <header>
          <button
            onClick={onBack}
            className="-ml-2 flex min-h-11 items-center gap-1 pr-3 text-[0.9375rem] text-moss"
          >
            <BackIcon />
            The brief
          </button>
          <h1 className="mt-3 text-[1.625rem] font-bold tracking-tight">Today&apos;s stories</h1>
        </header>
      )}

      {sections.map((s) => (
        <section key={s.id} className="mt-6">
          <h3 className="text-[0.8125rem] font-semibold text-leaf">{s.title}</h3>
          {s.stories.map((story) => (
            <button
              key={story.id}
              onClick={() => onOpen(story.id)}
              className="block w-full border-b border-line py-3.5 text-left"
            >
              <span className="block font-semibold leading-snug">{story.headline}</span>
              <span className="mt-1 line-clamp-2 text-[0.875rem] leading-snug text-moss">
                {story.summary}
              </span>
            </button>
          ))}
        </section>
      ))}

      <footer className="mt-10 text-[0.8125rem] leading-relaxed text-moss">
        Written at {lagosTime(brief.generatedAt)} Lagos time.{" "}
        {missing.length ? missing.join(" ") : "Every source was reached."}
      </footer>
    </div>
  );
}
