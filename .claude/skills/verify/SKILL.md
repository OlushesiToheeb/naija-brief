---
name: verify
description: Run Naija Brief's full CI pipeline locally against a throwaway Postgres — migrations, unit tests, e2e, both builds, and the compiled migration path production boots from. Use before committing anything that touches apps/api, apps/web, or packages/shared, when a change needs proving beyond typecheck, or whenever the user asks to verify, check, or test everything.
---

Run the same pipeline `.github/workflows/ci.yml` runs, against a scratch
database that is destroyed afterwards. Catching a failure here costs seconds;
catching it on Render costs a 10–15 minute Docker build.

Run every step from the repo root. **Do not skip a step because an earlier one
passed** — they cover different things, and the last two exist specifically
because nothing else covers them.

## Setup

```bash
dropdb --if-exists naija_brief_test && createdb naija_brief_test
PGDATABASE=naija_brief_test npm run migration:run --workspace apps/api
```

If `migration:run` fails here, the migration is broken — this is a fresh
database, exactly what production gets on its first deploy.

## The pipeline

```bash
export PGDATABASE=naija_brief_test SKIP_TTS=1
npm run build          # type-checks both apps; nest build IS tsc
npm test               # 72 API (jest) + 5 web (vitest)
npm run test:e2e       # 7 API e2e — needs the schema above
```

`SKIP_TTS=1` matters: without it the e2e run may try to download the ~90MB
Kokoro model and will block the event loop while voicing.

Then the step CI added last, and the one people forget:

```bash
npm run migration:run:prod --workspace apps/api
```

This runs the **compiled** `dist/db/data-source.js` — the path the container
actually boots from. `migration:run` uses ts-node and proves nothing about it.
Expect `No migrations are pending`.

## Teardown

Always, including on failure:

```bash
dropdb --if-exists naija_brief_test
```

## Reporting

State the real numbers — "72 passed, 7 e2e, 5 web, both builds" — not "tests
pass". If something failed, show the failing output rather than summarizing it,
and do not describe the change as verified.

## What this does NOT cover

Say so explicitly rather than implying full coverage:

- **The Docker image never gets built.** `npm prune`, the workspace removal, the
  Kokoro prewarm and the image layout are first exercised on Render. If the
  change touched `apps/api/Dockerfile`, build it locally (`docker build -f
  apps/api/Dockerfile -t naija-brief-api .`) or say plainly that it is unproven.
- **No component tests exist for `apps/web`.** vitest runs with no DOM
  environment — only `lib/format.test.ts`. UI behaviour needs the browser tools
  (`preview_start`, then read the page and interact); a passing suite says
  nothing about a component change.
- **TTS is skipped.** Anything touching `tts.service.ts` needs a real voicing
  run, or at minimum a check that `totalSamples` still equals the sum of the
  audio pieces.
