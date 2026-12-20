import { describe, expect, it } from "vitest";
import {
  isTimeNeeded,
  timeNeededAt,
  timeNeededFor,
  timeNeededLabel,
  toTimeNeeded,
} from "./time-needed";

describe("time needed", () => {
  it("allows only 0.5 and whole days", () => {
    for (const days of [0.5, 1, 2, 3, 4]) expect(isTimeNeeded(days)).toBe(true);
    for (const days of [0, 0.1, 0.2, 0.3, 0.4, 0.6, 0.7, 0.8, 0.9, 1.5, -1])
      expect(isTimeNeeded(days)).toBe(false);
  });

  it("never goes below 0.5", () => {
    expect(toTimeNeeded(0.04)).toBe(0.5);
    expect(toTimeNeeded(0.1)).toBe(0.5);
    expect(toTimeNeeded(0.6)).toBe(0.5);
  });

  it("turns longer estimates into whole days", () => {
    expect(toTimeNeeded(0.9)).toBe(1);
    expect(toTimeNeeded(1.4)).toBe(1);
    expect(toTimeNeeded(2.5)).toBe(3);
    expect(toTimeNeeded(4)).toBe(4);
  });

  it("gives an action due today 0.5", () => {
    expect(timeNeededFor(3, "2026-12-20", "2026-12-20")).toBe(0.5);
    expect(timeNeededFor(null, "2026-12-20", "2026-12-20")).toBe(0.5);
  });

  it("keeps the estimate for other days and leaves a missing one missing", () => {
    expect(timeNeededFor(3, "2026-12-22", "2026-12-20")).toBe(3);
    expect(timeNeededFor(null, "2026-12-22", "2026-12-20")).toBeNull();
    expect(timeNeededFor(2, null, "2026-12-20")).toBe(2);
  });

  it("reads naturally", () => {
    expect(timeNeededLabel(0.5)).toBe("half a day");
    expect(timeNeededLabel(1)).toBe("1 day");
    expect(timeNeededLabel(3)).toBe("3 days");
  });
});

it("enforces today in the account timezone rather than UTC", () => {
  const now = Date.parse("2026-12-20T23:30:00Z");
  expect(timeNeededAt(3, "2026-12-21T09:00:00+02:00", "Africa/Johannesburg", now)).toBe(0.5);
  expect(timeNeededAt(3, "2026-12-21T09:00:00+02:00", "UTC", now)).toBe(3);
});
