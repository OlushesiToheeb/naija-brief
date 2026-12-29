"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { todayKey } from "../lib/dates";
import { fmtLength, fmtTime, lagosTime } from "../lib/format";
import type { Command } from "../lib/commands";
import { fullId, type Brief, type BriefStory } from "../lib/types";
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

  // What happens when the voice stops is decided further down, once the
  // player exists; the player just needs something stable to call.
  const stopHandler = useRef<(e: StopEvent) => void>(() => {});
  const onStop = useCallback((e: StopEvent) => stopHandler.current(e), []);
  const player = useAudioPlayer(brief.audio, onStop);

  // The card the brief should carry on from after "read more": the story after
  // the one the listener went into. null when they were only reading.
  const returnTo = useRef<number | null>(null);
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
    // A reload keeps the old history entry, and with it whatever story was
    // open. The app starts on the cards, so make the entry say so; otherwise
    // "back" would later reopen that story instead of closing one.
    // Spread the existing state: Next.js keeps its own keys there and reloads
    // the page on "back" if they go missing.
    history.replaceState({ ...history.state, browsing: false, story: null } satisfies Screen, "");
    const onPop = (e: PopStateEvent) =>
      setScreen((e.state as Screen | null) ?? { browsing: false, story: null });
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // ── The play button ──────────────────────────────────────────────────────
  /**
   * Paused part-way through a segment: pressing play must carry on from the
   * same word, never start over. True only while there is something left to
   * hear in that segment.
   */
  const pausedMidway = (mode: "brief" | "single") => {
    if (player.isPlaying || !player.started || player.mode !== mode) return false;
    const segment = player.span(player.currentId ?? "");
    return Boolean(segment) && player.currentTime < segment!.end - 0.3;
  };

  const toggleBrief = () => {
    if (player.isPlaying) return player.pause();
    if (caughtUp) return player.playFrom("intro", "brief");
    // Paused on this card: carry on from the same word.
    if (pausedMidway("brief") && cardFor(player.currentId) === shown) return player.resume();
    player.playFrom(!player.started && shown === 0 ? "intro" : top[shown].story.id, "brief");
  };

  // ── Read more, and back to today ────────────────────────────────────────
  // The top stories have a full-length recording; the others have the short one.
  const voiceFor = (id: string) => (player.span(fullId(id)) ? fullId(id) : id);

  /** Open a story. With `listen`, read it aloud and remember where to return. */
  const readMore = (item: Item, opts: { listen: boolean; card: number | null }) => {
    returnTo.current = opts.listen && opts.card !== null ? opts.card + 1 : null;
    if (screen.story !== item.story.id) show({ browsing: screen.browsing, story: item.story.id });
    if (opts.listen && hasAudio) player.playFrom(voiceFor(item.story.id), "single");
  };

  /** Close the story. If the listener came from the brief, carry on with the next story. */
  const backToToday = () => {
    const next = returnTo.current;
    returnTo.current = null;
    if (screen.story) history.back();
    if (next === null) return player.pause();
    setIndex(Math.min(next, count));
    player.playFrom(next < count ? top[next].story.id : "outro", "brief");
  };

  useEffect(() => {
    stopHandler.current = (e) => {
      // The brief stopped: leave the screen where the voice was, or move on to
      // "caught up" when it has finished.
      if (e.mode === "brief") return setIndex(e.finished ? count : cardFor(e.id));
      // A full story finished and the listener came from the brief: go back
      // and carry on, with no tap needed.
      if (e.finished && returnTo.current !== null) backToToday();
    };
  });

  const openSpan = open ? player.span(voiceFor(open.story.id)) : undefined;
  const playingOpen =
    Boolean(open) &&
    player.isPlaying &&
    (player.currentId === open?.story.id || player.currentId === fullId(open?.story.id ?? ""));
  const pausedInOpen =
    Boolean(open) &&
    pausedMidway("single") &&
    [open!.story.id, fullId(open!.story.id)].includes(player.currentId ?? "");
  const toggleStory = () => {
    if (!open) return;
    if (playingOpen) return player.pause();
    // Paused in this story: carry on from the same word.
    if (pausedInOpen) return player.resume();
    player.playFrom(voiceFor(open.story.id), "single");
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

  /** "Read more on this", "go back to today", "next": steering by voice or text. */
  const runCommand = (command: Command) => {
    const wasPlaying = asking?.resume ?? false;
    setAsking(null);
    const jump = (to: number) => {
      const next = Math.max(0, Math.min(to, count - 1));
      setIndex(next);
      if (wasPlaying) player.playFrom(top[next].story.id, "brief");
    };
    switch (command) {
      case "more":
        if (open) return player.playFrom(voiceFor(open.story.id), "single");
        if (askAbout) readMore(askAbout, { listen: true, card: shown });
        return;
      case "back":
        if (open) return backToToday();
        if (!caughtUp) toggleBrief();
        return;
      case "next":
        return open ? backToToday() : jump(shown + 1);
      case "previous":
        return open ? history.back() : jump(shown - 1);
      case "play":
        return open ? toggleStory() : toggleBrief();
      case "pause":
        return; // opening the panel already paused it
    }
  };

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
          title: playingOpen
            ? "Reading this story"
            : pausedInOpen
              ? "Keep listening"
              : open && player.span(fullId(open.story.id))
              ? "Listen to the full story"
              : "Listen to this story",
          detail: openSpan ? fmtLength(openSpan.end - openSpan.start) : "",
          disabled: !openSpan,
          playing: playingOpen,
          onToggle: toggleStory,
          // The line stays while paused, so it is plain the place is kept.
          progress:
            (playingOpen || pausedInOpen) && openSpan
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
          progress:
            briefPlaying || pausedMidway("brief") ? player.currentTime / player.briefEnd : undefined,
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
        <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-36">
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

          {/* The card is the brief itself: what happened, then the three
              things worth knowing. Enough to understand the story without
              opening it. */}
          <main
            className="flex-1 cursor-pointer pb-4 pt-7"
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
            <h1 className="mt-2.5 text-[1.75rem] font-bold leading-[1.12] tracking-tight">
              {top[shown].story.headline}
            </h1>
            <p className="mt-3.5 text-[1.0625rem] leading-relaxed">{top[shown].story.summary}</p>

            {top[shown].story.points.length > 0 && (
              <ul className="mt-5 space-y-3 border-t border-line pt-5 text-[1rem] leading-snug">
                {top[shown].story.points.map((point, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="mt-[0.5rem] h-1.5 w-1.5 flex-none rounded-full bg-leaf" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            )}

            <p className="mt-5 text-[0.8125rem] text-moss">Reported by {top[shown].story.source}</p>

            <div className="mt-5 flex gap-3">
              <button
                onClick={() => readMore(top[shown], { listen: briefPlaying, card: shown })}
                className="min-h-12 flex-1 rounded-2xl bg-ink font-semibold text-white"
              >
                Read more
              </button>
              <button
                onClick={startAsking}
                className="min-h-12 flex-1 rounded-2xl bg-paper font-semibold"
              >
                Ask
              </button>
            </div>
          </main>

        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-20 overflow-y-auto bg-paper">
          <StoryPage
            story={open.story}
            sectionTitle={open.section}
            date={brief.date}
            onBack={backToToday}
          />
        </div>
      )}

      {!asking && (
        <PlayerBar
          {...bar}
          onAsk={startAsking}
          above={
            onCards && (
              // Back and Next stay within reach however long the card is.
              <nav className="bg-gradient-to-t from-field from-60% to-transparent pt-4">
                <div className="mx-auto flex max-w-md justify-between px-6 text-[0.9375rem] font-semibold text-moss">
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
                </div>
              </nav>
            )
          }
        />
      )}

      {asking && (
        <VoiceAsk
          date={brief.date}
          storyId={askAbout?.story.id}
          about={askAbout?.story.headline ?? "today's brief"}
          onCommand={runCommand}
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
