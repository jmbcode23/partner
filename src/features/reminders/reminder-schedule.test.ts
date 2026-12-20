import { describe, expect, it } from "vitest";
import {
  isReminderDay,
  nextReminderAt,
  nextReminderTime,
  reminderDays,
  reminderMessage,
} from "./reminder-schedule";

describe("reminder days", () => {
  it("reminds on the morning of the due date", () => {
    expect(reminderDays("2026-12-24", 0.5)).toContain("2026-12-24");
  });

  it("starts two days before the due date for a two-day action, every day", () => {
    expect(reminderDays("2026-12-24", 2)).toEqual(["2026-12-22", "2026-12-23", "2026-12-24"]);
  });
});

describe("morning reminders in the user's timezone", () => {
  const zone = "Africa/Johannesburg";
  const due = "2026-12-24T15:00:00+02:00";

  it("sends a two-day action its reminders at 08:00 local, two days before through the due date", () => {
    const sent: string[] = [];
    let after = Date.parse("2026-12-20T12:00:00Z");
    for (;;) {
      const next = nextReminderAt(due, 2, zone, after);
      if (next === null) break;
      sent.push(new Date(next).toISOString());
      after = next;
    }
    expect(sent).toEqual([
      "2026-12-22T06:00:00.000Z",
      "2026-12-23T06:00:00.000Z",
      "2026-12-24T06:00:00.000Z",
    ]);
  });

  it("has nothing left once the due-date morning has passed", () => {
    expect(nextReminderAt(due, 2, zone, Date.parse("2026-12-24T06:00:00Z"))).toBeNull();
  });

  it("drops a waiting reminder when the due date moves out of its window", () => {
    const waiting = Date.parse("2026-12-22T06:00:00Z");
    expect(isReminderDay(due, 2, zone, waiting)).toBe(true);
    expect(isReminderDay("2027-01-10T15:00:00+02:00", 2, zone, waiting)).toBe(false);
  });

  it("says the action is due today on the morning of the due date", () => {
    const action = { title: "Fix the sign-in page", owner: "Jonathan", dueAt: due };
    expect(reminderMessage(action, zone, Date.parse("2026-12-24T06:00:00Z")).title).toBe(
      "Due today",
    );
    expect(reminderMessage(action, zone, Date.parse("2026-12-22T06:00:00Z")).title).toBe(
      "Due in 2 days",
    );
  });
});

describe("midday reminder on the due date", () => {
  const zone = "Africa/Johannesburg";
  const due = "2026-12-24T15:00:00+02:00";

  it("follows the 08:00 reminder with one at 12:00 local on the due date only", () => {
    const sent: string[] = [];
    let after = Date.parse("2026-12-20T12:00:00Z");
    for (;;) {
      const next = nextReminderTime(due, 2, zone, after);
      if (next === null) break;
      sent.push(new Date(next).toISOString());
      after = next;
    }
    expect(sent).toEqual([
      "2026-12-22T06:00:00.000Z",
      "2026-12-23T06:00:00.000Z",
      "2026-12-24T06:00:00.000Z",
      "2026-12-24T10:00:00.000Z",
    ]);
  });

  it("still has the midday reminder for an action saved after 08:00 on its due date", () => {
    expect(nextReminderTime(due, 0.5, zone, Date.parse("2026-12-24T07:30:00Z"))).toBe(
      Date.parse("2026-12-24T10:00:00Z"),
    );
    expect(nextReminderTime(due, 0.5, zone, Date.parse("2026-12-24T10:00:00Z"))).toBeNull();
  });
});
