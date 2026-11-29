"use client";

import { useState } from "react";
import type { Brief } from "../lib/types";
import { todayKey } from "../lib/dates";
import { lagosTime } from "../lib/format";
import { useAudioPlayer } from "../lib/useAudioPlayer";
import { PlayHero } from "./PlayHero";
import { OnAirBar } from "./OnAirBar";
import { SectionBlock } from "./SectionBlock";
import { VoiceAsk } from "./VoiceAsk";

function segmentLabel(brief: Brief, id: string): string {
  if (id === "intro") return "the intro";
  if (id === "outro") return "the sign-off";
  return brief.sections.find((s) => s.id === id)?.title ?? "the briefing";
}

export function BriefView({ brief }: { brief: Brief }) {
  const player = useAudioPlayer(brief.audio);
  const { pause, play } = player;
  // Lagos time, not the reader's clock, so server and browser agree.
  const isToday = brief.date === todayKey();

  // The live "interrupt and ask" panel — freezes the segment that was playing.
  const [asking, setAsking] = useState<string | null>(null);
  const openAsk = () => {
    pause();
    setAsking(player.currentMarkerId ?? "intro");
  };
  const closeAsk = () => {
    setAsking(null);
    play(); // resume the briefing from where it paused
  };

  const hasAudio = Boolean(brief.audio) && !player.unavailable;
  // Only for the button's timestamp label — the jump itself goes through the
  // player's own seekToMarker.
  const markerFor = (id: string) =>
    brief.audio?.markers.find((m) => m.id === id)?.startSec ?? null;

  const notes: string[] = [];
  if (brief.sourcesFailed.length) {
    notes.push(`couldn't reach: ${brief.sourcesFailed.map((f) => f.source).join(", ")}`);
  }
  if (brief.sectionsFailed.length) {
    notes.push(
      `couldn't summarize: ${brief.sectionsFailed.map((f) => f.section).join(", ")}`,
    );
  }
  const sourcesNote = notes.length
    ? `Generated ${lagosTime(brief.generatedAt)} · ${notes.join(" · ")}`
    : `Generated ${lagosTime(brief.generatedAt)} · all sources reached`;

  return (
    <div>
      {!isToday && (
        <p className="mb-5 text-sm font-medium text-coral">
          Today&apos;s brief isn&apos;t ready yet — showing {brief.dateLabel}.
        </p>
      )}

      {hasAudio && brief.audio && (
        <PlayHero
          durationSec={brief.audio.durationSec}
          isPlaying={player.isPlaying}
          onToggle={player.toggle}
        />
      )}

      {!hasAudio && (
        <p className="mb-8 flex items-center gap-2 rounded-2xl border border-line bg-paper p-4 text-sm leading-relaxed text-taupe">
          {player.unavailable ? (
            "The audio for this brief couldn't be played. The scripts below are still here."
          ) : isToday ? (
            <>
              <span className="h-2 w-2 flex-none animate-pulse-soft rounded-full bg-coral" />
              The voice is still being recorded. Refresh in a few minutes to listen; the
              scripts below are already fresh.
            </>
          ) : (
            "This brief has no audio. The scripts below are still here."
          )}
        </p>
      )}

      <div>
        {brief.sections.map((section, i) => (
          <SectionBlock
            key={section.id}
            section={section}
            index={i}
            date={brief.date}
            jumpSec={hasAudio ? markerFor(section.id) : null}
            onJump={() => player.seekToMarker(section.id)}
          />
        ))}
      </div>

      <footer className="mt-10 border-t border-line pt-5 text-sm text-taupe">
        <p>{sourcesNote}</p>
      </footer>

      {hasAudio && player.started && !asking && (
        <OnAirBar brief={brief} player={player} onAsk={openAsk} />
      )}

      {asking && (
        <VoiceAsk
          date={brief.date}
          segmentId={asking}
          segmentLabel={segmentLabel(brief, asking)}
          onClose={closeAsk}
        />
      )}
    </div>
  );
}
