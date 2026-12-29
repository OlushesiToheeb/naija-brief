# Naija Brief: look, experience and models

Reviewed 29 November 2026 on a 375-pixel phone screen and on desktop, against
commit `16fa9d5`.

## The verdict

Today the page is a transcript with a play button. It works, but three things
hold it back:

1. **It looks generated.** The palette and shapes are the default look of
   machine-made "editorial" pages.
2. **It behaves like a document, not an audio product.** The basics every
   podcast app has are missing.
3. **The answer voice is the weakest link.** The brief is read by one voice and
   answers by a different, robotic one.

I can read the scripts and inspect the page. I can't hear audio, so every
judgement on how a voice sounds is yours to make.

## 1. The look

**Why it reads as generated**

- Cream page, dark green rounded hero, coral accent and a decorative yellow
  circle. That exact combination is the most common output of design tools.
- Every control is a pill and every block has a 28-pixel rounded corner.
- The two-colour stacked wordmark and the player fill the whole first phone
  screen. A listener sees no news until they scroll.
- Numbered section headers ("01 Tech") with a hairline rule.

**What I'd change**

- Lead with type and news, not decoration. Flat surfaces, square or barely
  rounded corners, one accent colour, no ornamental shapes.
- A small masthead. The first phone screen shows today's top stories and the
  play control together.
- Pick the look from real news and radio products, then make one bold choice
  that is ours (for example a strong headline typeface and a single colour).

**Phone check**

- The page fits a 375-pixel screen with no sideways scrolling.
- The "jump to section" chip is 59 by 26 pixels. Touch targets should be at
  least 44 by 44.
- Source labels are 10.9 pixels. Anything under 12 is hard to read on a phone.

## 2. The experience

**What happens today**

- The page prints the full spoken script for every section. That's the same
  words the listener hears, as a wall of text.
- Stories sit in collapsed rows, up to ten per section and sixty in all.
- To learn more about a story, the listener opens it and types a question.

**What I'd build**

| Change | Why |
| --- | --- |
| **Today in five**: the first screen shows the five biggest stories across all sections, one line each | The listener gets the day in ten seconds and isn't buried |
| **Sections as tabs**, scripts hidden behind a "Read instead" switch | Removes the wall of text; keeps reading for those who want it |
| **Tap a headline to hear it**, and highlight the story being read | Today the audio only knows where a section starts, not a story |
| **Speed control** (1x, 1.25x, 1.5x), **back 15 seconds**, **next story** | Standard in every audio app; missing here |
| **Lock-screen controls** with section names | On a phone, people listen with the screen off |
| **Remember the position** | Close the app at 3:10, come back to 3:10 |
| **Go deeper**: one tap on any story gives a structured breakdown (what happened, why it matters, what happens next, who said what), written from the full article, with a "read it to me" option | This is the "full detail" you asked for, without typing |
| **Answers appear word by word** | Today the listener stares at "thinking…" for several seconds |

## 3. The models

| Job | Used today | Problem | Better option |
| --- | --- | --- | --- |
| **Writing the brief** | `z-ai/glm-5.2` through OpenRouter | None seen. Today's real Tech script reads well: numbers spelled out for speech, no invented facts I could spot | Don't guess. Run a blind test: the same day's feeds through three models, and you pick the best script without knowing which wrote it |
| **Reading the brief** | Kokoro, an open-source voice model that runs free on an ordinary processor. Voice: "bf_emma", British | Likely to mispronounce Nigerian names and naira amounts. No Nigerian accent | First, free: a pronunciation list applied before recording ("Tinubu" spelled the way it should sound). Second: test one paid voice with a Nigerian English accent against it |
| **Hearing the question** | The browser's built-in speech recognition | Doesn't exist in Firefox. Sends the audio to Google or Apple. Uneven on Nigerian accents | Record in the browser and transcribe on the server with Whisper, an open-source speech model that several providers host cheaply. Works in every browser |
| **Speaking the answer** | The browser's built-in voice | Robotic, and a different voice from the brief | A hosted voice for the one-to-three-sentence answers, streamed. Running Kokoro inside the browser would match the brief's voice for free, but it's a 90 MB download, which is heavy on mobile data |

Open-source can stay for the brief itself: it's recorded once a day, offline,
where speed doesn't matter. The live parts (hearing a question, speaking an
answer) are where a hosted model earns its cost, because the listener is
waiting.

## Suggested order

| Step | Work | Outcome |
| --- | --- | --- |
| 1 | New visual design and the "Today in five" layout | It stops looking generated and stops overwhelming |
| 2 | Player basics: speed, skip, lock screen, remembered position, per-story audio | It behaves like an audio product |
| 3 | Go deeper | The full breakdown on one tap |
| 4 | Server transcription and a proper answer voice | Asking by voice works everywhere and sounds right |
| 5 | Model blind test and the pronunciation list | The script and voice are chosen on evidence |

## What I don't know

- How the Kokoro voice sounds to you on Nigerian names. Listen to today's
  brief before step 5.
- Current prices for hosted voices. I'd check them at step 4 rather than quote
  from memory.
