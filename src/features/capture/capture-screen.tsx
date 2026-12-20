import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArrowUp, CircleNotch, Microphone, Paperclip, Stop } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { appApi } from "@/features/app/api";
import { NEW_NOTE_EVENT, ShellTop } from "@/features/app/app-shell";
import { projectsQueryOptions } from "@/features/app/queries";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { conversationTitle, holdFirstQuestion } from "@/features/assistant/first-question";
import { timeNeededFor, timeNeededLabel } from "@/features/actions/time-needed";
import { getMissingActionFields, type DraftAction, type Priority } from "./action-fields";
import { joinSpoken, startDictation, type Dictation } from "./dictation";
import { clearNoteDraft, keepNoteDraft, readNoteDraft } from "./draft";
import { formatDue, NoteThread, type Exchange, type SavedNote } from "./note-thread";

type Project = {
  id: string;
  name: string;
  durationDays: number | null;
  isIndefinite: boolean;
  createdAt: string;
};
type Analysis = {
  summary: string;
  actions: {
    title: string;
    detail: string;
    owner: string | null;
    dueAt: string | null;
    durationDays: number | null;
    priority: Priority;
    sourceExcerpt: string;
  }[];
};
type NoteSaved = { noteId: string; remindersScheduled: boolean };
type DetailUpdates = {
  updates: {
    index: number;
    owner: string | null;
    dueAt: string | null;
    durationDays: number | null;
  }[];
  message: string;
};

