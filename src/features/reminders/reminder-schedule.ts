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
