"use client";

import { useEffect, useRef, useState } from "react";
import type { Command } from "../lib/commands";
import { useVoiceAsk } from "../lib/useVoiceAsk";
import { MicIcon } from "./icons";

const chipBtn = "min-h-10 rounded-full bg-wash px-4 text-sm font-semibold";

/** The panel that slides up over the player when the listener wants to ask. */
export function VoiceAsk({
  date,
  storyId,
  about,
  onCommand,
  onClose,
}: {
  date: string;
  /** The story on screen, or undefined to ask about the whole brief. */
  storyId: string | undefined;
  about: string;
  /** Called when what was said is an instruction, like "read more on this". */
  onCommand: (command: Command) => void;
  onClose: () => void;
}) {
  const va = useVoiceAsk(date, storyId, onCommand);
  const [typed, setTyped] = useState("");
  const startedRef = useRef(false);

  // Start listening as soon as the panel opens (the user tapped the mic).
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (va.sttSupported) va.startListening();
  }, [va]);

  const onTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = typed.trim();
    if (!q) return;
    setTyped("");
    va.submit(q);
  };

  const listening = va.status === "listening";

  return (
    <div
      role="dialog"
      aria-label={`Ask about ${about}`}
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md animate-sheet-up rounded-t-3xl bg-paper px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_40px_rgba(20,33,26,0.16)]"
    >
      <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-line" aria-hidden="true" />
      <div className="mb-4 flex items-center gap-3">
        <p className="min-w-0 truncate text-[0.9375rem] text-moss">
          Asking about <span className="font-semibold text-ink">{about}</span>
        </p>
        <button className="ml-auto min-h-11 flex-none px-1 font-semibold text-leaf" onClick={onClose}>
          Done
        </button>
      </div>

      <div className="flex min-h-16 items-center gap-4">
        <button
          className={`relative flex h-16 w-16 flex-none items-center justify-center rounded-full transition-colors disabled:opacity-50 ${
            listening ? "bg-leaf text-white" : "bg-wash text-ink"
          }`}
          onClick={() => (listening ? va.submit(va.transcript) : va.startListening())}
          aria-label={listening ? "Stop and send" : "Start speaking"}
          disabled={va.status === "thinking"}
        >
          {listening && (
            <span className="absolute inset-0 animate-ring rounded-full border-2 border-leaf" aria-hidden="true" />
          )}
          <MicIcon className="h-7 w-7" />
        </button>

        <div className="min-w-0 flex-1 leading-snug">
          {va.status === "listening" && (
            <p>{va.transcript || "Listening. Ask, or say “read more on this”."}</p>
          )}
          {va.status === "thinking" && (
            <p className="text-moss">{va.transcript ? `“${va.transcript}”` : "Finding the answer…"}</p>
          )}
          {va.status === "answering" && <p className="leading-relaxed">{va.answer}</p>}
          {va.status === "error" && <p className="text-moss">{va.error}</p>}
          {va.status === "idle" && (
            <p className="text-moss">
              {va.sttSupported ? "Ask a question, or say:" : "Type a question, or:"}
              <span className="mt-1 block text-ink">
                “Read more on this”, “Next”, “Go back to today”
              </span>
            </p>
          )}
        </div>
      </div>

      <div className="mt-4">
        {va.status === "answering" && (
          <div className="mb-3 flex flex-wrap gap-2">
            {va.speaking && (
              <button className={chipBtn} onClick={va.stop}>
                Stop reading
              </button>
            )}
            <button className={chipBtn} onClick={va.startListening}>
              Ask another
            </button>
          </div>
        )}
        <form className="flex gap-2" onSubmit={onTypedSubmit}>
          <input
            className="min-h-12 min-w-0 flex-1 rounded-full bg-wash px-4 placeholder:text-moss"
            type="text"
            placeholder="Type your question"
            aria-label="Type your question"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <button
            className="min-h-12 flex-none rounded-full bg-ink px-5 font-semibold text-white disabled:opacity-50"
            type="submit"
            disabled={va.status === "thinking"}
          >
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
