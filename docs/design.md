# German Trainer: Version 1 Design

Date: 2026-12-23
Status: approved by Jalib on 2026-12-23
Working name and repo: `deutsch-daily` (easy to change)

## 1. Why

Jalib wants to build a career in Germany, and his German is at A1. This app should make about 15 minutes of daily practice easy to keep up, and move him towards A2 and then B1.

**Success for version 1:** he uses it on most days for a month, and the words he learned in week one are still there in week four.

## 2. Scope

**In version 1**

- Daily vocabulary with spaced repetition
- der/die/das practice for every noun
- Listening practice using the device's German voice
- A list of repeated mistakes, with extra practice
- Offline use, and sync between phone and laptop

**Later:** speaking, interview practice, grammar lessons, reminders, B1 content.

**Not planned:** user accounts, a backend, social features.

**What would make it a failure**

- A review backlog so large that he stops opening the app
- Wrong German content, especially wrong articles
- Lost progress

## 3. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| Installable web app (PWA) on GitHub Pages | Free, works on phone and laptop; weak reminders | **Chosen** |
| Native app | Better reminders and audio; store setup, slower changes | Rejected for now |
| Real command-line program | True terminal feel; awkward on a phone. Could be added later, reusing the core modules | Rejected for now |
| Claude artifact | Fastest to try; less control over offline use, code and hosting | Rejected |

## 4. What the user sees

A terminal-style interface, inspired by command-line tools such as Claude Code: one scrolling conversation, one input line at the bottom, and slash commands. It is still a web app, so it works on the phone. The interface is in English, with its own name, colours and symbols.

```
  deutsch-daily            synced 10:05
  24 reviews, 8 new words, 96/300 learned

> /start

  [32 left] meaning
  flat, apartment
> Wohnung
  + Correct: die Wohnung, die Wohnungen
    Die Wohnung ist klein.

  [32 left] article
  ___ Tisch     1 der   2 die   3 das
> 2
  x It is der Tisch. Added to mistakes.

 [ /play ] [ /hard ] [ /easy ] [ /stop ]
+--------------------------------------+
| > _                                  |
+--------------------------------------+
```

### Commands

| Command | Action |
|---|---|
| `/start` | Start or resume today's session |
| `/play` | Play the audio again |
| `/show` | Show the answer; counts as not known |
| `/hard`, `/easy` | Change the grade of the last correct answer |
| `/stop` | End the session; completed answers are kept |
| `/tricky` | Show repeated mistakes by type, and practise them |
| `/stats` | Show progress |
| `/sync` | Sync now |
| `/settings` | New words per day, voice, token, export and import |
| `/help` | List all commands |

### Interaction rules

- Text starting with `/` is a command. Anything else is the answer to the current exercise.
- Typing `/` opens a filtered list of commands. On a laptop, arrow keys choose, Enter runs, and Up recalls earlier commands.
- Every command needed at that moment also appears as a button above the input, so nothing on the phone requires typing a slash.
- Articles can be answered by tapping, or by typing `1`, `2`, `3` or the article itself.
- Turn off autocorrect, auto-capitalisation and spellcheck on the input. Otherwise the phone may correct the answers.
- Show buttons for `ä ö ü ß` during typed exercises.
- Use a monospace font of at least 16 px, with dark and light themes. Mark right and wrong with symbols and words, not colour alone.
- The input stays visible above the phone keyboard. New results are announced to screen readers.
- Enter the GitHub token in a masked field, never in the command line, so it does not appear in the scrollback or command history.

## 5. Exercises

Each word has separate cards, because knowing a meaning is different from knowing its article.

| Card | Prompt | Answer | Grading |
|---|---|---|---|
| Meaning | English word | Type the German word | Automatic |
| Article (nouns only) | German noun without article | Tap, or type 1, 2, 3 or the article | Automatic |
| Listening | Audio only | Type what you heard | Automatic |

Rules:

- A new word is first shown in full: article, plural, meaning, example and audio.
- Its Meaning card comes next. Article and Listening cards unlock on the next learning day after the first correct Meaning answer.
- Correct is graded `Good`; wrong is graded `Again`. After a correct answer, he may change the grade to `Hard` or `Easy`.
- Ignore extra spaces and a final full stop. Accept `ae`, `oe`, `ue` and `ss` for `ä`, `ö`, `ü` and `ß`, then show the standard spelling.
- A noun typed in lower case counts as correct, with a reminder about the capital letter.
- A missing or wrong article on a Meaning card does not fail it. The Article card tests that.
- A word may list other accepted answers.

## 6. Daily load

- Default: 8 new words a day, adjustable from 0 to 20. At 8 a day, 300 words take about 38 days.
- Due reviews come before new words.
- A session has at most 60 reviews. The most overdue come first, and the rest wait.
- No new words are added while more than 60 reviews are due. This lets him recover after missed days.
- The day changes at 04:00 local time.

