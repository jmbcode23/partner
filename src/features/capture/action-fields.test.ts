import { describe, expect, it } from "vitest";
import { getMissingActionFields } from "./action-fields";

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
});
