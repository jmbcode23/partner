/** Name a conversation after the question that starts it. */
export function conversationTitle(question: string): string {
  return question.replaceAll(/\s+/g, " ").trim().slice(0, 52) || "New conversation";
}

// A conversation is only saved once a question is sent. The question typed on the
// note screen waits here for the conversation screen, which sends it.
let waiting: { threadId: string; text: string } | null = null;

export function holdFirstQuestion(threadId: string, text: string): void {
  waiting = { threadId, text };
}

/** Hands the waiting question over once, so it is never sent twice. */
export function takeFirstQuestion(threadId: string): string {
  if (waiting?.threadId !== threadId) return "";
  const { text } = waiting;
  waiting = null;
  return text;
}
