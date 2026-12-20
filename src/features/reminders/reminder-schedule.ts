const DAY_MS = 86_400_000;

/**
 * Local calendar days (YYYY-MM-DD) on which an action gets a morning reminder:
 * every day from `durationDays` before the due date (rounded up to whole days) through the due date itself.
 * `dueDate` is the due day in the user's own timezone.
 */
export function reminderDays(dueDate: string, durationDays: number): string[] {
  const due = Date.parse(`${dueDate}T00:00:00Z`);
  if (Number.isNaN(due)) return [];
  const lead = Math.max(0, Math.ceil(durationDays));
  const days: string[] = [];
  for (let offset = lead; offset >= 0; offset--)
    days.push(new Date(due - offset * DAY_MS).toISOString().slice(0, 10));
  return days;
}

/** Local hour of the morning reminder. */
export const REMINDER_HOUR = 8;

/** A usable IANA timezone name; anything unreadable falls back to UTC. */
export function safeTimeZone(value: unknown): string {
  if (typeof value !== "string" || !value) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
}

function zonedParts(ms: number, timeZone: string): Record<string, number> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(ms));
  const values: Record<string, number> = {};
  for (const part of parts) if (part.type !== "literal") values[part.type] = Number(part.value);
  return values;
}

/** The calendar day (YYYY-MM-DD) an instant falls on in a timezone. */
export function localDate(ms: number, timeZone: string): string {
  const parts = zonedParts(ms, timeZone);
  const pad = (value: number | undefined, size: number) => String(value ?? 0).padStart(size, "0");
  return `${pad(parts["year"], 4)}-${pad(parts["month"], 2)}-${pad(parts["day"], 2)}`;
}

function offsetMs(ms: number, timeZone: string): number {
  const parts = zonedParts(ms, timeZone);
  const asUtc = Date.UTC(
    parts["year"] ?? 0,
    (parts["month"] ?? 1) - 1,
    parts["day"] ?? 1,
    parts["hour"] ?? 0,
    parts["minute"] ?? 0,
    parts["second"] ?? 0,
  );
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** The instant of the morning reminder on a local calendar day. */
export function localMorning(day: string, timeZone: string): number {
  const wall = Date.parse(`${day}T${String(REMINDER_HOUR).padStart(2, "0")}:00:00Z`);
  const first = wall - offsetMs(wall, timeZone);
  return wall - offsetMs(first, timeZone);
}

/** Local hour of the second reminder on the due date. */
export const MIDDAY_HOUR = 12;

/** The instant of the midday reminder on a local calendar day. */
export function localMidday(day: string, timeZone: string): number {
  const wall = Date.parse(`${day}T${String(MIDDAY_HOUR).padStart(2, "0")}:00:00Z`);
  const first = wall - offsetMs(wall, timeZone);
  return wall - offsetMs(first, timeZone);
}

/**
 * Every reminder time of an action, earliest first: 08:00 local on each reminder day,
 * and 12:00 local on the due date.
 */
export function reminderTimes(dueAt: string, durationDays: number, timeZone: string): number[] {
  const due = Date.parse(dueAt);
  if (Number.isNaN(due)) return [];
  const dueDay = localDate(due, timeZone);
  const times = reminderDays(dueDay, durationDays).map((day) => localMorning(day, timeZone));
  times.push(localMidday(dueDay, timeZone));
  return times.sort((a, b) => a - b);
}

/** The next reminder (morning or due-date midday) after `after`, or null when none is left. */
export function nextReminderTime(
  dueAt: string,
  durationDays: number,
  timeZone: string,
  after: number,
): number | null {
  return reminderTimes(dueAt, durationDays, timeZone).find((at) => at > after) ?? null;
}

/** Whether an instant is the midday reminder of the action's due date. */
export function isMiddayReminder(dueAt: string, timeZone: string, at: number): boolean {
  const due = Date.parse(dueAt);
  return !Number.isNaN(due) && at === localMidday(localDate(due, timeZone), timeZone);
}

/**
 * The next morning reminder for an action after `after`, or null when none is left.
 * Used only by the first published reminder version; new code uses `nextReminderTime`.
 */
export function nextReminderAt(
  dueAt: string,
  durationDays: number,
  timeZone: string,
  after: number,
): number | null {
  const due = Date.parse(dueAt);
  if (Number.isNaN(due)) return null;
  for (const day of reminderDays(localDate(due, timeZone), durationDays)) {
    const at = localMorning(day, timeZone);
    if (at > after) return at;
  }
  return null;
}

/** Whether an instant falls on one of the action's reminder days. */
export function isReminderDay(
  dueAt: string,
  durationDays: number,
  timeZone: string,
  at: number,
): boolean {
  const due = Date.parse(dueAt);
  if (Number.isNaN(due)) return false;
  return reminderDays(localDate(due, timeZone), durationDays).includes(localDate(at, timeZone));
}

/** Whole calendar days from an instant to the due day, in the user's timezone. */
export function daysUntilDue(dueAt: string, timeZone: string, at: number): number {
  const dueDay = Date.parse(`${localDate(Date.parse(dueAt), timeZone)}T00:00:00Z`);
  const today = Date.parse(`${localDate(at, timeZone)}T00:00:00Z`);
  return Math.round((dueDay - today) / DAY_MS);
}

export function reminderMessage(
  action: { title: string; owner: string; dueAt: string },
  timeZone: string,
  at: number,
): { title: string; body: string } {
  const days = daysUntilDue(action.dueAt, timeZone, at);
  const title = days <= 0 ? "Due today" : days === 1 ? "Due tomorrow" : `Due in ${days} days`;
  return { title, body: `${action.title} · ${action.owner}` };
}