## 7. Tricky words

- A card is tricky after 2 or more wrong answers in the last 14 days.
- It leaves the list after 3 correct scheduled reviews in a row.
- Mistake types follow the card: meaning or spelling, article, listening.
- Extra practice is logged but does not change the review schedule or the tricky status.

## 8. Technical design

- **Interface:** ordinary HTML styled as a terminal. Do not use a terminal emulator such as xterm.js, because phone keyboards, buttons and screen readers work better with HTML.
- **Stack:** TypeScript, Vite, a service worker for offline use, and Vitest for tests. Node 24 or newer for development. No UI framework unless the code clearly needs one.
- **Scheduling:** FSRS through the `ts-fsrs` package, with default settings.
- **Storage:** IndexedDB, with a database name unique to this app.
- **Audio:** the browser's Speech Synthesis feature with a `de-DE` voice. If there is no German voice, say so and skip Listening cards.
- **Hosting:** GitHub Pages, deployed by GitHub Actions after tests pass.

Suggested modules, each testable alone:

| Module | Responsibility |
|---|---|
| `content` | Load and validate word files |
| `scheduler` | Turn the review log into due cards |
| `session` | Choose and order today's exercises |
| `grading` | Compare typed answers |
| `mistakes` | Find tricky words |
| `store` | Read and write IndexedDB |
| `sync` | Merge with the Gist |
| `commands` | Parse input and run slash commands |
| `ui` | Terminal view: scrollback, input line, buttons |

### Word format

```json
{
  "id": "wohnung",
  "type": "noun",
  "article": "die",
  "german": "Wohnung",
  "plural": "Wohnungen",
  "english": "flat, apartment",
  "accepted": [],
  "example": "Die Wohnung ist klein.",
  "exampleEnglish": "The flat is small.",
  "level": "A1",
  "topic": "housing",
  "checked": false
}
```

IDs never change once published, because progress depends on them. An automated test rejects duplicate IDs, nouns without an article, and missing examples.

### Review log

The log is append-only and is the single source of truth. Card schedules are calculated from it.

```json
{
  "id": "unique-id",
  "cardId": "wohnung:article",
  "time": "2026-12-23T04:38:00Z",
  "grade": "Again",
  "answer": "der",
  "practice": false
}
```

To change a grade with `/hard` or `/easy`, add a new entry with the same card and time, plus `"replaces"` set to the original entry's ID. Nothing in the log is ever edited.

### Sync

- Download the Gist, combine both logs, remove duplicate IDs, sort by time, then upload. Two devices used offline can then merge without losing reviews.
- Store the log in one file per month, to keep files small.
- Sync on opening the app, after a session, and on request.
- If sync fails, keep working locally and show a message. Never replace local data with an empty or unreadable download.
- Export and import work without a GitHub account.

### Privacy and security

- A "secret" Gist is unlisted, not truly private: anyone with its link can read it. Store only learning progress there.
- Use a GitHub token with Gist permission only and an expiry date. Enter it through `/settings` on each device. Never commit, log or export it.
- All project sites under `jalibakthermk.github.io` share one browser origin, so scripts on those sites could read this token. Do not load third-party scripts in this app, and avoid them on the other sites. A separate domain would remove this risk.

## 9. Content

- About 300 A1-A2 words in topics: daily life, work, housing, offices and forms, health, travel, small talk.
- Claude may draft entries. They start with `"checked": false`.
- Check article, plural and meaning against a trusted dictionary such as Duden or DWDS, or with a fluent speaker, before setting `"checked": true`.
- The released app shows only checked words.

## 10. Build order

1. **Audio test:** a single page that plays 5 German words on Jalib's phone. Decide whether the voice is good enough.
2. **Core:** content, grading, scheduling and tests, with 30 checked words.
3. **Daily use:** terminal interface with `/start`, `/play`, `/show`, `/hard`, `/easy`, `/stop` and `/help`, local storage, offline use, deployment. Start using it here.
4. **Tricky words,** the remaining commands except `/sync`, with export and import.
5. **Gist sync.**
6. **Full content:** grow to 300 checked words.

## 11. Version 1 is done when

- [ ] It installs on Jalib's phone and a session works in flight mode, apart from audio if the voice needs internet.
- [ ] A full session can be done on the phone without typing a slash command, and on a laptop without a mouse.
- [ ] Closing the app mid-session loses no completed answer.
- [ ] Reviews made offline on two devices both survive a sync.
- [ ] A failed sync does not change local data.
- [ ] Missing a week does not produce a session of more than 60 reviews.
- [ ] No token appears in the repo, logs or exported file.
- [ ] All 300 words are checked.

## 12. Left to the builder

Colours, symbols, file layout, wording of messages, and small library choices.
