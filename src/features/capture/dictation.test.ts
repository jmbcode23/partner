import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { joinSpoken, readSpeech, SEGMENT_MS, startDictation } from "./dictation";

it("adds spoken words after what is already in the box", () => {
  expect(joinSpoken("", " call Sam ")).toBe("call Sam");
  expect(joinSpoken("Notes:", "call Sam")).toBe("Notes: call Sam");
  expect(joinSpoken("Notes:\n", "call Sam")).toBe("Notes:\ncall Sam");
  expect(joinSpoken("Notes:", "  ")).toBe("Notes:");
});

it("separates settled words from words still being heard", () => {
  const results = [
    { isFinal: true, 0: { transcript: "already counted" } },
    { isFinal: true, 0: { transcript: "send the report" } },
    { isFinal: false, 0: { transcript: " by Fri" } },
  ];
  expect(readSpeech({ resultIndex: 1, results })).toEqual({
    final: "send the report",
    interim: "by Fri",
  });
});

class FakeRecorder {
  static isTypeSupported = () => true;
  static made: FakeRecorder[] = [];
  mimeType = "audio/webm;codecs=opus";
  state = "inactive";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor() {
    FakeRecorder.made.push(this);
  }
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob([new Uint8Array(4000)]) });
    this.onstop?.();
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeRecorder.made = [];
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  vi.stubGlobal("window", {});
  vi.stubGlobal("navigator", {
    userAgent: "test",
    language: "en-US",
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop: vi.fn() }] }) },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("keeps writing down a long recording piece by piece instead of refusing it", async () => {
  const heard: string[] = [];
  let piece = 0;
  const transcribe = vi.fn(async () => `part ${(piece += 1)}`);
  const onEnd = vi.fn();
  const dictation = await startDictation(
    {
      onInterim: () => {},
      onFinal: (words) => heard.push(words),
      onMode: () => {},
      onPending: () => {},
      onEnd,
    },
    transcribe,
  );
  // Ten minutes of talking: far past the old one-take limit.
  await vi.advanceTimersByTimeAsync(SEGMENT_MS * 40);
  expect(heard).toHaveLength(40);
  expect(heard.slice(0, 3)).toEqual(["part 1", "part 2", "part 3"]);
  dictation.stop();
  await vi.advanceTimersByTimeAsync(0);
  expect(heard).toHaveLength(41);
  expect(onEnd).not.toHaveBeenCalled();
  for (const call of transcribe.mock.calls as unknown as [Blob, string][])
    expect(call[0].size).toBeLessThan(675_000);
});
