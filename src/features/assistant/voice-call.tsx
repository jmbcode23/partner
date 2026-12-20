import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MicrophoneSlash, Microphone, PhoneX, SpeakerHigh } from "@phosphor-icons/react";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { supabase } from "@/integrations/supabase/client";
import { NEW_NOTE_EVENT } from "@/features/app/app-shell";
import { messagesQueryOptions, type MessageRecord } from "@/features/app/queries";
import { callMayContinue, readExchange } from "./voice-events";

/** What is happening in the spoken conversation right now. */
type Phase = "connecting" | "listening" | "thinking" | "speaking" | "ending";

type VoiceCall = {
  /** True from the moment Talk is pressed until the call has ended. */
  active: boolean;
  phase: Phase;
  /** The person's words as they are heard. */
  heard: string;
  muted: boolean;
  playbackBlocked: boolean;
  /** Starts talking; with no conversation, one is saved once Partner has answered. */
  start: (conversationId: string | null) => void;
  stop: () => void;
  setMuted: (muted: boolean) => void;
  resumePlayback: () => void;
};

const VoiceCallContext = createContext<VoiceCall | null>(null);

/** The spoken conversation, or null for visitors who are not signed in. */
export function useVoiceCall(): VoiceCall | null {
  return useContext(VoiceCallContext);
}

function localToday(): string {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/**
 * Owns the one spoken conversation for the signed-in screens. It sits above the screens so the
 * call carries on when a new conversation opens under it.
 */
export function VoiceCallProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [phase, setPhase] = useState<Phase>("connecting");
  const [heard, setHeard] = useState("");
  // Where the call belongs: the screen it started on, then its conversation.
  const [startPath, setStartPath] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const opening = useRef(false);
  const quiet = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const onEvent = useCallback(
    (event: LiveEvent) => {
      if (event.type === "app.connected") setPhase("listening");
      else if (event.type === "app.stopping") setPhase("ending");
      else if (event.type === "app.delegation.pending") setPhase("thinking");
      else if (event.type === "session.input_transcript.delta") {
        if (typeof event["delta"] === "string") {
          const delta = event["delta"];
          setHeard((current) => (current + delta).slice(-400));
        }
        setPhase((current) => (current === "thinking" ? current : "listening"));
      } else if (event.type === "session.output_transcript.delta") {
        setHeard("");
        setPhase("speaking");
        clearTimeout(quiet.current);
        quiet.current = setTimeout(
          () => setPhase((current) => (current === "speaking" ? "listening" : current)),
          1800,
        );
      } else if (event.type === "app.exchange") {
        const exchange = readExchange(event);
        if (!exchange) return;
        const key = messagesQueryOptions(exchange.conversationId).queryKey;
        queryClient.setQueryData<{ messages: MessageRecord[] }>(key, (current) => {
          const known = new Set((current?.messages ?? []).map((item) => item.id));
          return {
            messages: [
              ...(current?.messages ?? []),
              ...exchange.messages.filter((item) => !known.has(item.id)),
            ],
          };
        });
        void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        setConversationId((current) => {
          if (current === exchange.conversationId) return current;
          // The first answer opens the conversation it was saved in.
          opening.current = true;
          void navigate({
            to: "/assistant/$threadId",
            params: { threadId: exchange.conversationId },
          });
          return exchange.conversationId;
        });
      } else if (event.type === "app.data.changed") {
        void queryClient.invalidateQueries({ queryKey: ["projects"] });
        void queryClient.invalidateQueries({ queryKey: ["actions"] });
      } else if (event.type === "app.exchange.error" || event.type === "app.greeting.error") {
        if (event.error?.message) toast.error(event.error.message);
      }
    },
    [navigate, queryClient],
  );

  const voice = useLiveVoice({ onEvent });
  const { status, error, stop } = voice;
  const active = status === "connecting" || status === "connected" || status === "stopping";

  useEffect(() => {
    if (error) toast.error("The conversation with Partner stopped", { description: error });
  }, [error]);
  useEffect(() => () => clearTimeout(quiet.current), []);

  // The call ends when the person leaves the screen it belongs to.
  useEffect(() => {
    if (!active) return;
    if (conversationId && pathname === `/assistant/${conversationId}`) opening.current = false;
    if (!callMayContinue({ pathname, startPath, conversationId, opening: opening.current })) stop();
  }, [active, pathname, startPath, conversationId, stop]);
  useEffect(() => {
    window.addEventListener(NEW_NOTE_EVENT, stop);
    return () => window.removeEventListener(NEW_NOTE_EVENT, stop);
  }, [stop]);

  const { start: startVoice } = voice;
  const start = useCallback(
    (forConversation: string | null) => {
      setPhase("connecting");
      setHeard("");
      setStartPath(window.location.pathname);
      setConversationId(forConversation);
      opening.current = false;
      startVoice(async () => {
        // Answers are saved with this sign-in for the whole call, so renew one that is about to run out.
        let session = (await supabase.auth.getSession()).data.session;
        if (session && (session.expires_at ?? 0) * 1000 - Date.now() < 20 * 60_000) {
          session = (await supabase.auth.refreshSession()).data.session ?? session;
        }
        const accessToken = session?.access_token;
        if (!accessToken) throw new Error("Sign in to talk with Partner.");
        return {
          accessToken,
          conversationId: forConversation,
          localToday: localToday(),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        };
      });
    },
    [startVoice],
  );

  const { muted, playbackBlocked, setMuted, resumePlayback, audioRef } = voice;
  const value = useMemo<VoiceCall>(
    () => ({
      active,
      phase: status === "stopping" ? "ending" : status === "connecting" ? "connecting" : phase,
      heard,
      muted,
      playbackBlocked,
      start,
      stop,
      setMuted,
      resumePlayback,
    }),
    [active, status, phase, heard, muted, playbackBlocked, start, stop, setMuted, resumePlayback],
  );

  return (
    <VoiceCallContext.Provider value={value}>
      {children}
      {/* Partner's voice plays here; it stays mounted for the whole call. */}
      <audio ref={audioRef} className="sr-only" />
    </VoiceCallContext.Provider>
  );
}

