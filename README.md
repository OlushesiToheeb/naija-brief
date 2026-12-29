# Naija Brief

A Nigeria-first morning news briefing. Five stories, one at a time, to read or
to hear. Each has a full version inside the app, and you can ask a question
about any of them.

## How it works

1. **06:00 Lagos time.** A scheduled GitHub Actions job runs `npm run brief`.
2. **Fetch.** The script pulls about 20 Nigerian and world news feeds.
3. **Write.** A language model (through OpenRouter) picks up to five stories
   per section and writes each for the screen and for the voice. It then
   writes a full version of every story, in its own words, from the article.
   That is about 37 model calls a day.
4. **Record.** The Kokoro voice model, running inside the job, records one MP3:
   the intro, the top five, the sign-off, then every other story.
5. **Save.** The script saves one JSON file and one MP3 for the day.
6. **Use.** The Next.js app shows the top five one at a time and follows the
   voice as it reads. Questions go to `POST /api/ask`, which answers from the
   saved article text.

There is no database and no always-on backend.

## Run it locally

You need Node 22 or newer.

```bash
npm install
cp .env.example .env
```

Make a brief without a key, in a few seconds:

```bash
MOCK_LLM=1 SKIP_TTS=1 npm run brief
```

Start the app and open http://localhost:3000:

```bash
npm run dev
```

For the real thing, put an OpenRouter key (it starts with `sk-or-`) in `.env`
and run the script with no flags. The recording takes several minutes, and the
first one downloads the voice model (about 90 MB).

```bash
npm run brief
```

| Command | What it does |
| --- | --- |
| `npm run brief` | Make today's brief, or record one that has no audio yet |
| `npm run brief -- --force` | Rewrite today's brief from scratch |
| `npm test` | Run the tests |
| `npm run lint` and `npm run typecheck` | Static checks |
| `npm run build` | Production build |

## Deploy

**The app, on Vercel**

1. Import this repository as a Vercel project.
2. In the project's Storage tab, create a Blob store with public access and
   connect it. Vercel then sets `BLOB_READ_WRITE_TOKEN` for the app.
3. Add `OPENROUTER_API_KEY` to the project's environment variables.
4. Add `ONNXRUNTIME_NODE_INSTALL_CUDA` with the value `skip`. Without it the
   install step fails: the voice library tries to download a GPU build that no
   longer exists. The workflows in `.github/` already set it.
5. Add a rate limit on `/api/ask` in the project's firewall settings. It is the
   only endpoint that costs money per call.

**The morning script, on GitHub Actions**

Add two repository secrets: `OPENROUTER_API_KEY` and `BLOB_READ_WRITE_TOKEN`
(copy the second from the Blob store's settings in Vercel). The schedule lives
in `.github/workflows/brief.yml`. You can also start it by hand from the
Actions tab.

If a run fails during recording, re-run it. It picks up the text it already
saved and only records.

## Layout

```
app/         the page and POST /api/ask
components/  player, story list, chat and voice-ask panels
lib/         shared code: storage, model client, chat prompts
pipeline/    the morning script
```

Feeds and section descriptions are in `pipeline/sections.ts`.
