"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BriefAudio } from "./types";

export interface AudioPlayer {
  isPlaying: boolean;
  started: boolean;
  currentTime: number;
  duration: number;
  unavailable: boolean;
  currentMarkerId: string | undefined;
  toggle: () => void;
  play: () => void;
  pause: () => void;
  seekTo: (sec: number) => void;
  seekToMarker: (id: string) => void;
  nudge: (delta: number) => void;
}

export function useAudioPlayer(recording: BriefAudio | null): AudioPlayer {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(recording?.durationSec ?? 0);
  const [unavailable, setUnavailable] = useState(false);

  // One audio element per recording, wired to React state. The URL is the
  // recording's identity: it changes only when the edition is re-voiced.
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
    const onDuration = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration);
    };
    const off = [
      on("timeupdate", () => setCurrentTime(audio.currentTime)),
      on("loadedmetadata", onDuration),
      on("durationchange", onDuration),
      on("play", () => {
        setIsPlaying(true);
        setStarted(true);
      }),
      on("pause", () => setIsPlaying(false)),
      on("ended", () => setIsPlaying(false)),
      on("error", () => setUnavailable(true)),
    ];
    return () => {
      // Leaving the page: stop playback and let go of the element.
      audio.pause();
      off.forEach((remove) => remove());
      audioRef.current = null;
    };
  }, [url]);

  const play = useCallback(() => {
    void audioRef.current?.play().catch(() => setUnavailable(true));
  }, []);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) play();
    else audio.pause();
  }, [play]);

  const seekTo = useCallback((sec: number) => {
    if (audioRef.current) audioRef.current.currentTime = Math.max(0, sec);
  }, []);

  const seekToMarker = useCallback(
    (id: string) => {
      const marker = recording?.markers.find((m) => m.id === id);
      if (!marker || !audioRef.current) return;
      audioRef.current.currentTime = marker.startSec;
      play();
    },
    [recording, play],
  );

  const nudge = useCallback((delta: number) => {
    const audio = audioRef.current;
    if (audio) audio.currentTime = Math.max(0, audio.currentTime + delta);
  }, []);

  const currentMarkerId = useMemo(() => {
    const markers = recording?.markers ?? [];
    let current = markers[0]?.id;
    for (const m of markers) {
      if (currentTime >= m.startSec - 0.3) current = m.id;
    }
    return current;
  }, [recording, currentTime]);

  return {
    isPlaying,
    started,
    currentTime,
    duration,
    unavailable,
    currentMarkerId,
    toggle,
    play,
    pause,
    seekTo,
    seekToMarker,
    nudge,
  };
}
