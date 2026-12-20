import type { MessageRecord } from "@/features/app/queries";

type Exchange = { conversationId: string; messages: MessageRecord[] };

function isMessage(value: unknown): value is MessageRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item["id"] === "string" &&
    (item["role"] === "user" || item["role"] === "assistant") &&
    typeof item["content"] === "string" &&
    typeof item["createdAt"] === "string"
  );
}

/** Reads the question and answer the call just saved; null when the event is not one. */
export function readExchange(event: Record<string, unknown>): Exchange | null {
  const conversationId = event["conversation_id"];
  const messages = event["messages"];
  if (typeof conversationId !== "string" || !Array.isArray(messages)) return null;
  return { conversationId, messages: messages.filter(isMessage) };
}

/**
 * A spoken conversation belongs to one place: the screen it started on until its first answer is
 * saved, then that conversation. Anywhere else, it ends, so the microphone is never left on unseen.
 */
export function callMayContinue(at: {
  pathname: string;
  startPath: string;
  conversationId: string | null;
  /** True while the screen is moving to the conversation the first answer was saved in. */
  opening: boolean;
}): boolean {
  if (at.conversationId && at.pathname === `/assistant/${at.conversationId}`) return true;
  return at.pathname === at.startPath && (at.conversationId === null || at.opening);
}
