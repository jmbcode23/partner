import { localDate } from "@/features/reminders/reminder-schedule";

/** Time needed is half a day or whole days: 0.5, 1, 2, 3 and so on. Nothing below 0.5 and no other fractions. */
export const HALF_DAY = 0.5;
export const TIME_NEEDED_RULE = "Time needed is 0.5 or a whole number of days.";

export function isTimeNeeded(days: number): boolean {
  return days === HALF_DAY || (Number.isInteger(days) && days >= 1);
}

/** Moves any estimate onto the allowed steps: under a day becomes half a day, the rest whole days. */
export function toTimeNeeded(days: number): number {
  if (!Number.isFinite(days) || days < 0.75) return HALF_DAY;
  return Math.max(1, Math.round(days));
}

/** An action due today needs half a day, whatever was estimated. Dates are local `YYYY-MM-DD`. */
export function timeNeededFor(
  days: number | null,
  dueDate: string | null,
  today: string,
): number | null {
  if (dueDate && dueDate === today) return HALF_DAY;
  return days === null ? null : toTimeNeeded(days);
}

export function timeNeededLabel(days: number): string {
  if (days === HALF_DAY) return "half a day";
  return days === 1 ? "1 day" : `${days} days`;
}

/** Apply today's rule to absolute dates using the owning account's timezone. */
export function timeNeededAt(
  days: number,
  dueAt: string,
  timeZone: string,
  now = Date.now(),
): number {
  return timeNeededFor(days, localDate(Date.parse(dueAt), timeZone), localDate(now, timeZone))!;
}