const phaseLabel: Record<Phase, string> = {
  connecting: "Connecting…",
  listening: "Listening…",
  thinking: "Looking through your notes…",
  speaking: "Partner is speaking…",
  ending: "Ending…",
};

/** Shown in the note box while the person and Partner are talking. */
export function VoiceBar({ call }: { call: VoiceCall }) {
  return (
    <div className="flex items-center gap-2 border-b border-border px-3 py-2">
      <span
        aria-hidden
        className={`ml-1 size-2.5 shrink-0 rounded-full bg-primary ${call.phase === "listening" || call.phase === "speaking" ? "animate-pulse motion-reduce:animate-none" : "opacity-50"}`}
      />
      <p role="status" className="min-w-0 flex-1 truncate text-sm">
        <span className="font-medium">
          {call.muted && call.phase === "listening" ? "Microphone off" : phaseLabel[call.phase]}
        </span>
        {call.heard && call.phase !== "speaking" && (
          <span className="text-muted-foreground"> {call.heard}</span>
        )}
      </p>
      {call.playbackBlocked && (
        <button
          type="button"
          onClick={call.resumePlayback}
          className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-secondary px-3 text-sm font-medium md:h-9"
        >
          <SpeakerHigh className="size-4" />
          Play voice
        </button>
      )}
      <button
        type="button"
        onClick={() => call.setMuted(!call.muted)}
        disabled={call.phase === "connecting" || call.phase === "ending"}
        aria-pressed={call.muted}
        aria-label={call.muted ? "Turn microphone on" : "Turn microphone off"}
        title={call.muted ? "Turn microphone on" : "Turn microphone off"}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 md:size-9"
      >
        {call.muted ? <MicrophoneSlash className="size-5" /> : <Microphone className="size-5" />}
      </button>
      <button
        type="button"
        onClick={call.stop}
        disabled={call.phase === "ending"}
        className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-destructive/10 px-3 text-sm font-medium text-destructive transition-colors hover:bg-destructive/15 disabled:cursor-not-allowed disabled:opacity-50 md:h-9"
      >
        <PhoneX className="size-4" />
        End
      </button>
    </div>
  );
}
