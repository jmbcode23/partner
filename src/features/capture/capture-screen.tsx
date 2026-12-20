import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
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
import { Composer } from "@/features/app/composer";
import { projectsQueryOptions } from "@/features/app/queries";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { conversationTitle, holdFirstQuestion } from "@/features/assistant/first-question";
import { useVoiceCall } from "@/features/assistant/voice-call";
import { timeNeededFor, timeNeededLabel } from "@/features/actions/time-needed";
import { getMissingActionFields, type DraftAction, type Priority } from "./action-fields";
import { clearNoteDraft, keepNoteDraft, readNoteDraft } from "./draft";
import { formatDue, NoteThread, type Exchange, type SavedNote } from "./note-thread";
import { useDictation } from "./use-dictation";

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
  const dictation = useDictation();
  const { text, setText, recording, live, transcribing } = dictation;
  const call = useVoiceCall();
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
  const [saving, setSaving] = useState(false);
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
  }, [guest, canWrite, setText]);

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
      dictation.cancel();
      rememberBoxPosition();
      clearAnswer();
      setText("");
      clearNoteDraft();
      noteRef.current?.focus();
    }
    window.addEventListener(NEW_NOTE_EVENT, startOver);
    return () => window.removeEventListener(NEW_NOTE_EVENT, startOver);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cancelling only touches refs and setters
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
    dictation.settle();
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

  function toggleRecording() {
    if (guest) {
      askToSignIn("Sign in to record a voice note.");
      return;
    }
    void dictation.toggle();
  }

  function talk() {
    if (!call) {
      askToSignIn("Sign in to talk with Partner.");
      return;
    }
    call.start(null);
  }

  function importText(file: File) {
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
            <div className={note === null ? "mt-5" : ""}>
              <Composer
                textareaRef={noteRef}
                value={text}
                onChange={dictation.type}
                onSubmit={submit}
                enterSends={answering || (mode === "ask" && note === null)}
                placeholder={
                  answering
                    ? "Answer here, or tap the mic and say it…"
                    : note !== null
                      ? "Paste or type another note…"
                      : mode === "ask"
                        ? "Ask about a note, your priorities, or today…"
                        : "Paste or type your notes…"
                }
                label={
                  answering
                    ? "Your answer"
                    : mode === "ask" && note === null
                      ? "Your question"
                      : "Meeting notes"
                }
                sendLabel={
                  answering
                    ? "Send answer"
                    : mode === "ask" && note === null
                      ? "Ask"
                      : "Get actions"
                }
                canSend={!busy && !transcribing && !(recording && !live) && Boolean(text.trim())}
                working={analyzing || asking || filling}
                status={
                  recording
                    ? "Listening…"
                    : transcribing
                      ? "Writing it down…"
                      : analyzing
                        ? "Reading your note…"
                        : filling
                          ? "Updating the actions…"
                          : asking
                            ? "Opening your conversation…"
                            : ""
                }
                recording={recording}
                micDisabled={transcribing && !recording}
                onToggleRecording={toggleRecording}
                onImportFile={importText}
                onTalk={talk}
              />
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
