"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BriefAudio } from "./types";

/** "brief" plays on through to the sign-off; "single" stops after one story. */
export type PlayMode = "brief" | "single";

export interface Span {
  id: string;
  start: number;
  end: number;
}

export interface StopEvent {
  /** true when playback reached the end of what was asked for. */
  finished: boolean;
  mode: PlayMode;
  /** The segment playback stopped in. */
  id: string | undefined;
}

export interface AudioPlayer {
  isPlaying: boolean;
  started: boolean;
  unavailable: boolean;
  mode: PlayMode;
  currentTime: number;
  /** The segment being played: "intro", a story id, or "outro". */
  currentId: string | undefined;
  /** Where the brief ends: the end of the sign-off. */
  briefEnd: number;
  span: (id: string) => Span | undefined;
  playFrom: (id: string, mode: PlayMode) => void;
  resume: () => void;
  pause: () => void;
}

/** Turn markers (start times) into spans (start and end). */
export function toSpans(recording: BriefAudio | null): Span[] {
  const markers = recording?.markers ?? [];
  return markers.map((m, i) => ({
    id: m.id,
    start: m.startSec,
    end: markers[i + 1]?.startSec ?? recording?.durationSec ?? m.startSec,
  }));
}

/** The span playing at a given time. */
export function spanAt(spans: Span[], time: number): Span | undefined {
  let current = spans[0];
  for (const s of spans) if (time >= s.start - 0.05) current = s;
  return current;
}

export function useAudioPlayer(
  recording: BriefAudio | null,
  onStop: (event: StopEvent) => void,
): AudioPlayer {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const [mode, setMode] = useState<PlayMode>("brief");

  const spans = useMemo(() => toSpans(recording), [recording]);
  const briefEnd = spans.find((s) => s.id === "outro")?.end ?? recording?.durationSec ?? 0;

  // The audio element's listeners outlive any one render, so they read the
  // latest values through refs.
  const live = useRef({ spans, onStop, mode, end: null as number | null, finished: false });
  useEffect(() => {
    live.current.spans = spans;
    live.current.onStop = onStop;
  });

  // One audio element per recording. The URL is the recording's identity: it
  // changes only when the edition is re-voiced.
  const url = recording?.url;
  useEffect(() => {
    if (!url) return;
    const audio = new Audio(url);
    audio.preload = "metadata";
    audioRef.current = audio;

    const on = (event: string, handler: () => void) => {
      audio.addEventListener(event, handler);
      return () => audio.removeEventListener(event, handler);
    };
    const off = [
      on("timeupdate", () => {
        setCurrentTime(audio.currentTime);
        const { end } = live.current;
        // Stop at the end of what was asked for: the sign-off, or one story.
        // The recording has a pause between segments, so this lands in silence.
        if (end !== null && audio.currentTime >= end - 0.02 && !audio.paused) {
          live.current.finished = true;
          audio.pause();
        }
      }),
      on("play", () => {
        setIsPlaying(true);
        setStarted(true);
      }),
      on("pause", () => {
        setIsPlaying(false);
        const { finished, mode: m, spans: s } = live.current;
        live.current.finished = false;
        live.current.onStop({ finished, mode: m, id: spanAt(s, audio.currentTime - 0.1)?.id });
      }),
      on("error", () => setUnavailable(true)),
    ];
    return () => {
      // Leaving the page: stop playback and let go of the element.
      off.forEach((remove) => remove());
      audio.pause();
      audioRef.current = null;
    };
  }, [url]);

  const resume = useCallback(() => {
    void audioRef.current?.play().catch(() => setUnavailable(true));
  }, []);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const playFrom = useCallback(
    (id: string, next: PlayMode) => {
      const audio = audioRef.current;
      const target = spans.find((s) => s.id === id);
      if (!audio || !target) return;
      live.current.mode = next;
      live.current.end = next === "brief" ? briefEnd : target.end;
      live.current.finished = false;
      setMode(next);
      audio.currentTime = target.start;
      setCurrentTime(target.start);
      resume();
    },
    [spans, briefEnd, resume],
  );

  const currentId = useMemo(() => spanAt(spans, currentTime)?.id, [spans, currentTime]);
  const span = useCallback((id: string) => spans.find((s) => s.id === id), [spans]);

  return {
    isPlaying,
    started,
    unavailable,
    mode,
    currentTime,
    currentId,
    briefEnd,
    span,
    playFrom,
    resume,
    pause,
  };
}
