import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, MessageCircleQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ai-elements/shimmer";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import {
  conversationQueryOptions,
  messagesQueryOptions,
  type ConversationRecord,
  type MessageRecord,
} from "@/features/app/queries";

type StoredMessage = MessageRecord;
type ConversationInfo = ConversationRecord;
type ChatEvent =
  | { type: "user"; message: StoredMessage }
  | { type: "delta"; text: string }
  | { type: "done"; message: StoredMessage }
  | { type: "error"; message: string };
type ChatStatus = "ready" | "submitted" | "streaming" | "error";

export function ConversationScreen({ threadId }: { threadId: string }) {
  const queryClient = useQueryClient();
  const { data: conversation } = useSuspenseQuery(conversationQueryOptions(threadId));
  const { data: messageResult } = useSuspenseQuery(messagesQueryOptions(threadId));
  const [messages, setMessages] = useState<StoredMessage[]>(messageResult.messages);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<ChatStatus>("ready");
  const [streamError, setStreamError] = useState("");
  const surfaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      surfaceRef.current?.querySelector("textarea")?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [threadId]);

  async function sendMessage(message: PromptInputMessage) {
    const text = message.text.trim();
    if (!text || status === "submitted" || status === "streaming") return;
    setInput("");
    setStreamError("");
    setStatus("submitted");
    const optimisticId = `local-${Date.now()}`;
    setMessages((current) => [
      ...current,
      { id: optimisticId, role: "user", content: text, createdAt: new Date().toISOString() },
    ]);
    requestAnimationFrame(() =>
      surfaceRef.current?.querySelector("textarea")?.focus({ preventScroll: true }),
    );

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
      requestAnimationFrame(() =>
        surfaceRef.current?.querySelector("textarea")?.focus({ preventScroll: true }),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something interrupted the answer.";
      setStreamError(message);
      setStatus("error");
      toast.error(message);
    }
  }

  return (
    <section ref={surfaceRef} className="flex min-h-[calc(100dvh-205px)] flex-col">
      <div className="mb-4 flex min-w-0 items-center gap-3">
        <Button
          asChild
          type="button"
          variant="ghost"
          aria-label="Back to conversations"
          className="min-h-11 min-w-11 rounded-full"
        >
          <Link to="/assistant">
            <ArrowLeft className="size-4" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            Your planning partner
          </p>
          <h1 className="truncate font-display text-2xl">
            {conversation?.title ?? "Conversation"}
          </h1>
        </div>
      </div>
      <div className="flex min-h-[440px] flex-1 flex-col overflow-hidden rounded-[24px] border border-border/70 bg-card/60">
        <Conversation className="flex-1">
          <ConversationContent className="mx-auto w-full max-w-3xl gap-5 p-5 sm:p-7">
            {messages.length === 0 ? (
              <ConversationEmptyState
                icon={<MessageCircleQuestion className="size-9" />}
                title="What would help you move forward?"
                description="Ask about an earlier note, sort today's priorities, or plan your next few hours."
              />
            ) : (
              messages.map((message) => (
                <Message from={message.role} key={message.id} className="max-w-[94%]">
                  <MessageContent
                    className={
                      message.role === "assistant"
                        ? "text-[15px] leading-7"
                        : "text-[15px] leading-6"
                    }
                  >
                    {[{ type: "text" as const, text: message.content }].map((part, index) => (
                      <MessageResponse key={`${message.id}-${index}`}>{part.text}</MessageResponse>
                    ))}
                  </MessageContent>
                </Message>
              ))
            )}
            {status === "submitted" && (
              <div className="px-2 py-1">
                <Shimmer className="text-sm text-muted-foreground">
                  Looking through your notes…
                </Shimmer>
              </div>
            )}
          </ConversationContent>
          <ConversationScrollButton className="min-h-11 min-w-11" />
        </Conversation>
        {streamError && (
          <p role="alert" className="mx-5 mb-2 text-sm text-destructive">
            {streamError}
          </p>
        )}
        <PromptInput
          onSubmit={(message) => sendMessage(message)}
          className="mx-4 mb-4 mt-2 sm:mx-5"
        >
          <PromptInputTextarea
            autoFocus
            value={input}
            onChange={(event) => setInput(event.currentTarget.value)}
            placeholder="Ask about a note, your priorities, or today…"
            className="min-h-[60px] max-h-40 px-4 py-3 pr-14 text-[15px] leading-6"
          />
          <PromptInputFooter className="justify-end px-2 pb-2">
            <span className="mr-auto pl-2 text-[11px] text-muted-foreground">
              Saved to this account
            </span>
            <PromptInputSubmit
              status={status === "ready" ? "ready" : status}
              disabled={!input.trim() || status === "submitted" || status === "streaming"}
              className="min-h-11 min-w-11 rounded-[14px]"
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </section>
  );
}
