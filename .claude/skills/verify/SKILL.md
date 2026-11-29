---
name: verify
description: Run Naija Brief's full check locally — lint, types, tests, production build, and a real run of the morning script. Use before committing, or whenever the user asks to verify, check or test everything.
---

Run every step from the repo root. They cover different things.

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Then prove the morning script runs. This hits the real news feeds but calls no
model and records no audio, so it takes a few seconds and costs nothing:

```bash
MOCK_LLM=1 SKIP_TTS=1 npm run brief -- --force
```

It writes today's brief to `public/data/`. `--force` replaces any brief already
there for today, so skip the flag if the user has a real one they want to keep.

## Reporting

State real numbers ("32 tests passed, build clean"), not "tests pass". If a
step failed, show the failing output and do not call the change verified.

## What this does not cover

Say so rather than implying full coverage:

- **The real model.** Mock mode never calls OpenRouter. A prompt change needs
  one real run with a key.
- **The real voice.** `SKIP_TTS=1` skips the recording. A change to
  `pipeline/tts.ts` needs one real run without it (several minutes).
- **Production storage.** Locally files go to `public/data/`. The Vercel Blob
  path in `lib/store.ts` only runs when `BLOB_READ_WRITE_TOKEN` is set.
- **The page.** There are no component tests. Check UI changes in the browser.
