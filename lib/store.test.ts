import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { StoredBrief } from "./types";

// The local store writes under process.cwd(); point it at a scratch folder.
const cwd = mkdtempSync(path.join(tmpdir(), "nb-store-"));
vi.spyOn(process, "cwd").mockReturnValue(cwd);
delete process.env.BLOB_READ_WRITE_TOKEN;

let store: typeof import("./store");
beforeAll(async () => {
  store = await import("./store");
});

const brief = (date: string) => ({ date, sections: [], audio: null }) as unknown as StoredBrief;
const files = () => readdirSync(path.join(cwd, "public", "data")).sort();
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe("local store", () => {
  it("returns null before anything is saved", async () => {
    expect(await store.loadBrief()).toBeNull();
  });

  it("loads by date, and the newest when no date is given", async () => {
    await store.saveBrief(brief(day(-1)));
    await store.saveBrief(brief(day(0)));
    expect((await store.loadBrief(day(-1)))?.date).toBe(day(-1));
    expect((await store.loadBrief())?.date).toBe(day(0));
  });

  it("refuses anything that is not a date, so a path can't be smuggled in", async () => {
    expect(await store.loadBrief("../../etc/passwd")).toBeNull();
  });

  it("prunes old days and superseded recordings, and keeps the rest", async () => {
    await store.saveBrief(brief(day(-40)));
    const first = await store.saveAudio(day(0), Buffer.from("one"));
    await new Promise((r) => setTimeout(r, 5));
    const second = await store.saveAudio(day(0), Buffer.from("two"));
    expect(first).not.toBe(second);

    const removed = await store.prune(30, { date: day(0), audioUrl: second });

    expect(removed).toBe(2);
    expect(files()).toEqual(
      [`${day(-1)}.json`, `${day(0)}.json`, path.basename(second)].sort(),
    );
  });
});
