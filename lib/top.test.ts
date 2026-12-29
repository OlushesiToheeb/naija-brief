import { describe, expect, it } from "vitest";
import { topStories } from "./top";
import type { BriefSection } from "./types";

const section = (id: string, headlines: string[]): BriefSection => ({
  id,
  title: id,
  stories: headlines.map((headline, i) => ({
    id: `${id}-${i + 1}`,
    headline,
    summary: "",
    points: [],
    source: "x",
    link: `https://example.com/${id}/${i}`,
    publishedAt: null,
    full: null,
  })),
});

describe("topStories", () => {
  it("takes each section's lead story, in order, up to the count", () => {
    const top = topStories(
      [section("politics", ["Budget passed", "Other"]), section("tech", ["Bolt cuts fees"]), section("sport", ["Eagles win"])],
      2,
    );
    expect(top.map((t) => t.story.headline)).toEqual(["Budget passed", "Bolt cuts fees"]);
  });

  it("skips a lead that repeats an earlier section's news", () => {
    const top = topStories(
      [
        section("business", ["NGX All-Share Index declines for second straight week"]),
        section("markets", ["NGX All-Share Index extends weekly losses", "Dangote Cement declares dividend"]),
      ],
      5,
    );
    expect(top.map((t) => t.story.headline)).toEqual([
      "NGX All-Share Index declines for second straight week",
      "Dangote Cement declares dividend",
    ]);
  });

  it("leaves out empty sections", () => {
    expect(topStories([section("world", [])], 5)).toEqual([]);
  });
});
