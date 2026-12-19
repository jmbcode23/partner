import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { sendPushToUser } from "./push.server";
import { getUserTimeZone } from "./reminder-runs.server";
import {
  isReminderDay,
  localDate,
  localMorning,
  nextReminderAt,
  reminderMessage,
} from "./reminder-schedule";

export type ReminderResult = {
  outcome: "sent" | "skipped";
  devices: number;
  nextRemindAt: number | null;
};

/**
 * Sends one morning reminder for one action to the account that owns it.
 * The action is read again here, so a finished, deleted or rescheduled action sends nothing.
 */
export async function deliverReminder(actionId: string, remindAt: number): Promise<ReminderResult> {
  const { data: action, error } = await supabaseAdmin
    .from("action_items")
    .select("id, user_id, title, owner, due_at, duration_days, status")
    .eq("id", actionId)
    .maybeSingle();
  if (error) throw error;
  const skipped: ReminderResult = { outcome: "skipped", devices: 0, nextRemindAt: null };
  if (!action || action.status !== "due") return skipped;

  const timeZone = await getUserTimeZone(supabaseAdmin, action.user_id);
  const durationDays = Number(action.duration_days);
  if (remindAt !== localMorning(localDate(remindAt, timeZone), timeZone)) {
    return {
      ...skipped,
      nextRemindAt: nextReminderAt(action.due_at, durationDays, timeZone, Date.now()),
    };
  }
  if (!isReminderDay(action.due_at, durationDays, timeZone, remindAt)) return skipped;

  const message = reminderMessage(
    { title: action.title, owner: action.owner, dueAt: action.due_at },
    timeZone,
    remindAt,
  );
  const { sent } = await sendPushToUser(action.user_id, { ...message, tag: action.id });
  return {
    outcome: sent > 0 ? "sent" : "skipped",
    devices: sent,
    nextRemindAt: nextReminderAt(action.due_at, durationDays, timeZone, remindAt),
  };
}
