import { startRun } from "@lovable.dev/workflows-sdk";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { nextReminderTime, safeTimeZone } from "./reminder-schedule";

export const ACTION_REMINDER_WORKFLOW = "action-reminder";

/** The timezone the account's browser reported, used to find "morning". */
export async function getUserTimeZone(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<string> {
  const { data, error } = await client
    .from("profiles")
    .select("preferences")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  const preferences = data?.preferences;
  if (typeof preferences !== "object" || preferences === null || Array.isArray(preferences))
    return "UTC";
  return safeTimeZone(preferences["timezone"]);
}

/** One run per action and reminder time: the same pair never starts twice. */
export async function startReminderRun(actionId: string, remindAt: number): Promise<void> {
  await startRun(
    ACTION_REMINDER_WORKFLOW,
    { actionId, remindAt },
    { idempotencyKey: `reminder:${actionId}:${Math.floor(remindAt / 1000)}` },
  );
}

export type ReminderTarget = { id: string; dueAt: string; durationDays: number };

/**
 * Starts the next reminder (morning, or midday on the due date) for each action still to be done.
 * Returns false when any start failed; the saved data is unaffected.
 */
export async function scheduleReminders(
  actions: ReminderTarget[],
  timeZone: string,
): Promise<boolean> {
  const now = Date.now();
  const starts = actions.flatMap((action) => {
    const at = nextReminderTime(action.dueAt, action.durationDays, timeZone, now);
    return at === null ? [] : [{ id: action.id, at }];
  });
  let ok = true;
  for (let index = 0; index < starts.length; index += 20) {
    const settled = await Promise.allSettled(
      starts.slice(index, index + 20).map((start) => startReminderRun(start.id, start.at)),
    );
    for (const result of settled) {
      if (result.status === "rejected") {
        ok = false;
        console.error("[reminders] could not start a reminder", result.reason);
      }
    }
  }
  return ok;
}
