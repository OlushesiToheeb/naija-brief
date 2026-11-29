# Naija Brief: what to cut and what to rethink

Reviewed 29 November 2026, against commit `9c97718`.

## The verdict

The app does one small thing once a day, and about a quarter of the code exists
to protect that one thing from problems the design created. Change two
decisions and roughly 1,600 of 5,900 lines go away, along with four of the six
"hard invariants" in `CLAUDE.md`.

The two decisions:

1. **The web server records the audio.** Voicing blocks the server for minutes.
2. **The audio lives in Postgres.** The server then has to act as a file host.

Everything below is ranked by how much it removes.

## 1. Move the morning job out of the web server

**Today.** A scheduler inside the API fires at 6am. It writes a row to a jobs
table. A worker loop in the same process claims the row, calls the model, then
queues a second job to record the audio. While recording, the API barely
answers requests.

**What that forced you to build.**

- A job queue with retries, backoff, jitter, crash recovery and a 30-second
  sweep: `jobs.service.ts`, 334 lines, plus 344 lines of tests.
- The rule that only one copy of the server may ever run.
- Shutdown handling so a deploy doesn't kill a recording halfway.
- Two separate polling loops in the browser (`useBrief.ts`), because the
  server can't answer while it records.
- A review agent (`queue-safety`) whose whole job is guarding this.

**Instead.** Make the morning job a plain script: fetch feeds, write the script,
record, save, exit. Run it on a schedule outside the server (a GitHub Actions
schedule is free and has more memory than your Render plan). If it fails, the
schedule runs it again. The API becomes a server that only reads and chats.

**Also removed.** `render.yaml` asks for Render's `standard` plan only because
the voice model needs the memory. A read-only API fits the smallest plan. Check
Render's current price list for the difference; when I last knew it, the gap
was about 18 US dollars a month.

## 2. Put the audio in file storage, not the database

**Today.** Each day's MP3 (a few megabytes) is a column in the `briefs` table.

**What that forced you to build.**

- A hand-written parser for partial-file requests, which iPhones need for
  seeking: `brief.controller.ts` lines 84 to 117.
- A custom version check so browsers don't replay stale audio.
- Every seek on an iPhone pulls the whole file out of Postgres again.
- No clean-up. Supabase's free database was capped at 500 MB when I last
  checked, so the database fills in a few months.

**Instead.** Upload the MP3 to Supabase Storage and save its address on the
brief. Storage handles seeking, caching and versioning. Put the date and a
version in the file name and the freshness rule in `CLAUDE.md` disappears.

## 3. Store the brief as one document

**Today.** Three tables (`briefs`, `sections`, `stories`) with ids, positions
and cascades. `brief-store.service.ts` spends 224 lines turning the brief into
rows and back. Nothing ever queries a story or section on its own. Every write
deletes the whole brief and inserts it again.

**Instead.** One table, one row per day, the brief in a JSON column. Keep the
article text in a second column so it still never reaches the browser.

## 4. `/api/generate` is open to anyone

The endpoint has rate limiting, an origin check and proxy handling. It has no
login. The origin check lets through any request with no origin, which is what
a script sends. Anyone can trigger a paid model run and several minutes of a
frozen server, five times a minute.

**Fix.** Delete the public endpoint. The schedule is the only caller that needs
it. If you want a manual button, protect it with a secret.

## 5. Rules that protect nothing

- **"The system prompt must stay byte-stable" for caching.** The shared prompt
  is 135 words and you make about seven calls a day. Model providers only cache
  prompts several times that length. There's no discount to lose. Drop the rule.
- **The offline cache in `sw.js`.** The app can't show a brief or play audio
  offline, so the cache only shows an error screen faster. It already caused a
  bug (commit `61d3f8c`). Delete it and keep the install manifest.
- **24 settings in `.env.example`.** Audio format (three choices), bitrate,
  reasoning effort, two throttle numbers, schedule, two ways to give the
  database address. One person runs this. Hard-code all but the secrets.
- **`generateBrief()` in `brief.service.ts`.** Only tests call it.
- **`startGeneration()` in `api.ts`** handles a "400 already running" reply the
  server never sends.

## 6. Do you need two apps?

NestJS brings modules, request classes, a validation library and an entity
layer for six routes. Next.js can serve those six routes itself. One app means
one deploy, no shared-types package, no cross-origin setup and no second Render
service.

This is the biggest rewrite and the least urgent. Do 1 to 5 first; what's left
of the API will be small enough that the answer is obvious.

## 7. The development process

- **Hardening came before users.** The commit "Harden API: durable Postgres
  jobs, migrations, rate limiting, graceful shutdown" landed on 22 July 2026,
  day one, before the first deploy commit on 24 July.
- **The tests guard the plumbing, not the product.** 1,437 lines of API tests,
  most on the queue and the audio route. 36 lines of web tests, on a date
  formatter. The player, the chat and the voice feature have none.
- **CI doesn't gate anything.** Render deploys on every push whether or not the
  tests pass. The step that would make it wait sits behind a switch that is
  off. Turn it on or delete it.
- **`CLAUDE.md` documents hazards instead of removing them.** "Don't run the
  formatter" is a one-word fix to `.prettierrc`. Six invariants and six gotchas
  for 5,900 lines says the design carries too many traps.
- **Fifteen commits in five days, then nothing since 26 July 2026.** Two full
  redesigns happened on day one. Each commit bundles several changes.
- **A live-looking API key sits in `.env.example`**, uncommitted. That file is
  tracked.

## What I'd keep

- `fence()` and the untrusted-text markers in every prompt. Cheap and right.
- Keeping article text away from the browser.
- Saving the text brief before recording, so a failed recording never pays for
  the model twice. A script keeps this for free: save, then record.
- Running the voice model yourself. It costs nothing per brief once it's off
  the web server.

## What I don't know

Whether this is deployed and whether anyone listens to it. If nobody does yet,
skip straight to section 6 and rebuild small. If people do, do 1, 2 and 4 in
that order and keep the service up.

## Suggested order

| Step | Change | Removes |
| --- | --- | --- |
| 1 | Close `/api/generate`, remove the key from `.env.example` | The open cost hole |
| 2 | Morning job becomes a scheduled script | Queue, single-copy rule, polling, shutdown code |
| 3 | Audio moves to file storage | Seeking parser, version check, database growth |
| 4 | Brief becomes one JSON row | Three tables, the mapping layer |
| 5 | Delete dead rules, settings and the offline cache | Config and doc weight |
| 6 | Decide on one app or two | Possibly NestJS |
