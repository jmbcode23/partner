# Partner

Partner turns meeting notes, voice-note transcripts and other messy text into a short summary and a prioritised list of action items, then keeps those actions in one place so you can see what is due, what is done and what matters most.

Built by Jonathan Milolo Beya as a mini project for a Junior Developer application at The Innoverse.

## What it does

- **Makes sense of notes.** Paste text, import a text file, or speak. Partner returns a summary and action items in priority order, each with the line of the note it came from.
- **Never saves a half-defined action.** Every action needs an owner, a due date and a time estimate. When the note does not give one, Partner asks for it before saving instead of inventing it.
- **Keeps you organised.** One action list across all notes, filtered by All, Past due, Due and Done, grouped by project. Past-due work is marked in red.
- **Projects.** A project has a name and a planned length in days, or runs indefinitely.
- **Ask Partner.** From New chat, separate saved conversations (kept only once a question is sent) that answer questions about past notes, plan your day and set priorities.
- **Installable.** A PWA that can be added to the Home Screen on Android and on iPhone (iOS 16.4 or later for push notifications).

## Sample notes

Three sets of notes used to test the app are in [`samples/`](samples):

| File | Style |
| --- | --- |
| `notes-messy.txt` | Messy, unstructured meeting notes |
| `notes-organized.md` | Organised notes with named owners and dates |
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
bun run dev     # start the app
bun run test    # unit tests
bun run lint    # ESLint
```

Stack: TypeScript, React, TanStack Start, Tailwind CSS, Lovable Cloud (database and sign-in) and the Lovable AI Gateway.

## Secrets

No private keys are in this repository. The `.env` file holds only the public backend address and publishable key, which are safe to ship to the browser. Private keys (AI gateway, push delivery) live in the hosting environment's secrets.

## Status

Due-date push reminders (the morning of the due date, and daily from the estimated duration before it) and Google Meet notes import are not finished yet.
