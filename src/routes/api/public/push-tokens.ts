import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/push-tokens")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "registerPushToken",
        input: z.object({ token: z.string().min(1).max(4096), platform: z.literal("web") }),
        output: z.object({ saved: z.literal(true) }),
        handler: async ({ input, userId, supabase }) => {
          const { error } = await supabase
            .from("push_tokens")
            .upsert(
              { user_id: userId, token: input.token, platform: input.platform },
              { onConflict: "token" },
            );
          if (error) throw error;
          return { saved: true as const };
        },
      }),
      apiDelete({
        name: "removePushToken",
        input: z.object({ token: z.string().min(1).max(4096) }),
        output: z.object({ removed: z.literal(true) }),
        handler: async ({ input, supabase }) => {
          const { error } = await supabase.from("push_tokens").delete().eq("token", input.token);
          if (error) throw error;
          return { removed: true as const };
        },
      }),
    ),
  },
});
