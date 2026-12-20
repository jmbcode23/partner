import { createWorkflow } from "@lovable.dev/workflows-sdk";
import { z } from "zod";

import { deliverScheduledReminder } from "@/features/reminders/reminder-delivery.server";
import { startReminderRun } from "@/features/reminders/reminder-runs.server";

import { actionReminderV1 } from "./v1";

export const actionReminder = createWorkflow({
  id: "action-reminder",
  version: "v2",
  description:
    "Sends one push reminder for one action to the person whose account it belongs to (8 in the morning on each reminder day, and again at midday on the due date if it is still not done), then lines up the next one.",
  input: z.object({ actionId: z.uuid(), remindAt: z.number().int().positive() }),
  output: z.object({ outcome: z.enum(["sent", "skipped"]), devices: z.number() }),
})
  .previousVersions([actionReminderV1])
  .handler(async (ctx) => {
    await ctx.sleepUntil(ctx.input.remindAt, {
      id: "wait-for-reminder-time",
      meta: {
        description:
          "Waits until the reminder time in the person's own timezone: 8 in the morning on a reminder day, or midday on the due date.",
      },
    });
    const result = await ctx.step(
      "send-reminder",
      () => deliverScheduledReminder(ctx.input.actionId, ctx.input.remindAt),
      {
        retry: { maxAttempts: 3, backoff: "exponential", baseMs: 2000 },
        meta: {
          title: "Send the reminder",
          description: `Reads the action again and sends its reminder as a push notification.
- Sends only to devices registered by the account that owns the action, never to anyone else.
- Sends nothing when the action is done or deleted.
- Sends nothing when the due date or time estimate changed so that this is no longer one of its reminder times.
- Says "Due today" on the morning of the due date, "Still due today" at midday, and how many days are left before it.
- Forgets a device whose browser no longer accepts notifications.`,
        },
      },
    );
    const next = result.nextRemindAt;
    if (next !== null) {
      await ctx.step("schedule-next-reminder", () => startReminderRun(ctx.input.actionId, next), {
        retry: { maxAttempts: 3, backoff: "exponential", baseMs: 2000 },
        meta: {
          title: "Line up the next reminder",
          description:
            "Starts the next reminder. Reminders run every morning from the action's time estimate before its due date through the due date itself, plus one at midday on the due date.",
          branches: [
            { id: "more-reminders", description: "The action has a later reminder time left" },
          ],
        },
      });
    }
    return { outcome: result.outcome, devices: result.devices };
  });
