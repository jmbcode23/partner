import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { MessageResponse } from "@/components/ai-elements/message";
import { Composer } from "@/features/app/composer";
import {
  conversationQueryOptions,
  messagesQueryOptions,
  type ConversationRecord,
  type MessageRecord,
} from "@/features/app/queries";
import { Said } from "@/features/capture/note-thread";
import { useDictation } from "@/features/capture/use-dictation";
import { takeFirstQuestion } from "./first-question";
import { useVoiceCall } from "./voice-call";

type StoredMessage = MessageRecord;
type ConversationInfo = ConversationRecord;
type ChatEvent =
  | { type: "user"; message: StoredMessage }
  | { type: "delta"; text: string }
  | { type: "changed" }
  | { type: "done"; message: StoredMessage }
  | { type: "error"; message: string };
type ChatStatus = "ready" | "submitted" | "streaming" | "error";

export function ConversationScreen({ threadId }: { threadId: string }) {
  const queryClient = useQueryClient();
  useSuspenseQuery(conversationQueryOptions(threadId));
  const { data: messageResult } = useSuspenseQuery(messagesQueryOptions(threadId));
  const [messages, setMessages] = useState<StoredMessage[]>(messageResult.messages);
  const dictation = useDictation();
  const { text: input, setText: setInput, recording, live, transcribing } = dictation;
  const call = useVoiceCall();
  const [status, setStatus] = useState<ChatStatus>("ready");
  const [streamError, setStreamError] = useState("");
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const answering = status === "submitted" || status === "streaming";
  const empty = messages.length === 0 && status === "ready";

  // Answers saved while talking with Partner join the ones already on screen.
  useEffect(() => {
    setMessages((current) => {
      const known = new Set(current.map((item) => item.id));
      const added = messageResult.messages.filter((item) => !known.has(item.id));
      return added.length ? [...current, ...added] : current;
    });
  }, [messageResult.messages]);

  // A saved conversation opens at its end, and the newest words stay in view as they arrive,
  // unless the person has scrolled up to read something earlier.
  useEffect(() => {
    const thread = threadRef.current;
    if (!thread) return;
    let follow = true;
    const onScroll = () => {
      const end = endRef.current?.getBoundingClientRect().bottom ?? 0;
      follow = end - window.innerHeight < 160;
    };
    const observer = new ResizeObserver(() => {
      if (follow) endRef.current?.scrollIntoView({ block: "end" });
    });
    observer.observe(thread);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      observer.disconnect();
      document.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [empty]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => boxRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [threadId]);

  // A question typed on the note screen starts this conversation.
  useEffect(() => {
    const first = takeFirstQuestion(threadId);
    if (first) void sendText(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per conversation
  }, [threadId]);

  function submit() {
    dictation.settle();
    void sendText(input);
  }

  async function sendText(raw: string) {
    const text = raw.trim();
    if (!text || answering) return;
    setInput("");
    setStreamError("");
    setStatus("submitted");
    const optimisticId = `local-${Date.now()}`;
    setMessages((current) => [
      ...current,
      { id: optimisticId, role: "user", content: text, createdAt: new Date().toISOString() },
    ]);
    requestAnimationFrame(() => boxRef.current?.focus({ preventScroll: true }));

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sign in to continue.");
      const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 10);
      const response = await fetch(`/api/public/conversations/${threadId}/chat`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "API-Version": "1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: text,
          localToday: today,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        }),
      });
      if (!response.ok || !response.body) {
        const payload: unknown = await response.json().catch(() => null);
        const reason =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Couldn't send that message.";
        throw new Error(reason);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let assistantId = "";
      let savedUserMessage: StoredMessage | null = null;
      let finished = false;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() ?? "";
        for (const raw of events) {
          const dataLine = raw.split(/\r?\n/).find((line) => line.startsWith("data:"));
          if (!dataLine) continue;
          const event = JSON.parse(dataLine.slice(5).trim()) as ChatEvent;
          if (event.type === "user") {
            savedUserMessage = event.message;
            void queryClient.invalidateQueries({ queryKey: ["conversations"] });
            setMessages((current) =>
              current.map((item) => (item.id === optimisticId ? event.message : item)),
            );
          } else if (event.type === "delta") {
            setStatus("streaming");
            if (!assistantId) {
              assistantId = `stream-${Date.now()}`;
              setMessages((current) => [
                ...current,
                {
                  id: assistantId,
                  role: "assistant",
                  content: event.text,
                  createdAt: new Date().toISOString(),
                },
              ]);
            } else {
              setMessages((current) =>
                current.map((item) =>
                  item.id === assistantId ? { ...item, content: item.content + event.text } : item,
                ),
              );
            }
          } else if (event.type === "changed") {
            // Partner created a project or ticked an action off: other screens show it at once.
            void queryClient.invalidateQueries({ queryKey: ["projects"] });
            void queryClient.invalidateQueries({ queryKey: ["actions"] });
          } else if (event.type === "done") {
            finished = true;
            setMessages((current) => {
              const existing = current.find((item) => item.id === assistantId);
              return [...current.filter((item) => item.id !== assistantId), event.message]
                .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
                .map((item) =>
                  existing && item.id === event.message.id
                    ? { ...item, content: event.message.content }
                    : item,
                );
            });
            queryClient.setQueryData<ConversationInfo>(
              conversationQueryOptions(threadId).queryKey,
              (current) => (current ? { ...current, updatedAt: event.message.createdAt } : current),
            );
            queryClient.setQueryData<{ messages: StoredMessage[] }>(
              messagesQueryOptions(threadId).queryKey,
              (current) => {
                if (!current) return current;
                const additions = [savedUserMessage, event.message].filter(
                  (item): item is StoredMessage => item !== null,
                );
                const existingIds = new Set(current.messages.map((item) => item.id));
                return {
                  messages: [
                    ...current.messages,
                    ...additions.filter((item) => !existingIds.has(item.id)),
                  ],
                };
              },
            );
            void queryClient.invalidateQueries({ queryKey: ["conversations"] });
            setStatus("ready");
          } else if (event.type === "error") {
            finished = true;
            setStreamError(event.message);
            setStatus("error");
          }
        }
      }
      if (!finished) {
        setStatus("error");
        setStreamError(
          "The answer ended before it finished. Your message is saved; send another when you're ready.",
        );
      }
      requestAnimationFrame(() => boxRef.current?.focus({ preventScroll: true }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something interrupted the answer.";
      setStreamError(message);
      setStatus("error");
      toast.error(message);
    }
  }

  return (
    <div
      className={`flex flex-1 flex-col ${empty ? "justify-center pb-[10dvh] animate-in fade-in duration-500 motion-reduce:animate-none" : ""}`}
    >
      {empty ? (
        <h1 className="text-balance text-center font-display text-[2rem] leading-[1.15] tracking-tight sm:text-[2.6rem]">
          What do you want to know?
        </h1>
      ) : (
        <div ref={threadRef} aria-live="polite" className="flex flex-1 flex-col gap-7 pb-6 pt-2">
          {messages.map((message) =>
            message.role === "user" ? (
              <Said key={message.id}>{message.content}</Said>
            ) : (
              <article
                key={message.id}
                className="text-[15px] leading-7 animate-in fade-in duration-400 motion-reduce:animate-none"
              >
                <MessageResponse>{message.content}</MessageResponse>
              </article>
            ),
          )}
          {status === "submitted" && (
            <Shimmer className="text-sm text-muted-foreground">Working on it…</Shimmer>
          )}
          {streamError && (
            <p role="alert" className="text-sm text-destructive">
              {streamError}
            </p>
          )}
        </div>
      )}
      <div className={empty ? "mt-5" : "sticky bottom-0 -mb-6 bg-background pb-4 pt-2"}>
        <Composer
          textareaRef={boxRef}
          value={input}
          onChange={dictation.type}
          onSubmit={submit}
          enterSends
          placeholder="Ask about a note, your priorities, or today…"
          label="Your question"
          sendLabel="Ask"
          canSend={!answering && !transcribing && !(recording && !live) && Boolean(input.trim())}
          working={answering}
          status={
            recording
              ? "Listening…"
              : transcribing
                ? "Writing it down…"
                : answering
                  ? "Partner is answering…"
                  : ""
          }
          recording={recording}
          micDisabled={transcribing && !recording}
          onToggleRecording={() => {
            void dictation.toggle();
          }}
          onTalk={() => call?.start(threadId)}
        />
      </div>
      <div ref={endRef} />
    </div>
  );
}
