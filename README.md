# Partner

Partner turns meeting notes, voice-note transcripts and other messy text into a short summary and a prioritised list of action items, then keeps those actions in one place so you can see what is due, what is done and what matters most.

Built by Jonathan Milolo Beya as a mini project for a Junior Developer application at The Innoverse.

Live app: https://partner.tenancyco.app

## What it does

- **Makes sense of notes.** Paste text, import a text file, or speak (your words appear in the box as you talk, with no length limit). Partner returns a summary and action items in priority order, on the same screen, like a conversation.
- **Never saves a half-defined action.** Every action needs an owner, a due date and a time estimate. When the note does not give one, Partner asks for it under "Next steps" and you answer by typing or speaking. It never invents the missing value, and nothing is saved until you press Save.
- **Keeps you organised.** One action list across all notes, filtered by All, Past due, Due and Done, grouped by project. Past-due work is marked in red.
- **Projects.** A project has a name and a planned length in days, or runs indefinitely.
- **Ask Partner.** Saved conversations that answer questions about your notes, projects and actions: "What projects are we tracking?", "What is due today?", "Which item matters most in this project?". Partner can also act when asked: create a project, or mark an item as done.
- **Talk.** A spoken conversation: ask out loud, Partner answers out loud and listens again.
- **Reminders.** A push notification at 8:00 on each reminder day and again at 12:00 on the due date, sent only if the action is still not done.
- **Installable.** A PWA that can be added to the Home Screen on Android and on iPhone (iOS 16.4 or later for push notifications).

## Sample notes

Three sets of notes used to test the app are in [`samples/`](samples):

| File                         | Style                                                            |
| ---------------------------- | ---------------------------------------------------------------- |
| `notes-messy.txt`            | Messy, unstructured meeting notes                                |
| `notes-organized.md`         | Organised notes with named owners and dates                      |
| `notes-voice-transcript.txt` | A voice-note transcript with an action that has no owner or date |

## Structure

Code is grouped by feature (domain colocation):

```text
src/features/   auth, capture, actions, projects, assistant, profile, reminders, app (shared shell, API client, queries)
src/routes/     pages, and the API endpoints under src/routes/api/public
samples/        the three sample notes
drizzle/        database migrations
```

## Running it

```sh
bun install
cp .env.example .env   # then fill in your own backend's public values
bun run dev            # start the app
bun run test           # unit tests (63)
bun run lint           # ESLint
```

Stack: TypeScript, React, TanStack Start, Tailwind CSS, Lovable Cloud (database and sign-in) and the Lovable AI Gateway.

The AI features (summaries, answers, transcription, Talk) and push delivery need private keys that are set in the hosting environment, so a fresh local clone shows the screens but cannot analyse a note until those are provided. The quickest way to try everything is the live app above.

## Decisions I made, and why

- **No half-defined actions.** The brief's hard case is a note with no clear owner or date. I decided the app must never guess: it lists what is missing as questions under "Next steps" and waits for my answer and for me to press Save. A wrong owner or date in a to-do list is worse than a question.
- **As little typing as possible.** My idea is to always decrease friction so that the user makes as little effort as possible. Some people are just not much into typing and clicking around. That is why I added the voice note as well as the talk. Missing details are answered by typing or speaking a sentence ("give the second one a due date of Friday"), not by filling in form fields. Speaking a note shows the words live.
- **The answer stays on the same screen.** I decided to go for a design that is familiar to most people, which will make them comfortable using it. They won't have to figure out much because they are already used to the design of those AI tools. The first version opened a pop-up with the result. I replaced it with a conversation layout (note at the top, answer under it, the box back at the bottom), because that is how I already work with chat tools.
- **Time needed is 0.5 or whole days.** Estimates such as 0.1 or 0.7 days are false precision. Anything due today is 0.5.
- **Projects as the organising unit.** Actions from every note live in one list, grouped by projects I create, with All / Past due / Due / Done filters and red for past due. That answers "what is due, what is done, what matters most" at a glance.
- **Reminders re-check before sending.** Every morning at 8:00 a.m., the app sends a push notification for all the actions that are pending. And if there is an action that is due on the current day, there is a second reminder that is sent at 12:00 during the day. But the notifications only go out after checking if that specific action item is still not done. Each reminder looks at the action again just before it goes out and sends nothing if it is done. Each action has its own scheduled runs, instead of a job that polls the whole database.
- **One brain for typing and talking.** Typed and spoken questions go through the same code (`askPartner`), and anything Partner changes goes through one small set of tools that use the signed-in person's own database access. Voice and chat cannot drift apart, and Partner cannot touch another account's data.
- **Installable web app instead of a native app.** I believe that the mobile app will be more suitable in this case because people always have their phones with them, so it's easy to reach and they use it a lot. So if there's a place that should help them organize themselves and set up reminders, it is their phone. However, I did not know if you are using an iPhone to test or an Android. That is why instead of building a mobile app, I went for a web app with progressive web app functionality. I do not have a paid Apple Developer account, so a PWA with web push was the way to reach both Android and iPhone.
- **The browser never holds the AI key.** All AI calls happen on the server; a voice call must prove who is signed in before the paid session opens.

