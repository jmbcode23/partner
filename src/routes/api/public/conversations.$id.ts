import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers, apiPatch } from "@/lib/api-route";

const Conversation = z.object({
  id: z.uuid(),
  title: z.string(),
  projectId: z.uuid().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});
const fields = "id, title, project_id, created_at, updated_at";
const toConversation = (row: {
  id: string;
  title: string;
  project_id: string | null;
  created_at: string;
  updated_at: string;
}) => ({
  id: row.id,
  title: row.title,
  projectId: row.project_id,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const Route = createFileRoute("/api/public/conversations/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getConversation",
        input: z.object({ id: z.uuid() }),
        output: Conversation,
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase
            .from("conversation_threads")
            .select(fields)
            .eq("id", input.id)
            .maybeSingle();
          if (error) throw error;
          if (!data) throw apiError(404, "Conversation not found");
          return toConversation(data);
        },
      }),
      apiPatch({
        name: "renameConversation",
        input: z.object({ id: z.uuid(), title: z.string().trim().min(1).max(160) }),
        output: Conversation,
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase
            .from("conversation_threads")
            .update({ title: input.title })
            .eq("id", input.id)
            .select(fields)
            .maybeSingle();
          if (error) throw error;
          if (!data) throw apiError(404, "Conversation not found");
          return toConversation(data);
        },
      }),
      apiDelete({
        name: "deleteConversation",
        input: z.object({ id: z.uuid() }),
        output: z.object({ deleted: z.literal(true) }),
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase
            .from("conversation_threads")
            .delete()
            .eq("id", input.id)
            .select("id")
            .maybeSingle();
          if (error) throw error;
          if (!data) throw apiError(404, "Conversation not found");
          return { deleted: true as const };
        },
      }),
    ),
  },
});
