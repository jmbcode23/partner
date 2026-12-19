import { expect, it } from "vitest";
import { clearNoteDraft, keepNoteDraft, readNoteDraft } from "./draft";

function memoryStore() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

it("keeps a visitor's note while they sign in and hands it back afterwards", () => {
  const store = memoryStore();
  keepNoteDraft("Maya to close the auth flow by Thursday", store);
  expect(readNoteDraft(store)).toBe("Maya to close the auth flow by Thursday");
  clearNoteDraft(store);
  expect(readNoteDraft(store)).toBe("");
});

it("does not keep an empty note", () => {
  const store = memoryStore();
  keepNoteDraft("Something", store);
  keepNoteDraft("   ", store);
  expect(readNoteDraft(store)).toBe("");
});