## How I used AI

**In the product** (through the Lovable AI Gateway):

| Job                                                                 | Model                   |
| ------------------------------------------------------------------- | ----------------------- |
| Summary and action items from a note; Partner's answers and changes | `openai/gpt-6.1-sol`    |
| Filling in details from a typed or spoken answer                    | `openai/gpt-6-astra`    |
| Speech to text                                                      | `openai/gpt-transcribe` |
| Spoken conversation (Talk)                                          | `openai/gpt-live-1.1`   |

The model's output is not trusted as it comes: it is validated against a schema, the time-needed and due-date rules are applied in ordinary code, and Partner can only change data through two narrow tools (create a project, set an action's status), each safe to repeat.

**While building it.** I built Partner with [Lovable](https://lovable.dev), an AI coding agent, by describing what I wanted in plain language and with screenshots, trying each result in the preview, and correcting it. The AI wrote the code; the product decisions above are mine. To check its work:

- Every rule I care about has a unit test written from my own words (63 tests: time needed, reminder times, due-today handling, duplicate projects, and more).
- After each larger change a separate AI code review read the diff. It found real problems, described below.
- Changes were tried in a browser before being accepted.

## Where the AI got it wrong, and what I did

**Time estimates.** The first version let the model return any number of days, so an action was saved with a time needed of 0.04 days. Nobody plans in 0.04 days. I set a rule: only 0.5 or whole days, never below 0.5, and anything due today is 0.5. The rule now lives in one small file (`src/features/actions/time-needed.ts`) with tests, the model's number is rounded through it instead of being trusted, and the one bad saved action was corrected.

Fixing that exposed a second mistake, which the independent review caught: "due today" was worked out in UTC, not in my time zone, so late in the evening in Johannesburg an action due today could be treated as due tomorrow. It now uses the person's local day, with tests around the day boundary.

Other things I had to send back:

- The first design looked generic and AI-generated (fonts, violet accent, outline icons). I rejected it and asked for the sidebar layout the app has now.
- Recordings were capped at about a minute with a "recording is too long" message. I had the limit removed; audio is now handled in short overlapping pieces.
- When Partner learned to create projects, the review showed two requests arriving together could create the same project twice. The database now refuses a duplicate name; eight simultaneous requests produce exactly one project.

## What I would improve with more time

- Add Google Meet import, so meeting notes arrive without copy and paste.
- Let Partner do more by voice: change a due date, reassign an owner, add an action, with an Undo after each change.
- A calendar view and a "today" summary each morning.
- End-to-end tests that run the three sample notes through the real model and check the result, so a model change cannot quietly lower quality.

## Secrets

No private keys are in this repository. The committed `.env` holds only public, browser-safe values (the backend address, its publishable key and the public web-push configuration); these are shipped to every visitor's browser by design, and the data is protected by per-account access rules in the database. Private keys (AI gateway, push delivery) live only in the hosting environment's secrets. `.env.example` lists every variable.
