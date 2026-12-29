"use client";

import type { BriefStory } from "../lib/types";
import { readMinutes, safeUrl } from "../lib/format";
import { StoryChat } from "./StoryChat";
import { BackIcon } from "./icons";

/** The full story, read inside the app: key points first, then the detail. */
export function StoryPage({
  story,
  sectionTitle,
  date,
  onBack,
}: {
  story: BriefStory;
  sectionTitle: string;
  date: string;
  onBack: () => void;
}) {
  const href = safeUrl(story.link);
  const minutes = readMinutes(
    story.summary,
    ...story.points,
    ...(story.full ? story.full.parts.map((p) => p.text) : []),
  );

  return (
    <div className="min-h-dvh bg-paper">
      <article className="mx-auto max-w-md px-6 pb-40 pt-4">
        <button
          onClick={onBack}
          className="-ml-2 flex min-h-11 items-center gap-1 pr-3 text-[0.9375rem] text-moss"
        >
          <BackIcon />
          Back to today
        </button>

        <p className="mt-3 text-[0.8125rem] font-semibold text-leaf">{sectionTitle}</p>
        <h1 className="mt-1.5 text-[1.625rem] font-bold leading-[1.18] tracking-tight">
          {story.headline}
        </h1>
        <p className="mt-2 text-[0.8125rem] text-moss">
          {minutes} min read. Reported by {story.source}.
        </p>

        {story.points.length > 0 && (
          <ul className="mt-5 space-y-2.5 rounded-2xl bg-wash p-4 text-[0.9375rem] leading-snug">
            {story.points.map((point, i) => (
              <li key={i} className="flex gap-3">
                <span className="mt-[0.45rem] h-1.5 w-1.5 flex-none rounded-full bg-leaf" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        )}

        {story.full ? (
          story.full.parts.map((part) => (
            <section key={part.heading} className="mt-6">
              <h2 className="text-[0.9375rem] font-bold">{part.heading}</h2>
              <p className="mt-1.5 text-[1.0625rem] leading-relaxed text-ink/90">{part.text}</p>
            </section>
          ))
        ) : (
          // The full version could not be written today; the summary stands in.
          <p className="mt-6 text-[1.0625rem] leading-relaxed">{story.summary}</p>
        )}

        <section className="mt-8 border-t border-line pt-5">
          <h2 className="text-[0.9375rem] font-bold">Ask about this story</h2>
          <StoryChat date={date} storyId={story.id} />
        </section>

        {href && (
          <p className="mt-8 text-[0.8125rem] text-moss">
            Original reporting by{" "}
            <a className="underline underline-offset-2" href={href} target="_blank" rel="noopener noreferrer">
              {story.source}
            </a>
            .
          </p>
        )}
      </article>
    </div>
  );
}
