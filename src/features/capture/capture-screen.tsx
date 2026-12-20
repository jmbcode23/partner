import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArrowUp, CircleNotch, Microphone, Paperclip, Stop } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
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
import { getMissingActionFields } from "./action-fields";
import { clearNoteDraft, keepNoteDraft, readNoteDraft } from "./draft";

type Project = {
  id: string;
  name: string;
  durationDays: number | null;
  isIndefinite: boolean;
  createdAt: string;
};
type Priority = "high" | "normal" | "low";
type DraftAction = {
  title: string;
  detail: string;
  owner: string;
  dueAt: string;
  durationDays: string;
  priority: Priority;
  sourceExcerpt: string;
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
  const [text, setText] = useState("");
  const [projectId, setProjectId] = useState("");
  const [noteTitle, setNoteTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [actions, setActions] = useState<DraftAction[]>([]);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [mode, setMode] = useState<"note" | "ask">("note");
  const [asking, setAsking] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  const selectedProjectId = projectId || projects[0]?.id || "";
  const canWrite = guest || projects.length > 0;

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

  // "New chat" in the sidebar starts an empty note.
  useEffect(() => {
    function startOver() {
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

  function updateAction(index: number, patch: Partial<DraftAction>) {
    setActions((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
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
    setAnalyzing(true);
    try {
      const result = await appApi<Analysis>("/api/public/analyze", "POST", {
        text: text.trim(),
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
          durationDays:
            action.durationDays === null
              ? ""
              : String(Math.max(0.01, Math.round(action.durationDays * 100) / 100)),
          priority: action.priority,
          sourceExcerpt: action.sourceExcerpt,
        })),
      );
      const firstLine =
        text
          .trim()
          .split(/\r?\n/)
          .find((line) => line.trim().length > 2) ?? "Meeting notes";
      setNoteTitle(firstLine.replace(/^#+\s*/, "").slice(0, 100));
      setReviewOpen(true);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't make sense of that note. Your text is still here.",
      );
    } finally {
      setAnalyzing(false);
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
    void (mode === "ask" ? askPartner() : analyzeNote());
  }

  async function saveNote() {
    const missing = actions.findIndex((action) => getMissingActionFields(action).length > 0);
    if (missing !== -1) {
      toast.error(`Add an owner, due date, and time estimate for action ${missing + 1}.`);
      return;
    }
    if (!noteTitle.trim()) {
      toast.error("Give this note a short title.");
      return;
    }
    setSaving(true);
    try {
      const result = await appApi<NoteSaved>("/api/public/notes", "POST", {
        projectId: selectedProjectId,
        title: noteTitle.trim(),
        rawText: text.trim(),
        summary,
        actions: actions.map((action) => ({
          title: action.title,
          detail: action.detail,
          owner: action.owner.trim(),
          dueAt: new Date(action.dueAt).toISOString(),
          durationDays: Number(action.durationDays),
          priority: priorityNumber(action.priority),
          sourceExcerpt: action.sourceExcerpt,
        })),
      });
      setReviewOpen(false);
      setText("");
      setSummary("");
      setActions([]);
      void queryClient.invalidateQueries({ queryKey: ["actions"] });
      toast.success("Note saved with its action list.", {
        description: result.remindersScheduled
          ? "Your next steps are ready."
          : "Saved, but reminders couldn't be lined up. Edit an action later to try again.",
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't save this note. Your draft is still here.",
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
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error(
        "Voice recording isn't available in this browser. You can paste a transcript instead.",
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const preferred = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(
        (type) => MediaRecorder.isTypeSupported(type),
      );
      const recorder = new MediaRecorder(stream, preferred ? { mimeType: preferred } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        void transcribe(blob, recorder.mimeType.split(";")[0] ?? "audio/webm");
      };
      recorder.start();
      setRecording(true);
    } catch {
      toast.error("Microphone access was blocked. You can still paste notes or a transcript.");
    }
  }

  async function transcribe(blob: Blob, rawMimeType: string) {
    if (blob.size < 1024) {
      toast.error("That recording was too short. Try again with a longer note.");
      return;
    }
    if (blob.size > 675_000) {
      toast.error("That recording is too long to transcribe in one go. Try a shorter take.");
      return;
    }
    const mimeType = ["audio/webm", "audio/mp4", "audio/ogg"].includes(rawMimeType)
      ? rawMimeType
      : "audio/webm";
    setTranscribing(true);
    try {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      const result = await appApi<{ text: string }>("/api/public/transcribe", "POST", {
        audioBase64: btoa(binary),
        mimeType,
      });
      setText((current) => (current ? `${current}\n\n${result.text}` : result.text));
      toast.success("Transcript added to your note.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't transcribe that recording.");
    } finally {
      setTranscribing(false);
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

  const hasMissing = actions.some((action) => getMissingActionFields(action).length > 0);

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

      <div className="flex flex-1 flex-col justify-center pb-[10dvh] animate-in fade-in duration-500 motion-reduce:animate-none">
        <h1 className="text-balance text-center font-display text-[2rem] leading-[1.15] tracking-tight sm:text-[2.6rem]">
          {mode === "ask" ? "What do you want to know?" : "What came out of the meeting?"}
        </h1>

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
          <>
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
            <div className="mt-5 rounded-[26px] border border-border bg-card shadow-[0_6px_24px_color-mix(in_oklch,var(--foreground)_6%,transparent)] transition-colors focus-within:border-ring">
              <textarea
                ref={noteRef}
                rows={2}
                value={text}
                onChange={(event) => setText(event.currentTarget.value)}
                onKeyDown={(event) => {
                  const send =
                    event.key === "Enter" &&
                    (event.metaKey || event.ctrlKey || (mode === "ask" && !event.shiftKey));
                  if (send && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    if (!asking && !analyzing) submit();
                  }
                }}
                placeholder={
                  mode === "ask"
                    ? "Ask about a note, your priorities, or today…"
                    : "Paste or type your notes…"
                }
                aria-label={mode === "ask" ? "Your question" : "Meeting notes"}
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
                  disabled={transcribing}
                  aria-label={recording ? "Finish recording" : "Speak"}
                  title={recording ? "Finish recording" : "Speak your note"}
                  className={`grid size-11 place-items-center rounded-full transition-colors disabled:opacity-50 ${recording ? "bg-destructive/10 text-destructive" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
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
                        : asking
                          ? "Opening your conversation…"
                          : ""}
                </p>
                <button
                  type="button"
                  onClick={submit}
                  disabled={analyzing || asking || transcribing || !text.trim()}
                  aria-label={mode === "ask" ? "Ask" : "Get actions"}
                  title={mode === "ask" ? "Ask" : "Get actions"}
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-[transform,opacity] duration-200 active:scale-95 disabled:bg-secondary disabled:text-muted-foreground"
                >
                  {analyzing || asking ? (
                    <CircleNotch className="size-5 animate-spin" weight="bold" />
                  ) : (
                    <ArrowUp className="size-5" weight="bold" />
                  )}
                </button>
              </div>
            </div>
            <p className="mt-3 text-center text-xs leading-5 text-muted-foreground">
              {mode === "ask"
                ? "Partner answers from your saved notes and actions."
                : "Partner pulls out the actions and asks for any missing owner, due date or estimate."}
            </p>
          </>
        )}
      </div>

      <Drawer open={reviewOpen} onOpenChange={setReviewOpen}>
        <DrawerContent className="mx-auto max-h-[88dvh] max-w-3xl rounded-t-[28px] border-border bg-background px-5 pb-[max(env(safe-area-inset-bottom),16px)] sm:px-8">
          <DrawerHeader className="mx-auto w-full max-w-2xl px-0 text-left">
            <DrawerTitle className="font-display text-3xl">The important parts</DrawerTitle>
            <DrawerDescription className="leading-6">
              Check the summary and fill in anything the note didn’t say. Every action needs an
              owner, a due date, and an estimate.
            </DrawerDescription>
          </DrawerHeader>
          <div className="mx-auto w-full max-w-2xl overflow-y-auto pb-5">
            <Label htmlFor="note-title">Note title</Label>
            <Input
              id="note-title"
              value={noteTitle}
              onChange={(event) => setNoteTitle(event.currentTarget.value)}
              className="mt-2 h-11 rounded-control"
            />
            <div className="mt-5 rounded-2xl bg-secondary/75 p-4">
              <p className="text-sm font-medium text-muted-foreground">Summary</p>
              <p className="mt-2 text-sm leading-6">{summary}</p>
            </div>
            <div className="mt-6 flex items-end justify-between gap-4">
              <h3 className="font-display text-2xl">Action items</h3>
              <span className="text-xs text-muted-foreground">In priority order</span>
            </div>
            {actions.length === 0 ? (
              <p className="mt-4 rounded-xl bg-secondary/70 p-4 text-sm text-muted-foreground">
                No action items were found. You can still save the note.
              </p>
            ) : (
              <ol className="mt-3 divide-y divide-border">
                {actions.map((action, index) => {
                  const missing = getMissingActionFields(action);
                  const incomplete = missing.length > 0;
                  return (
                    <li key={`${action.title}-${index}`} className="py-5">
                      <div className="mb-3 flex items-start gap-3">
                        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold tabular-nums text-primary">
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold leading-6">{action.title}</p>
                          <p className="mt-1 text-sm leading-5 text-muted-foreground">
                            {action.detail}
                          </p>
                          {action.sourceExcerpt && (
                            <p className="mt-2 border-l-2 border-primary/25 pl-3 text-xs italic leading-5 text-muted-foreground">
                              “{action.sourceExcerpt}”
                            </p>
                          )}
                        </div>
                      </div>
                      {incomplete && (
                        <p className="mb-3 ml-10 text-sm font-medium text-primary">
                          {missing.includes("owner") && missing.includes("dueAt")
                            ? "Who owns this, and when is it due?"
                            : missing.includes("owner")
                              ? "Who owns this action?"
                              : missing.includes("dueAt")
                                ? "When is this due?"
                                : "How long will this take?"}
                        </p>
                      )}
                      <div className="grid gap-3 pl-10 sm:grid-cols-3">
                        <div>
                          <Label htmlFor={`owner-${index}`} className="text-xs">
                            Owner
                          </Label>
                          <Input
                            id={`owner-${index}`}
                            value={action.owner}
                            onChange={(event) =>
                              updateAction(index, { owner: event.currentTarget.value })
                            }
                            placeholder="Name"
                            className="mt-1 h-10 rounded-control"
                          />
                        </div>
                        <div>
                          <Label htmlFor={`due-${index}`} className="text-xs">
                            Due date
                          </Label>
                          <Input
                            id={`due-${index}`}
                            type="datetime-local"
                            value={action.dueAt}
                            onChange={(event) =>
                              updateAction(index, { dueAt: event.currentTarget.value })
                            }
                            className="mt-1 h-10 rounded-control"
                          />
                        </div>
                        <div>
                          <Label htmlFor={`duration-${index}`} className="text-xs">
                            Time needed (days)
                          </Label>
                          <Input
                            id={`duration-${index}`}
                            type="number"
                            min="0.01"
                            step="any"
                            value={action.durationDays}
                            onChange={(event) =>
                              updateAction(index, { durationDays: event.currentTarget.value })
                            }
                            placeholder="e.g. 2"
                            className="mt-1 h-10 rounded-control"
                          />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            {hasMissing && (
              <p role="status" className="mt-3 text-sm text-primary">
                Add every missing detail before saving these actions.
              </p>
            )}
          </div>
          <DrawerFooter className="mx-auto w-full max-w-2xl flex-row gap-3 border-t border-border px-0 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReviewOpen(false)}
              className="min-h-12 flex-1 rounded-control"
            >
              Keep editing note
            </Button>
            <Button
              type="button"
              onClick={saveNote}
              disabled={saving || hasMissing}
              className="min-h-12 flex-1 rounded-control"
            >
              {saving ? "Saving…" : "Save note and actions"}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
