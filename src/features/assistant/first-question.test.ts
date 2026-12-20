import { describe, expect, it } from "vitest";

import { conversationTitle, holdFirstQuestion, takeFirstQuestion } from "./first-question";

describe("starting a conversation", () => {
  it("names the conversation after the question, never 'New conversation'", () => {
    expect(conversationTitle("  What is\n due   today? ")).toBe("What is due today?");
    expect(conversationTitle("a".repeat(80))).toHaveLength(52);
  });

  it("hands the first question to its own conversation exactly once", () => {
    holdFirstQuestion("thread-a", "What should I do first?");

    expect(takeFirstQuestion("thread-b")).toBe("");
    expect(takeFirstQuestion("thread-a")).toBe("What should I do first?");
    expect(takeFirstQuestion("thread-a")).toBe("");
  });
});
