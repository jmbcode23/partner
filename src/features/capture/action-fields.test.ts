import { describe, expect, it } from "vitest";
import { detailQuestion, getMissingActionFields } from "./action-fields";

describe("required action details", () => {
  it("requires an owner", () => {
    expect(
      getMissingActionFields({ owner: " ", dueAt: "2026-12-22T09:00", durationDays: "2" }),
    ).toContain("owner");
  });

  it("requires a due date", () => {
    expect(getMissingActionFields({ owner: "Maya", dueAt: "", durationDays: "2" })).toContain(
      "dueAt",
    );
  });

  it("requires a positive time estimate", () => {
    expect(
      getMissingActionFields({ owner: "Maya", dueAt: "2026-12-22T09:00", durationDays: "0" }),
    ).toContain("durationDays");
  });

  it("allows an action only when all required details are present", () => {
    expect(
      getMissingActionFields({ owner: "Maya", dueAt: "2026-12-22T09:00", durationDays: "2" }),
    ).toEqual([]);
  });

  it("asks for each missing detail as a question", () => {
    expect(detailQuestion(["owner"])).toBe("Who owns it?");
    expect(detailQuestion(["dueAt", "durationDays"])).toBe(
      "When is it due, and how much time does it need?",
    );
    expect(detailQuestion(["owner", "dueAt", "durationDays"])).toBe(
      "Who owns it, when is it due, and how much time does it need?",
    );
    expect(detailQuestion([])).toBe("");
  });
});
