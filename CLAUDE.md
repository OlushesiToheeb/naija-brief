# Naija Brief

A Nigeria-first daily audio news briefing. A cron job fetches ~20 RSS feeds each
morning, an LLM writes a spoken script, a local neural TTS voices it, and a
Next.js PWA plays it back — with the ability to interrupt and ask questions.

```
apps/api/       NestJS 11 + TypeORM + PostgreSQL — ingestion, LLM, TTS, jobs, cron
apps/web/       Next.js 16 App Router PWA — player, per-story chat, voice interrupt
packages/shared/ type-only DTOs (the client contract; erased at compile time)
```

Deployed as a **single** Render container (Docker) against Supabase Postgres.

## Running it

```bash
npm run dev        # API on :3001, web on :3000
```

Two flags make iteration bearable — the real pipeline takes minutes and costs money:

- **`MOCK_LLM=1`** — build the brief from raw headlines, no OpenRouter key needed.
- **`SKIP_TTS=1`** — skip voicing entirely. Use this for anything not about audio;
  a full voicing is several minutes of blocked event loop (see below).

Tests need a Postgres to exist, and the e2e suite needs the schema:

```bash
npm test                              # 72 API (jest) + 5 web (vitest)
npm run test:e2e                      # 7 API e2e — needs PGDATABASE + migrations
npm run migration:run -w apps/api     # build the schema
```

There is a `/verify` skill that runs the whole CI pipeline against a throwaway
database and cleans up after itself. Prefer it over doing this by hand.

## Hard invariants

Break these and things fail quietly, in production, hours later.

**One instance. Only ever one.** `render.yaml` pins `numInstances: 1`. The job
queue's single-flight is an in-memory flag and the 6am cron is in-process — a
second instance means duplicate briefs and double LLM spend. If you ever need
two, the queue needs `FOR UPDATE SKIP LOCKED` first (noted in `jobs.service.ts`).

**All feed text goes through `fence()`** (`apps/api/src/common/fence.ts`). Every
prompt wraps untrusted article text in `<<<ARTICLE n>>>` / `<<<STORY>>>` /
`<<<BRIEFING>>>` markers and instructs the model to treat it as data. That only
holds if the text can't forge a marker. Adding a prompt that interpolates feed
text without `fence()` opens a prompt-injection hole.

**The system prompt prefix must stay byte-stable.** Prompt caching keys on the
prefix, and the shared editor prompt is sent first on every call. Interpolating
anything per-call into `EDITOR_SYSTEM` silently ends the caching discount.

**`content` is server-only.** Each story's full article text grounds chat but is
never sent to the browser — `BriefController` calls `toWire()` to strip it
(`apps/api/src/brief/stored.ts`). Use `StoredBrief` inside the API and `Brief`
for anything client-facing. It was ~84% of the payload before this split.

**Audio freshness is the server's job.** `/api/audio/:date` sends an `ETag` with
`must-revalidate`; the bytes at a URL change whenever a brief is re-voiced.
Don't reintroduce a `?v=` cache-buster on the client — the server owns this, and
a client-side bust can't fix shared caches anyway.

**`generate` and `tts` are separate jobs.** The text brief is saved before
voicing so a TTS failure retries *only* the audio and never re-pays for the LLM.
Keep that split.

## Gotchas that have already cost time

**Don't run `npm run format` in `apps/api`.** Its `.prettierrc` says
`singleQuote: true` but every committed file uses double quotes, so prettier
rewrites the whole codebase and buries your actual diff. Match surrounding style
by hand. (Fix would be `"singleQuote": false` — not done yet.)

**Voicing hogs the API process.** `kokoro-js` → `@huggingface/transformers` →
`onnxruntime-node` (the native backend; transformers picks it over the WASM one
under Node). Voicing a full brief is minutes of near-continuous inference in the
API process, and the API becomes effectively unresponsive for the duration —
this is why the web app *polls* for audio rather than waiting on the request,
and why `SKIP_TTS=1` exists for local work. Offloading it to a worker thread is
a known, unstarted follow-up. First run also downloads a ~90MB model (baked into
the Docker image, so only local runs pay it).

**`migration:generate` must run against an EMPTY database.** TypeORM diffs
entities against whatever DB it connects to. Point it at your synced dev DB and
you get an empty migration. Create a scratch database first.

**`npm ci --workspace X` does not scope what gets installed.** It scopes what
gets *linked*; the whole lockfile installs regardless. The Dockerfile removes
the `apps/web` workspace before `npm prune --omit=dev`, because next/react are
`dependencies` of the web app and prune would otherwise keep them (~300MB).

**The HTML entity decoder's passes are ordered on purpose**
(`apps/api/src/news/html.ts`). `&amp;` is substituted before the catch-all, so
double-encoded `&amp;lt;` resolves to `<`. Collapsing it into one scan changes
behaviour on real feed data.

**`apps/web` is Next.js 16** — see `apps/web/AGENTS.md`. APIs and conventions
differ from older versions; check `node_modules/next/dist/docs/` before assuming.

## Conventions

- **Double quotes**, trailing commas. Match the file you're in.
- Comments explain **why**, not what. The density is deliberate — the tricky
  parts (queue recovery, range requests, fencing, cache headers) carry the
  reasoning inline. Keep that up rather than stripping it.
- The API owns its DTO contract via `implements` (`ChatRequestDto implements
  ChatRequest`) so the shared types are checked, not decorative.
- **Brief** data access lives in `BriefStore` — controllers and services go
  through it rather than injecting the repository. (`JobsService` is the one
  exception: it owns `generation_jobs` and injects that repository directly.)

## Reviewing changes

Two subagents encode the invariants above, in `.claude/agents/`:

- **`prompt-safety`** — for anything touching prompts, LLM calls, or feed text.
- **`queue-safety`** — for anything touching jobs, the cron, TTS, or shutdown.

Use them when a change lands in those areas; they check things tests don't.
