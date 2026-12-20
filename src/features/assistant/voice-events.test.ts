import { describe, expect, it } from "vitest";
import { callMayContinue, readExchange } from "./voice-events";

describe("where a spoken conversation may continue", () => {
  it("stays on the screen it started on until an answer is saved", () => {
    expect(
      callMayContinue({
        pathname: "/capture",
        startPath: "/capture",
        conversationId: null,
        opening: false,
      }),
    ).toBe(true);
  });
  it("carries on while its new conversation opens, and inside that conversation", () => {
    expect(
      callMayContinue({
        pathname: "/capture",
        startPath: "/capture",
        conversationId: "a",
        opening: true,
      }),
    ).toBe(true);
    expect(
      callMayContinue({
        pathname: "/assistant/a",
        startPath: "/capture",
        conversationId: "a",
        opening: false,
      }),
    ).toBe(true);
  });
  it("ends when the person goes anywhere else", () => {
    for (const pathname of ["/actions", "/assistant/b", "/capture"]) {
      expect(
        callMayContinue({ pathname, startPath: "/capture", conversationId: "a", opening: false }),
      ).toBe(false);
    }
    expect(
      callMayContinue({
        pathname: "/projects",
        startPath: "/capture",
        conversationId: null,
        opening: false,
      }),
    ).toBe(false);
  });
});

describe("a saved spoken exchange", () => {
  it("keeps only well-formed messages", () => {
    const message = {
      id: "1",
      role: "user",
      content: "What is due today?",
      createdAt: "2026-12-20T08:00:00Z",
    };
    expect(
      readExchange({ type: "app.exchange", conversation_id: "a", messages: [message, { id: 2 }] }),
    ).toEqual({ conversationId: "a", messages: [message] });
    expect(readExchange({ type: "app.exchange", messages: [] })).toBeNull();
  });
});
