import { BadRequestException, NotFoundException } from "@nestjs/common";
import { BriefController } from "./brief.controller";
import { BriefStore } from "./brief-store.service";
import type { StoredBrief } from "./stored";

const sampleBrief = { date: "2026-07-22", sections: [] } as unknown as StoredBrief;

/** A brief whose one story carries the server-only article text. */
const briefWithContent = {
  date: "2026-07-22",
  sections: [
    {
      id: "politics",
      title: "Politics",
      script: "s",
      stories: [
        {
          id: "politics-1",
          headline: "h",
          summary: "sum",
          source: "src",
          link: "https://x",
          publishedAt: null,
          content: "the full article body",
        },
      ],
    },
  ],
} as unknown as StoredBrief;

function make() {
  const store = {
    findByDate: jest.fn(),
    findLatest: jest.fn(),
    listDates: jest.fn(),
    findAudio: jest.fn(),
    findAudioVersion: jest.fn(),
  } as unknown as jest.Mocked<BriefStore>;
  return { controller: new BriefController(store), store };
}

interface FakeRes {
  statusCode: number;
  headers: Record<string, string | number>;
  body: Buffer | null;
  setHeader(k: string, v: string | number): FakeRes;
  status(c: number): FakeRes;
  end(b?: Buffer): FakeRes;
}
function mockRes(): FakeRes {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
      return this;
    },
    status(c) {
      this.statusCode = c;
      return this;
    },
    end(b) {
      if (b) this.body = b;
      return this;
    },
  };
}

describe("BriefController", () => {
  it("rejects a malformed date", async () => {
    const { controller } = make();
    await expect(controller.getBrief("not-a-date")).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("returns the brief for a valid date", async () => {
    const { controller, store } = make();
    store.findByDate.mockResolvedValue(sampleBrief);
    // toEqual, not toBe: the controller rebuilds the brief to strip server-only
    // fields, so the response is a copy.
    await expect(controller.getBrief("2026-07-22")).resolves.toEqual(sampleBrief);
  });

  it("falls back to the latest brief when today has none and no date was pinned", async () => {
    const { controller, store } = make();
    store.findByDate.mockResolvedValue(null);
    store.findLatest.mockResolvedValue(sampleBrief);
    await expect(controller.getBrief(undefined)).resolves.toEqual(sampleBrief);
  });

  // `content` is the full article text — it grounds chat server-side and is a
  // large share of the payload, but nothing in the app reads it.
  it("never sends a story's article text to the client", async () => {
    const { controller, store } = make();
    store.findByDate.mockResolvedValue(briefWithContent);
    const brief = await controller.getBrief("2026-07-22");
    const story = brief.sections[0].stories[0];
    expect(story).not.toHaveProperty("content");
    expect(story.headline).toBe("h");
    expect(JSON.stringify(brief)).not.toContain("the full article body");
  });

  it("strips article text from the latest-brief fallback too", async () => {
    const { controller, store } = make();
    store.findByDate.mockResolvedValue(null);
    store.findLatest.mockResolvedValue(briefWithContent);
    const brief = await controller.getBrief(undefined);
    expect(brief.sections[0].stories[0]).not.toHaveProperty("content");
  });

  it("404s a pinned date with no brief (no fallback)", async () => {
    const { controller, store } = make();
    store.findByDate.mockResolvedValue(null);
    await expect(controller.getBrief("1999-01-01")).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(store.findLatest).not.toHaveBeenCalled();
  });

  describe("getAudio", () => {
    const audio = { data: Buffer.alloc(2048, 7), mime: "audio/mpeg" };
    const VERSION = "1753142400000-2048";
    const ETAG = `"${VERSION}"`;

    /** A store holding audio for the date, with a stable version token. */
    function withAudio() {
      const made = make();
      made.store.findAudioVersion.mockResolvedValue(VERSION);
      made.store.findAudio.mockResolvedValue(audio);
      return made;
    }

    it("serves the full body with the stored mime when there is no Range", async () => {
      const { controller } = withAudio();
      const res = mockRes();
      await controller.getAudio("2026-07-22", undefined, undefined, res as never);
      expect(res.statusCode).toBe(200);
      expect(res.headers["content-type"]).toBe("audio/mpeg");
      expect(res.headers["content-length"]).toBe(2048);
      expect(res.headers["accept-ranges"]).toBe("bytes");
      expect(res.body?.length).toBe(2048);
    });

    it("answers a byte-range with 206 Partial Content", async () => {
      const { controller } = withAudio();
      const res = mockRes();
      await controller.getAudio(
        "2026-07-22",
        "bytes=0-1023",
        undefined,
        res as never,
      );
      expect(res.statusCode).toBe(206);
      expect(res.headers["content-range"]).toBe("bytes 0-1023/2048");
      expect(res.headers["content-length"]).toBe(1024);
      expect(res.body?.length).toBe(1024);
    });

    it("answers a suffix range (bytes=-N) with the final N bytes", async () => {
      const { controller } = withAudio();
      const res = mockRes();
      await controller.getAudio(
        "2026-07-22",
        "bytes=-100",
        undefined,
        res as never,
      );
      expect(res.statusCode).toBe(206);
      expect(res.headers["content-range"]).toBe("bytes 1948-2047/2048");
      expect(res.headers["content-length"]).toBe(100);
      expect(res.body?.length).toBe(100);
    });

    it("returns 416 for an unsatisfiable range", async () => {
      const { controller } = withAudio();
      const res = mockRes();
      await controller.getAudio(
        "2026-07-22",
        "bytes=9999-",
        undefined,
        res as never,
      );
      expect(res.statusCode).toBe(416);
      expect(res.headers["content-range"]).toBe("bytes */2048");
    });

    it("404s when there is no audio for the date", async () => {
      const { controller, store } = make();
      store.findAudioVersion.mockResolvedValue(null);
      await expect(
        controller.getAudio(
          "2026-07-22",
          undefined,
          undefined,
          mockRes() as never,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(store.findAudio).not.toHaveBeenCalled();
    });

    // Audio at a date is replaced whenever the brief is re-voiced, so the
    // response must be revalidated — a plain max-age replays stale audio.
    it("tags the body with a revalidatable ETag", async () => {
      const { controller } = withAudio();
      const res = mockRes();
      await controller.getAudio(
        "2026-07-22",
        undefined,
        undefined,
        res as never,
      );
      expect(res.headers["etag"]).toBe(ETAG);
      expect(res.headers["cache-control"]).toBe(
        "public, max-age=0, must-revalidate",
      );
    });

    it("answers a matching If-None-Match with 304 and never reads the blob", async () => {
      const { controller, store } = withAudio();
      const res = mockRes();
      await controller.getAudio("2026-07-22", undefined, ETAG, res as never);
      expect(res.statusCode).toBe(304);
      expect(res.body).toBeNull();
      // The point of the split lookup: revalidating must not pull megabytes
      // out of Postgres on every playback.
      expect(store.findAudio).not.toHaveBeenCalled();
    });

    it("sends fresh bytes when the cached ETag is from an older voicing", async () => {
      const { controller, store } = withAudio();
      const res = mockRes();
      await controller.getAudio(
        "2026-07-22",
        undefined,
        '"1753000000000-999"',
        res as never,
      );
      expect(res.statusCode).toBe(200);
      expect(res.body?.length).toBe(2048);
      expect(store.findAudio).toHaveBeenCalled();
    });
  });
});
