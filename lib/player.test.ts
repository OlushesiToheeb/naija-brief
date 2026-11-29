import { describe, expect, it } from "vitest";
import { spanAt, toSpans } from "./useAudioPlayer";

const recording = {
  url: "/a.mp3",
  durationSec: 100,
  markers: [
    { id: "intro", startSec: 0 },
    { id: "tech-1", startSec: 10 },
    { id: "outro", startSec: 40 },
    { id: "sports-2", startSec: 50 },
  ],
};

describe("toSpans", () => {
  it("ends each segment where the next begins, and the last at the end", () => {
    expect(toSpans(recording)).toEqual([
      { id: "intro", start: 0, end: 10 },
      { id: "tech-1", start: 10, end: 40 },
      { id: "outro", start: 40, end: 50 },
      { id: "sports-2", start: 50, end: 100 },
    ]);
  });

  it("is empty without a recording", () => {
    expect(toSpans(null)).toEqual([]);
  });
});

describe("spanAt", () => {
  const spans = toSpans(recording);

  it("finds the segment playing at a time", () => {
    expect(spanAt(spans, 0)?.id).toBe("intro");
    expect(spanAt(spans, 25)?.id).toBe("tech-1");
    expect(spanAt(spans, 99)?.id).toBe("sports-2");
  });

  it("treats the instant a segment starts as that segment", () => {
    expect(spanAt(spans, 39.97)?.id).toBe("outro");
  });
});
