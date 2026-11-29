import { spawn } from "node:child_process";
import ffmpegPath from "ffmpeg-static";
import type { AudioMarker } from "../lib/types";

const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
// Best-rated Kokoro voices: af_heart, af_bella, bf_emma.
const VOICE = "bf_emma";
const MP3_BITRATE = "64k";
// Kokoro tops out around 500 phoneme tokens per generation, so long scripts
// are voiced a few sentences at a time and stitched together.
const MAX_CHUNK_CHARS = 280;

export interface Segment {
  id: string;
  text: string;
}

export interface Recording {
  mp3: Buffer;
  durationSec: number;
  /** Where each segment starts, so the player can jump between sections. */
  markers: AudioMarker[];
}

/** Turns text into samples. Swappable so tests don't load the real model. */
export type Voice = (text: string) => Promise<{ audio: Float32Array; sampling_rate: number }>;

async function loadKokoro(): Promise<Voice> {
  // First run downloads the model (about 90 MB) into node_modules.
  const { KokoroTTS } = await import("kokoro-js");
  const tts = await KokoroTTS.from_pretrained(MODEL_ID, { dtype: "q8", device: "cpu" });
  return (text) => tts.generate(text, { voice: VOICE });
}

/** Split a paragraph into chunks of whole sentences under the model's limit. */
export function chunkParagraph(paragraph: string): string[] {
  const sentences = paragraph.match(/[^.!?]+[.!?]+["'’]?\s*|[^.!?]+$/g) || [paragraph];
  const chunks: string[] = [];
  let current = "";
  const flushIfFull = (next: string) => {
    if (current && current.length + next.length > MAX_CHUNK_CHARS) {
      chunks.push(current.trim());
      current = "";
    }
  };
  for (const sentence of sentences) {
    flushIfFull(sentence);
    if (sentence.length > MAX_CHUNK_CHARS) {
      // One very long sentence: break it at commas instead.
      for (const piece of sentence.split(/,\s*/)) {
        flushIfFull(piece);
        current += (current ? ", " : "") + piece;
      }
    } else {
      current += sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.filter(Boolean);
}

/** Voice the segments in order into one MP3. */
export async function record(
  segments: Segment[],
  onProgress: (msg: string) => void = () => {},
  voice?: Voice,
): Promise<Recording> {
  const speak = voice ?? (await loadKokoro());

  const pieces: Float32Array[] = [];
  const markers: AudioMarker[] = [];
  let sampleRate = 24000;
  let totalSamples = 0;

  // totalSamples must always equal the sum of the pieces' lengths: the WAV is
  // allocated from it and every marker's startSec is derived from it. Push
  // through here so the counter can't drift from the array.
  const push = (samples: Float32Array) => {
    pieces.push(samples);
    totalSamples += samples.length;
  };
  const pause = (seconds: number) => push(new Float32Array(Math.round(sampleRate * seconds)));

  const spoken = segments.filter((s) => s.text && s.text.trim());
  for (let s = 0; s < spoken.length; s++) {
    const segment = spoken[s];
    markers.push({ id: segment.id, startSec: totalSamples / sampleRate });
    onProgress(`Voicing ${s + 1}/${spoken.length}: ${segment.id}`);

    const paragraphs = segment.text
      .split(/\n\s*\n/)
      .map((p) => p.replace(/\s+/g, " ").trim())
      .filter(Boolean);

    for (let p = 0; p < paragraphs.length; p++) {
      for (const chunk of chunkParagraph(paragraphs[p])) {
        const out = await speak(chunk);
        sampleRate = out.sampling_rate;
        push(out.audio);
      }
      if (p < paragraphs.length - 1) pause(0.35);
    }
    if (s < spoken.length - 1) pause(0.6);
  }

  const mp3 = await toMp3(encodeWav(pieces, totalSamples, sampleRate));
  return { mp3, durationSec: Math.round(totalSamples / sampleRate), markers };
}

function toMp3(wav: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error("ffmpeg binary not found"));
    const proc = spawn(ffmpegPath, [
      "-hide_banner", "-loglevel", "error",
      "-i", "pipe:0",
      "-ac", "1", "-c:a", "libmp3lame", "-b:a", MP3_BITRATE, "-f", "mp3",
      "pipe:1",
    ]);
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    // Insurance against a hung encode wedging the run forever.
    const timer = setTimeout(() => proc.kill("SIGKILL"), 60_000);
    proc.stdout.on("data", (d: Buffer) => out.push(d));
    proc.stderr.on("data", (d: Buffer) => err.push(d));
    // If ffmpeg exits early, writing to stdin raises EPIPE; 'close' decides.
    proc.stdin.on("error", () => {});
    proc.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) return resolve(Buffer.concat(out));
      reject(
        new Error(
          Buffer.concat(err).toString().slice(0, 300) || `ffmpeg exited with code ${code}`,
        ),
      );
    });
    proc.stdin.end(wav);
  });
}

function encodeWav(pieces: Float32Array[], totalSamples: number, sampleRate: number): Buffer {
  const bytesPerSample = 2;
  const dataSize = totalSamples * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * bytesPerSample, 28);
  buffer.writeUInt16LE(bytesPerSample, 32);
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (const piece of pieces) {
    for (let i = 0; i < piece.length; i++) {
      const clamped = Math.max(-1, Math.min(1, piece[i]));
      buffer.writeInt16LE(Math.round(clamped * 32767), offset);
      offset += 2;
    }
  }
  return buffer;
}
