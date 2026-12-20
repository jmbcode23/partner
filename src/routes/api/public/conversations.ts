import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiGet, apiPost } from "@/lib/api-route";

const Conversation = z.object({
  id: z.uuid(),
  title: z.string(),
  projectId: z.uuid().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});
const fields = "id, title, project_id, created_at, updated_at";

export const Route = createFileRoute("/api/public/conversations")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listConversations",
        output: z.object({ conversations: z.array(Conversation) }),
        handler: async ({ supabase }) => {
          const { data, error } = await supabase
            .from("conversation_threads")
            // Only conversations the person actually sent something in.
            .select(`${fields}, conversation_messages!inner(id)`)
            .order("updated_at", { ascending: false })
            .limit(1, { referencedTable: "conversation_messages" })
            .limit(100);
          if (error) throw error;
          return {
            conversations: data.map((row) => ({
              id: row.id,
              title: row.title,
              projectId: row.project_id,
              createdAt: row.created_at,
              updatedAt: row.updated_at,
            })),
          };
        },
      }),
      apiPost({
        name: "createConversation",
        input: z.object({
          title: z.string().trim().min(1).max(160).optional(),
          projectId: z.uuid().nullable().optional(),
        }),
        output: Conversation,
        handler: async ({ input, userId, supabase }) => {
          const { data, error } = await supabase
            .from("conversation_threads")
            .insert({
              user_id: userId,
              title: input.title ?? "New conversation",
              ...(input.projectId === undefined ? {} : { project_id: input.projectId }),
            })
            .select(fields)
            .single();
          if (error) throw error;
          return {
            id: data.id,
            title: data.title,
            projectId: data.project_id,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
          };
        },
      }),
    ),
  },
});
