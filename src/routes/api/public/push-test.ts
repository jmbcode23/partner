import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/push-test")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "sendTestPush",
        summary: "Sends a test notification to the caller's own registered devices.",
        output: z.object({ devices: z.number().int(), sent: z.number().int() }),
        handler: async ({ userId }) => {
          const { sendPushToUser } = await import("@/features/reminders/push.server");
          return sendPushToUser(userId, {
            title: "Partner",
            body: "Test notification. Your due-date reminders will arrive here.",
            tag: "partner-test",
          });
        },
      }),
    ),
  },
});
