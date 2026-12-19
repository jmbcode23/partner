import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiHandlers } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/account")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "deleteMyAccount",
        output: z.object({ deleted: z.literal(true) }),
        handler: async ({ userId }) => {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error: projectsError } = await supabaseAdmin
            .from("projects")
            .delete()
            .eq("user_id", userId);
          if (projectsError) throw projectsError;
          const { error: tokenError } = await supabaseAdmin
            .from("push_tokens")
            .delete()
            .eq("user_id", userId);
          if (tokenError) throw tokenError;
          const { error: conversationError } = await supabaseAdmin
            .from("conversation_threads")
            .delete()
            .eq("user_id", userId);
          if (conversationError) throw conversationError;
          const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
          if (error) throw error;
          return { deleted: true as const };
        },
      }),
    ),
  },
});
