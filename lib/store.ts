import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, list, put } from "@vercel/blob";
import { DATE_RE } from "./dates";
import type { StoredBrief } from "./types";

// Where briefs live: one JSON file and one MP3 per day.
//
//   production  → a Vercel Blob store, when BLOB_READ_WRITE_TOKEN is set
//   development → public/data/, which `next dev` serves at /data/
//
// The morning script writes; the app only reads. Both go through this file, so
// there is exactly one place that knows the layout.
const PREFIX = "briefs/";
const LOCAL_DIR = path.join(process.cwd(), "public", "data");

const inBlobStore = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

export async function saveBrief(brief: StoredBrief): Promise<void> {
  const body = JSON.stringify(brief);
  if (inBlobStore()) {
    await put(`${PREFIX}${brief.date}.json`, body, {
      access: "public",
      allowOverwrite: true,
      contentType: "application/json",
      // The file is rewritten when the audio lands; don't let the CDN hold it.
      cacheControlMaxAge: 60,
    });
    return;
  }
  await mkdir(LOCAL_DIR, { recursive: true });
  await writeFile(path.join(LOCAL_DIR, `${brief.date}.json`), body);
}

/** Save the MP3 under a versioned name and return the URL to play it from. */
export async function saveAudio(date: string, mp3: Buffer): Promise<string> {
  const name = `${date}-${Date.now()}.mp3`;
  if (inBlobStore()) {
    const blob = await put(`${PREFIX}${name}`, mp3, {
      access: "public",
      contentType: "audio/mpeg",
    });
    return blob.url;
  }
  await mkdir(LOCAL_DIR, { recursive: true });
  await writeFile(path.join(LOCAL_DIR, name), mp3);
  return `/data/${name}`;
}

/** The brief for a date, or the most recent one when no date is given. */
export async function loadBrief(date?: string): Promise<StoredBrief | null> {
  if (date && !DATE_RE.test(date)) return null;
  return inBlobStore() ? loadFromBlob(date) : loadFromDisk(date);
}

async function loadFromBlob(date?: string): Promise<StoredBrief | null> {
  let target = date ? `${PREFIX}${date}.json` : null;
  if (!target) {
    const { blobs } = await list({ prefix: PREFIX });
    target =
      blobs
        .map((b) => b.pathname)
        .filter((p) => p.endsWith(".json"))
        .sort()
        .at(-1) ?? null;
  }
  if (!target) return null;
  // useCache:false reads the origin, so a brief saved seconds ago is visible.
  const found = await get(target, { access: "public", useCache: false });
  if (!found || found.statusCode !== 200) return null;
  return (await new Response(found.stream).json()) as StoredBrief;
}

async function loadFromDisk(date?: string): Promise<StoredBrief | null> {
  let file = date ? `${date}.json` : null;
  if (!file) {
    const names = await readdir(LOCAL_DIR).catch(() => [] as string[]);
    file = names.filter((n) => DATE_RE.test(n.replace(/\.json$/, ""))).sort().at(-1) ?? null;
  }
  if (!file) return null;
  try {
    return JSON.parse(await readFile(path.join(LOCAL_DIR, file), "utf8")) as StoredBrief;
  } catch {
    return null;
  }
}

/**
 * Delete every file older than `keepDays`, plus any earlier recording of
 * `current.date` that `current.audioUrl` has replaced. Every file name starts
 * with its date, so the name alone says how old it is.
 */
export async function prune(
  keepDays: number,
  current: { date: string; audioUrl: string },
): Promise<number> {
  const cutoff = new Date(Date.now() - keepDays * 86_400_000).toISOString().slice(0, 10);
  const stale = (name: string, url: string) =>
    name.slice(0, 10) < cutoff ||
    (name.startsWith(current.date) && name.endsWith(".mp3") && url !== current.audioUrl);

  if (inBlobStore()) {
    const { blobs } = await list({ prefix: PREFIX });
    const urls = blobs
      .filter((b) => stale(b.pathname.slice(PREFIX.length), b.url))
      .map((b) => b.url);
    if (urls.length) await del(urls);
    return urls.length;
  }
  const names = await readdir(LOCAL_DIR).catch(() => [] as string[]);
  const doomed = names.filter((n) => stale(n, `/data/${n}`));
  await Promise.all(doomed.map((n) => unlink(path.join(LOCAL_DIR, n))));
  return doomed.length;
}
