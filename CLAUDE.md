# Naija Brief

A Nigeria-first daily news briefing you can listen to or read. Each morning a
script fetches about 20 news feeds, a language model picks the day's stories
and writes each one three ways (a headline and summary for the screen, a short
script for the voice, and a full story to read in the app), and a voice model
records them. A Next.js app shows the top five one at a time, reads them aloud,
and answers questions about any story.

```
app/         the page and one route, POST /api/ask
components/  BriefApp (the cards and all screen state), StoryPage, PlayerBar,
             StoryChat, VoiceAsk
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

## How the app is meant to feel

These are product decisions. Don't undo them in passing.

- **One story at a time.** The home screen shows one of the top five. There is
  an end ("You're caught up"), and people are meant to reach it.
- **Nobody has to leave the app.** Every story has a full version written in
  our own words. The publisher gets a credit and a small link, not a button.
- **Play is fixed at the bottom**, on every screen, under the thumb.
- **Press play once and put the phone down.** While the brief plays, the card
  on screen follows the voice. Taps are for skipping and going back.

## Rules that matter

**All feed text goes through `fence()`** (`lib/fence.ts`). Every prompt wraps
untrusted article text in `<<<ARTICLE n>>>` / `<<<STORY>>>` / `<<<BRIEFING>>>`
markers and tells the model to treat it as data. That only holds if the text
can't forge a marker. A prompt that interpolates feed text without `fence()`
opens a prompt-injection hole. The `prompt-safety` agent checks this.

**Never republish a publisher's text.** The full story is written by the model
in its own words, with at most one short quote. The prompts in
`pipeline/summarize.ts` say so. Mock mode is the one exception: it uses raw
feed text and is for local work only.

**Screen text and spoken text are different fields.** `headline`, `summary`
and `full` use figures ("₦2.5trn"); `spoken` writes numbers out the way they
are said. Each prompt field is labelled SHOWN ON SCREEN or READ ALOUD.

**The recording order is the brief, then everything else.** Intro, the top
stories, the sign-off, then every other story (`recordingOrder` in
`pipeline/run.ts`). There is one marker per segment. The player stops at the
end of the sign-off in "brief" mode, or at the end of one story in "single"
mode. Change the order and the app plays the wrong thing.

**Save the text before recording.** `pipeline/run.ts` saves the brief, then
records, then saves again with the audio. A re-run finds today's text and only
records, so a failed recording never pays for the model twice. Keep that order.

**The spoken script and article text stay on the server.** `toWire()` in
`lib/types.ts` builds what the browser gets from an allow-list of fields.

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
- No `setState` inside an effect body (lint enforces it). Derive the value
  during render, or set it from an event callback, as `BriefApp` does to make
  the card follow the voice.
