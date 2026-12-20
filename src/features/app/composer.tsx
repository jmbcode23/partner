import { useEffect, type RefObject } from "react";
import { ArrowUp, CircleNotch, Microphone, Paperclip, Stop, Waveform } from "@phosphor-icons/react";
import { useVoiceCall, VoiceBar } from "@/features/assistant/voice-call";

const iconButton =
  "grid size-11 shrink-0 cursor-pointer place-items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50";

/** The note box: type, speak or talk with Partner. The new chat and every conversation share it. */
export function Composer({
  textareaRef,
  value,
  onChange,
  onSubmit,
  enterSends,
  placeholder,
  label,
  sendLabel,
  canSend,
  working,
  status,
  recording,
  micDisabled,
  onToggleRecording,
  onImportFile,
  onTalk,
}: {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  /** Enter alone sends; otherwise it takes Ctrl or ⌘ with Enter. */
  enterSends: boolean;
  placeholder: string;
  label: string;
  sendLabel: string;
  canSend: boolean;
  /** Partner is working on what was sent. */
  working: boolean;
  status: string;
  recording: boolean;
  micDisabled: boolean;
  onToggleRecording: () => void;
  onImportFile?: (file: File) => void;
  /** Starts a spoken conversation with Partner. */
  onTalk: () => void;
}) {
  const call = useVoiceCall();
  const talking = call?.active ?? false;

  // The box starts small and grows with what is typed.
  useEffect(() => {
    const box = textareaRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight}px`;
  }, [textareaRef, value]);

  return (
    <div className="overflow-hidden rounded-[26px] border border-border bg-card shadow-[0_6px_24px_color-mix(in_oklch,var(--foreground)_6%,transparent)] transition-colors focus-within:border-ring">
      {call && talking && <VoiceBar call={call} />}
      <textarea
        ref={textareaRef}
        rows={2}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        onKeyDown={(event) => {
          const send =
            event.key === "Enter" &&
            (event.metaKey || event.ctrlKey || (enterSends && !event.shiftKey));
          if (send && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (canSend) onSubmit();
          }
        }}
        placeholder={placeholder}
        aria-label={label}
        className="block max-h-[46dvh] w-full resize-none overflow-y-auto bg-transparent px-5 pb-1 pt-4 text-base leading-7 outline-hidden placeholder:text-muted-foreground"
      />
      <div className="flex items-center gap-1 px-2.5 pb-2.5 pt-1">
        {onImportFile && (
          <label
            title="Add a text file"
            className={`${iconButton} text-muted-foreground hover:bg-secondary hover:text-foreground focus-within:ring-2 focus-within:ring-ring`}
          >
            <Paperclip className="size-5" />
            <span className="sr-only">Import text</span>
            <input
              type="file"
              accept=".txt,.md,.text"
              className="sr-only"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) onImportFile(file);
                event.currentTarget.value = "";
              }}
            />
          </label>
        )}
        <button
          type="button"
          onClick={onToggleRecording}
          disabled={micDisabled || talking}
          aria-label={recording ? "Finish recording" : "Speak"}
          title={recording ? "Finish recording" : "Speak instead of typing"}
          className={`${iconButton} ${recording ? "bg-destructive/10 text-destructive" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
        >
          {recording ? <Stop className="size-5" /> : <Microphone className="size-5" />}
        </button>
        <p role="status" className="min-w-0 flex-1 truncate px-1 text-sm text-muted-foreground">
          {status}
        </p>
        {!talking && (
          <button
            type="button"
            onClick={onTalk}
            disabled={recording}
            className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            title="Ask out loud and hear the answer"
          >
            <Waveform className="size-5" />
            Talk
          </button>
        )}
        <button
          type="button"
          onClick={onSubmit}
          disabled={!canSend}
          aria-label={sendLabel}
          title={sendLabel}
          className={`${iconButton} bg-primary text-primary-foreground transition-[transform,opacity] duration-200 active:scale-95 disabled:bg-secondary disabled:text-muted-foreground disabled:opacity-100`}
        >
          {working ? (
            <CircleNotch className="size-5 animate-spin" weight="bold" />
          ) : (
            <ArrowUp className="size-5" weight="bold" />
          )}
        </button>
      </div>
    </div>
  );
}
