import { createWorkflow } from "@lovable.dev/workflows-sdk";
import { z } from "zod";

import { deliverReminder } from "@/features/reminders/reminder-delivery.server";
import { startReminderRun } from "@/features/reminders/reminder-runs.server";

/** The version the published app still runs: left exactly as it was published. */
export const actionReminderV1 = createWorkflow({
  id: "action-reminder",
  version: "v1",
  description:
    "Sends one morning push reminder for one action to the person whose account it belongs to, then lines up the next morning's reminder.",
  input: z.object({ actionId: z.uuid(), remindAt: z.number().int().positive() }),
  output: z.object({ outcome: z.enum(["sent", "skipped"]), devices: z.number() }),
}).handler(async (ctx) => {
  await ctx.sleepUntil(ctx.input.remindAt, {
    id: "wait-for-morning",
    meta: {
      description:
        "Waits until 8 in the morning, in the person's own timezone, on the reminder day.",
    },
  });
  const result = await ctx.step(
    "send-reminder",
    () => deliverReminder(ctx.input.actionId, ctx.input.remindAt),
    {
      retry: { maxAttempts: 3, backoff: "exponential", baseMs: 2000 },
      meta: {
        title: "Send the reminder",
        description: `Reads the action again and sends its reminder as a push notification.
- Sends only to devices registered by the account that owns the action, never to anyone else.
- Sends nothing when the action is done or deleted.
- Sends nothing when the due date or time estimate changed so that today is no longer a reminder day.
- Says "Due today" on the due date, and how many days are left before it.
- Forgets a device whose browser no longer accepts notifications.`,
      },
    },
  );
  const next = result.nextRemindAt;
  if (next !== null) {
    await ctx.step("schedule-next-reminder", () => startReminderRun(ctx.input.actionId, next), {
      retry: { maxAttempts: 3, backoff: "exponential", baseMs: 2000 },
      meta: {
        title: "Line up tomorrow's reminder",
        description:
          "Starts the reminder for the next morning. Reminders run every day from the action's time estimate before its due date, through the due date itself.",
        branches: [
          { id: "more-reminders", description: "The action has a later reminder day left" },
        ],
      },
    });
  }
  return { outcome: result.outcome, devices: result.devices };
});
