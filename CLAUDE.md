# Naija Brief

A Nigeria-first daily audio news briefing. Each morning a script fetches about
20 news feeds, a language model writes a spoken script, a voice model records
it, and a Next.js page plays it back. Listeners can stop the audio and ask
questions about any story.

```
app/         the page and one route, POST /api/ask
components/  the player, story list, chat and voice-ask panels
lib/         code the app and the script share: storage, model client, chat
pipeline/    the morning script: feeds → script → recording → save
```

There is no database and no background worker. The script writes one JSON file
and one MP3 per day; the app reads them. See @AGENTS.md before touching Next.js
code: this is Next.js 16 and its conventions differ from older versions.

## Running it

```bash
npm run dev                             # the app on :3000
MOCK_LLM=1 SKIP_TTS=1 npm run brief     # make a brief in seconds, no key needed
npm run brief                           # the real thing: model + recording
npm run brief -- --force                # rewrite today's brief from scratch
```

- **`MOCK_LLM=1`** builds the brief from raw headlines. No key, no model calls.
- **`SKIP_TTS=1`** skips the recording, which takes several minutes. The first
  real recording also downloads the voice model (about 90 MB).

Locally, briefs land in `public/data/` (git-ignored) and the dev server serves
them. In production they go to Vercel Blob, chosen by `BLOB_READ_WRITE_TOKEN`
being set. `lib/store.ts` is the only file that knows either layout.

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. The
`/verify` skill runs all four plus a mock run of the script.

## Rules that matter

**All feed text goes through `fence()`** (`lib/fence.ts`). Every prompt wraps
untrusted article text in `<<<ARTICLE n>>>` / `<<<STORY>>>` / `<<<BRIEFING>>>`
markers and tells the model to treat it as data. That only holds if the text
can't forge a marker. A prompt that interpolates feed text without `fence()`
opens a prompt-injection hole. The `prompt-safety` agent checks this.

**Save the text before recording.** `pipeline/run.ts` saves the brief, then
records, then saves again with the audio. A re-run finds today's text and only
records, so a failed recording never pays for the model twice. Keep that order.

**Article text stays on the server.** Each story's full text grounds the chat
but the page never reads it. `toWire()` in `lib/types.ts` builds what the
browser gets from an allow-list of fields.

**A new recording gets a new file name.** `saveAudio()` puts a timestamp in the
name. Don't overwrite an MP3 in place: browsers and the CDN would replay the
old one.

## Things that will bite

- **The script must never call `process.exit()`.** After the voice model has
  run, a forced exit crashes its native threads (status 134) and fails the job
  with the work already done. Set `process.exitCode` and let it end.
- **Fetch feeds with `fetch`, not the parser's own downloader.** On a timeout
  that one leaves a socket open, and the finished script then never exits.
- **Call the model one request at a time in the script.** OpenRouter reserves
  credit per request in flight; six at once get refused on a low balance.
- **`/api/ask` is the only endpoint that spends money** and it has no rate
  limit of its own. Set one in Vercel's firewall before sharing the link.
- **The HTML entity decoder's passes are ordered on purpose** (`lib/html.ts`).
  `&amp;` is decoded first so double-encoded `&amp;lt;` resolves to `<`.
- **Linux installs need `ONNXRUNTIME_NODE_INSTALL_CUDA=skip`.** The voice
  library's installer otherwise tries to download a GPU build that 404s, and
  `npm ci` fails. Both workflows set it; Vercel needs it as an environment
  variable.
- **Heavy packages belong to the script only.** `kokoro-js`, `ffmpeg-static`
  and `rss-parser` must never be imported from `app/`, `components/` or a
  `lib/` file the app uses, or they end up in the deployed function.

## Conventions

- Double quotes, trailing commas. Match the file you're in.
- Comments explain why, not what.
- Plain functions and modules. No classes, no dependency injection.
