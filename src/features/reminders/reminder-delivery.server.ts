import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { sendPushToUser } from "./push.server";
import { getUserTimeZone } from "./reminder-runs.server";
import {
  isMiddayReminder,
  isReminderDay,
  localDate,
  localMorning,
  nextReminderAt,
  nextReminderTime,
  reminderMessage,
  reminderTimes,
} from "./reminder-schedule";

export type ReminderResult = {
  outcome: "sent" | "skipped";
  devices: number;
  nextRemindAt: number | null;
};

/**
 * The first published reminder version: mornings only. Left as published while its runs finish.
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

/**
 * Sends one reminder for one action to the account that owns it: 08:00 local on each reminder day,
 * and again at 12:00 local on the due date.
 * The action is read again here, so a finished or deleted action sends nothing, at either time.
 */
export async function deliverScheduledReminder(
  actionId: string,
  remindAt: number,
): Promise<ReminderResult> {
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
  // The due date, the estimate or the timezone changed since this run was started.
  if (!reminderTimes(action.due_at, durationDays, timeZone).includes(remindAt)) {
    return {
      ...skipped,
      nextRemindAt: nextReminderTime(action.due_at, durationDays, timeZone, Date.now()),
    };
  }

  const message = reminderMessage(
    { title: action.title, owner: action.owner, dueAt: action.due_at },
    timeZone,
    remindAt,
  );
  const title = isMiddayReminder(action.due_at, timeZone, remindAt)
    ? "Still due today"
    : message.title;
  const { sent } = await sendPushToUser(action.user_id, { ...message, title, tag: action.id });
  return {
    outcome: sent > 0 ? "sent" : "skipped",
    devices: sent,
    nextRemindAt: nextReminderTime(action.due_at, durationDays, timeZone, remindAt),
  };
}
