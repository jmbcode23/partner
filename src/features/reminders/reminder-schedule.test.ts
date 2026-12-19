import { describe, expect, it } from "vitest";
import { reminderDays } from "./reminder-schedule";

describe("reminder days", () => {
  it("reminds on the morning of the due date", () => {
    expect(reminderDays("2026-12-24", 0.5)).toContain("2026-12-24");
  });

  it("starts two days before the due date for a two-day action, every day", () => {
    expect(reminderDays("2026-12-24", 2)).toEqual(["2026-12-22", "2026-12-23", "2026-12-24"]);
  });
});
