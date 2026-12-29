"use client";

import { MicIcon, PauseIcon, PlayIcon } from "./icons";

/**
 * The bar fixed to the bottom of every screen. Play is always in the same
 * place, under the thumb.
 */
export function PlayerBar({
  playing,
  onToggle,
  title,
  detail,
  progress,
  disabled,
  onAsk,
  above,
}: {
  playing: boolean;
  onToggle: () => void;
  title: string;
  detail: string;
  /** 0 to 1 while something is playing; omitted otherwise. */
  progress?: number;
  disabled?: boolean;
  onAsk: () => void;
  /** A row that stays put just above the bar, such as Back and Next. */
  above?: React.ReactNode;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30">
      {above}
      <div className="border-t border-line bg-paper">
      {progress !== undefined && (
        <div className="h-0.5 bg-line" aria-hidden="true">
          <div className="h-full bg-leaf" style={{ width: `${Math.min(100, progress * 100)}%` }} />
        </div>
      )}
      <div className="mx-auto flex max-w-md items-center gap-3.5 px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
        <button
          onClick={onToggle}
          disabled={disabled}
          aria-label={playing ? "Pause" : title}
          className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-leaf text-white transition-colors hover:bg-leaf-deep disabled:bg-line disabled:text-moss"
        >
          {playing ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="ml-0.5 h-5 w-5" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.9375rem] font-semibold">{title}</p>
          <p className="truncate text-[0.8125rem] text-moss">{detail}</p>
        </div>
        <button
          onClick={onAsk}
          aria-label="Ask a question"
          className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-wash text-ink transition-colors hover:bg-line"
        >
          <MicIcon />
        </button>
      </div>
      </div>
    </div>
  );
}
