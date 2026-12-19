import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";

const Message = z.object({
  id: z.uuid(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
});

export const Route = createFileRoute("/api/public/conversations/$id/messages")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listConversationMessages",
        input: z.object({ id: z.uuid() }),
        output: z.object({ messages: z.array(Message) }),
        handler: async ({ input, supabase }) => {
          const { data: thread, error: threadError } = await supabase
            .from("conversation_threads")
            .select("id")
            .eq("id", input.id)
            .maybeSingle();
          if (threadError) throw threadError;
          if (!thread) throw apiError(404, "Conversation not found");
          const { data, error } = await supabase
            .from("conversation_messages")
            .select("id, role, content, created_at")
            .eq("conversation_id", input.id)
            .order("created_at", { ascending: true })
            .limit(300);
          if (error) throw error;
          return {
            messages: data.map((row) => ({
              id: row.id,
              role: row.role === "assistant" ? ("assistant" as const) : ("user" as const),
              content: row.content,
              createdAt: row.created_at,
            })),
          };
        },
      }),
    ),
  },
});