function localDateTime(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
function todayLocal(): string {
  const local = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}
/** Time needed follows the due date: an action due today needs half a day. */
function withTimeRule(action: DraftAction): DraftAction {
  return {
    ...action,
    durationDays: timeNeededFor(
      action.durationDays,
      action.dueAt.slice(0, 10) || null,
      todayLocal(),
    ),
  };
}
function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
/** Writes down one piece of a recording. */
async function transcribePiece(audio: Blob, rawMimeType: string): Promise<string> {
  const mimeType = ["audio/webm", "audio/mp4", "audio/ogg"].includes(rawMimeType)
    ? rawMimeType
    : "audio/webm";
  const bytes = new Uint8Array(await audio.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const result = await appApi<{ text: string }>("/api/public/transcribe", "POST", {
    audioBase64: btoa(binary),
    mimeType,
  });
  return result.text;
}
function priorityNumber(priority: Priority): number {
  return priority === "high" ? 1 : priority === "normal" ? 2 : 3;
}

export function CaptureScreen() {
  const { data: projectResult } = useSuspenseQuery(projectsQueryOptions());
  return <CaptureView projects={projectResult.projects} />;
}

/** The note screen. Visitors who are not signed in see it too, and are sent to sign in when they use it. */
export function CaptureView({ projects, guest = false }: { projects: Project[]; guest?: boolean }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [typed, setText] = useState("");
  // Words being heard right now, shown in the box before they settle.
  const [interim, setInterim] = useState("");
  const text = joinSpoken(typed, interim);
  const [projectId, setProjectId] = useState("");
  // The note as it was sent; while it is set, the answer shows above the box.
  const [note, setNote] = useState<string | null>(null);
  const [summary, setSummary] = useState("");
  const [estimates, setActions] = useState<DraftAction[]>([]);
  const actions = estimates.map(withTimeRule);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [saved, setSaved] = useState<SavedNote | null>(null);
  const [filling, setFilling] = useState(false);
  const [mode, setMode] = useState<"note" | "ask">("note");
  const [asking, setAsking] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [pendingPieces, setPendingPieces] = useState(0);
  const transcribing = pendingPieces > 0;
  const [saving, setSaving] = useState(false);
  const [recording, setRecording] = useState(false);
  // True while words stream into the box as they are spoken.
  const [live, setLive] = useState(false);
  const dictationRef = useRef<Dictation | null>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const boxTopRef = useRef<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const selectedProjectId = projectId || projects[0]?.id || "";
  const canWrite = guest || projects.length > 0;
  const projectName = projects.find((project) => project.id === selectedProjectId)?.name ?? "";
  // While details are still open, what is typed answers Partner's questions.
  const answering = note !== null && !saved && !analyzing && actions.length > 0;
  const busy = analyzing || asking || filling || saving;

  // A note typed before signing in is waiting here afterwards.
  useEffect(() => {
    const draft = readNoteDraft();
    if (!draft) return;
    setText((current) => current || draft);
    if (!guest && canWrite) clearNoteDraft();
  }, [guest, canWrite]);

  // The note box starts small and grows with what is typed.
  useEffect(() => {
    const box = noteRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight}px`;
  }, [text]);

  // The box slides from the middle of the screen to the bottom when a note is sent, and back.
  const docked = note !== null;
  useLayoutEffect(() => {
    const box = boxRef.current;
    const from = boxTopRef.current;
    boxTopRef.current = null;
    if (!box || from === null || prefersReducedMotion()) return;
    const delta = from - box.getBoundingClientRect().top;
    if (Math.abs(delta) < 4) return;
    box.animate([{ transform: `translateY(${delta}px)` }, { transform: "translateY(0)" }], {
      duration: 550,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    });
  }, [docked]);

  // Keep the newest part of the answer in view.
  useEffect(() => {
    if (note === null) return;
    endRef.current?.scrollIntoView({
      block: "end",
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, [note, analyzing, exchanges, saved]);

  function endListening(how: "stop" | "cancel") {
    dictationRef.current?.[how]();
    dictationRef.current = null;
    setRecording(false);
    setInterim("");
  }
  // Leaving the screen switches the microphone off.
  useEffect(() => () => dictationRef.current?.cancel(), []);

  function rememberBoxPosition() {
    boxTopRef.current = boxRef.current?.getBoundingClientRect().top ?? null;
  }

  function clearAnswer() {
    setNote(null);
    setSummary("");
    setActions([]);
    setExchanges([]);
    setSaved(null);
  }

  // "New chat" in the sidebar starts an empty note.
  useEffect(() => {
    function startOver() {
      dictationRef.current?.cancel();
      dictationRef.current = null;
      setRecording(false);
      setInterim("");
      rememberBoxPosition();
      clearAnswer();
      setText("");
      clearNoteDraft();
      noteRef.current?.focus();
    }
    window.addEventListener(NEW_NOTE_EVENT, startOver);
    return () => window.removeEventListener(NEW_NOTE_EVENT, startOver);
  }, []);

  function askToSignIn(reason: string) {
    keepNoteDraft(text);
    toast.message(reason, {
      description: text.trim() ? "Your note will be waiting for you." : undefined,
    });
    void navigate({ to: "/auth" });
  }

  async function analyzeNote() {
    if (guest) {
      askToSignIn("Sign in to turn this note into actions.");
      return;
    }
    if (!selectedProjectId) {
      toast.error("Create a project before saving a note.");
      return;
    }
    if (text.trim().length < 20) {
      toast.error("Add a little more of the meeting note first.");
      return;
    }
    const submitted = text.trim();
    rememberBoxPosition();
    clearAnswer();
    setNote(submitted);
    setText("");
    setAnalyzing(true);
    try {
      const result = await appApi<Analysis>("/api/public/analyze", "POST", {
        text: submitted,
        localToday: todayLocal(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      });
      setSummary(result.summary);
      setActions(
        result.actions.map((action) => ({
          title: action.title,
          detail: action.detail,
          owner: action.owner ?? "",
          dueAt: localDateTime(action.dueAt),
          durationDays: action.durationDays,
          priority: action.priority,
          sourceExcerpt: action.sourceExcerpt,
        })),
      );
    } catch (error) {
      rememberBoxPosition();
      clearAnswer();
      setText(submitted);
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't make sense of that note. Your text is still here.",
      );
    } finally {
      setAnalyzing(false);
    }
  }

  // A typed or spoken answer fills in what the note left out, or corrects a detail.
  async function answerDetails() {
    const reply = text.trim();
    if (!reply) return;
    setText("");
    setFilling(true);
    setExchanges((current) => [...current, { reply, changes: [], message: "", pending: true }]);
    const finish = (patch: Partial<Exchange>) =>
      setExchanges((current) =>
        current.map((item, index) =>
          index === current.length - 1 ? { ...item, ...patch, pending: false } : item,
        ),
      );
    try {
      const result = await appApi<DetailUpdates>("/api/public/action-details", "POST", {
        reply,
        localToday: todayLocal(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        actions: actions.map((action) => ({
          title: action.title,
          owner: action.owner.trim() || null,
          dueAt: action.dueAt ? new Date(action.dueAt).toISOString() : null,
          durationDays: action.durationDays,
        })),
      });
      const next = [...estimates];
      const changes: string[] = [];
      for (const update of result.updates) {
        const before = next[update.index];
        if (!before) continue;
        const after = {
          ...before,
          owner: update.owner ?? before.owner,
          dueAt: update.dueAt ? localDateTime(update.dueAt) : before.dueAt,
          durationDays: update.durationDays ?? before.durationDays,
        };
        const effectiveBefore = withTimeRule(before);
        const effectiveAfter = withTimeRule(after);
        const parts = [
          after.owner !== before.owner ? `owner ${after.owner}` : "",
          after.dueAt !== before.dueAt ? `due ${formatDue(after.dueAt)}` : "",
          effectiveAfter.durationDays !== null &&
          effectiveAfter.durationDays !== effectiveBefore.durationDays
            ? `needs ${timeNeededLabel(effectiveAfter.durationDays)}`
            : "",
        ].filter(Boolean);
        next[update.index] = after;
        if (!parts.length) continue;
        changes.push(`${after.title}: ${parts.join(", ")}`);
      }
      setActions(next);
      finish({
        changes,
        message:
          result.message ||
          (changes.length
            ? ""
            : "I couldn’t match that to an action. Try naming it, like “the check-in is due Friday”."),
      });
    } catch (error) {
      finish({
        message:
          error instanceof Error ? error.message : "Couldn’t read that answer. Please try again.",
      });
    } finally {
      setFilling(false);
    }
  }

  // Nothing is saved until the question is sent: the conversation starts with it.
  async function askPartner() {
    if (guest) {
      askToSignIn("Sign in to ask Partner.");
      return;
    }
    const question = text.trim();
    if (!question) return;
    setAsking(true);
    try {
      const created = await appApi<{ id: string }>("/api/public/conversations", "POST", {
        title: conversationTitle(question),
      });
      holdFirstQuestion(created.id, question);
      setText("");
      await navigate({ to: "/assistant/$threadId", params: { threadId: created.id } });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't send that. Your question is still here.",
      );
    } finally {
      setAsking(false);
    }
  }

  function submit() {
    // Sending ends the listening; what was heard so far goes with it.
    if (recording) {
      setText(text);
      endListening("cancel");
    }
    if (answering) void answerDetails();
    else if (mode === "ask" && note === null) void askPartner();
    else void analyzeNote();
  }

  async function saveNote() {
    if (note === null || saved) return;
    const missing = actions.findIndex((action) => getMissingActionFields(action).length > 0);
    if (missing !== -1) {
      toast.error(`Action ${missing + 1} still needs an owner, due date or time needed.`);
      return;
    }
    const firstLine = note.split(/\r?\n/).find((line) => line.trim().length > 2) ?? "";
    setSaving(true);
    try {
      const result = await appApi<NoteSaved>("/api/public/notes", "POST", {
        projectId: selectedProjectId,
        title:
          firstLine
            .replace(/^#+\s*/, "")
            .trim()
            .slice(0, 100) || "Meeting notes",
        rawText: note,
        summary,
        actions: actions.map((action) => ({
          title: action.title,
          detail: action.detail,
          owner: action.owner.trim(),
          dueAt: new Date(action.dueAt).toISOString(),
          durationDays: action.durationDays,
          priority: priorityNumber(action.priority),
          sourceExcerpt: action.sourceExcerpt,
        })),
      });
      setSaved({ count: actions.length, remindersScheduled: result.remindersScheduled });
      void queryClient.invalidateQueries({ queryKey: ["actions"] });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't save this note. Nothing was lost.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleRecording() {
    if (guest) {
      askToSignIn("Sign in to record a voice note.");
      return;
    }
    if (recording) {
      endListening("stop");
      return;
    }
    try {
      setLive(false);
      const dictation = await startDictation(
        {
          onInterim: setInterim,
          onFinal: (words) => setText((current) => joinSpoken(current, words)),
          onMode: setLive,
          onPending: setPendingPieces,
          onEnd: (message) => {
            dictationRef.current = null;
            setRecording(false);
            setInterim("");
            if (message) toast.error(message);
          },
        },
        transcribePiece,
      );
      dictationRef.current = dictation;
      setRecording(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't start listening.");
    }
  }

  function importText(file: File | undefined) {
    if (!file) return;
    void file
      .text()
      .then((content) => {
        setText((current) => (current ? `${current}\n\n${content}` : content));
        toast.success("Text added to your note.");
      })
      .catch(() => toast.error("Couldn't read that text file."));
  }

  return (
    <>
      {!guest && canWrite && mode === "note" && (
        <ShellTop>
          <div className="flex min-w-0 items-center gap-2">
            <Label htmlFor="capture-project" className="shrink-0 text-sm text-muted-foreground">
              Save under
            </Label>
            <Select value={selectedProjectId} onValueChange={setProjectId}>
              <SelectTrigger
                id="capture-project"
                className="h-10 min-w-0 max-w-[220px] gap-2 rounded-full bg-card px-4 font-medium"
              >
                <SelectValue placeholder="Choose a project" />
              </SelectTrigger>
              <SelectContent>
                {projects.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </ShellTop>
      )}

      <div
        className={`flex flex-1 flex-col ${note === null ? "justify-center pb-[10dvh] animate-in fade-in duration-500 motion-reduce:animate-none" : ""}`}
      >
        {note === null ? (
          <h1 className="text-balance text-center font-display text-[2rem] leading-[1.15] tracking-tight sm:text-[2.6rem]">
            {mode === "ask" ? "What do you want to know?" : "What came out of the meeting?"}
          </h1>
        ) : (
          <NoteThread
            note={note}
            analyzing={analyzing}
            summary={summary}
            actions={actions}
            exchanges={exchanges}
            saved={saved}
            saving={saving}
            projectName={projectName}
            onSave={() => {
              void saveNote();
            }}
          />
        )}

        {!canWrite ? (
          <div className="mt-6 text-center">
            <p className="text-[15px] leading-7 text-muted-foreground">
              Notes and their actions are kept by project, so start with one.
            </p>
            <Button asChild className="mt-5 h-11 rounded-full px-5">
              <Link to="/projects">Create your first project</Link>
            </Button>
          </div>
        ) : (
          <div
            ref={boxRef}
            className={note === null ? "" : "sticky bottom-0 -mb-6 bg-background pb-4 pt-2"}
          >
            {note === null && (
              <div className="mt-5 flex justify-center">
                <div
                  role="group"
                  aria-label="What Partner should do"
                  className="inline-flex rounded-full bg-secondary p-1"
                >
                  {(["note", "ask"] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={mode === option}
                      onClick={() => {
                        setMode(option);
                        noteRef.current?.focus();
                      }}
                      className={`h-11 rounded-full px-4 text-sm font-medium transition-colors md:h-9 ${mode === option ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      {option === "note" ? "Notes to actions" : "Ask a question"}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div
              className={`${note === null ? "mt-5" : ""} rounded-[26px] border border-border bg-card shadow-[0_6px_24px_color-mix(in_oklch,var(--foreground)_6%,transparent)] transition-colors focus-within:border-ring`}
            >
              <textarea
                ref={noteRef}
                rows={2}
                value={text}
                onChange={(event) => {
                  setText(event.currentTarget.value);
                  // Typing over words still being heard keeps the typed version.
                  if (interim) {
                    setInterim("");
                    dictationRef.current?.reset();
                  }
                }}
                onKeyDown={(event) => {
                  const send =
                    event.key === "Enter" &&
                    (event.metaKey ||
                      event.ctrlKey ||
                      ((answering || (mode === "ask" && note === null)) && !event.shiftKey));
                  if (send && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    if (!busy && !transcribing && !(recording && !live) && text.trim()) submit();
                  }
                }}
                placeholder={
                  answering
                    ? "Answer here, or tap the mic and say it…"
                    : note !== null
                      ? "Paste or type another note…"
                      : mode === "ask"
                        ? "Ask about a note, your priorities, or today…"
                        : "Paste or type your notes…"
                }
                aria-label={
                  answering
                    ? "Your answer"
                    : mode === "ask" && note === null
                      ? "Your question"
                      : "Meeting notes"
                }
                className="block max-h-[46dvh] w-full resize-none overflow-y-auto bg-transparent px-5 pb-1 pt-4 text-base leading-7 outline-hidden placeholder:text-muted-foreground"
              />
              <div className="flex items-center gap-1 px-2.5 pb-2.5 pt-1">
                <label
                  title="Add a text file"
                  className="grid size-11 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-within:ring-2 focus-within:ring-ring"
                >
                  <Paperclip className="size-5" />
                  <span className="sr-only">Import text</span>
                  <input
                    type="file"
                    accept=".txt,.md,.text"
                    className="sr-only"
                    onChange={(event) => {
                      importText(event.currentTarget.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    void toggleRecording();
                  }}
                  disabled={transcribing && !recording}
                  aria-label={recording ? "Finish recording" : "Speak"}
                  title={recording ? "Finish recording" : "Speak your note"}
                  className={`grid size-11 cursor-pointer place-items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${recording ? "bg-destructive/10 text-destructive" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
                >
                  {recording ? <Stop className="size-5" /> : <Microphone className="size-5" />}
                </button>
                <p
                  role="status"
                  className="min-w-0 flex-1 truncate px-1 text-sm text-muted-foreground"
                >
                  {recording
                    ? "Listening…"
                    : transcribing
                      ? "Writing it down…"
                      : analyzing
                        ? "Reading your note…"
                        : filling
                          ? "Updating the actions…"
                          : asking
                            ? "Opening your conversation…"
                            : ""}
                </p>
                <button
                  type="button"
                  onClick={submit}
                  disabled={busy || transcribing || (recording && !live) || !text.trim()}
                  aria-label={
                    answering
                      ? "Send answer"
                      : mode === "ask" && note === null
                        ? "Ask"
                        : "Get actions"
                  }
                  title={
                    answering
                      ? "Send answer"
                      : mode === "ask" && note === null
                        ? "Ask"
                        : "Get actions"
                  }
                  className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground transition-[transform,opacity] duration-200 active:scale-95 disabled:cursor-not-allowed disabled:bg-secondary disabled:text-muted-foreground"
                >
                  {analyzing || asking || filling ? (
                    <CircleNotch className="size-5 animate-spin" weight="bold" />
                  ) : (
                    <ArrowUp className="size-5" weight="bold" />
                  )}
                </button>
              </div>
            </div>
            {note === null && (
              <p className="mt-3 text-center text-xs leading-5 text-muted-foreground">
                {mode === "ask"
                  ? "Partner answers from your saved notes and actions."
                  : "Partner pulls out the actions and asks about any missing owner, due date or time needed."}
              </p>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>
    </>
  );
}
