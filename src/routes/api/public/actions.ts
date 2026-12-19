import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";

const Action = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  noteId: z.uuid().nullable(),
  title: z.string(),
  detail: z.string(),
  owner: z.string(),
  dueAt: z.iso.datetime({ offset: true }),
  durationDays: z.number().positive(),
  priority: z.number().int().min(1).max(3),
  status: z.enum(["due", "done"]),
  sourceExcerpt: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  completedAt: z.iso.datetime({ offset: true }).nullable(),
});
const actionFields =
  "id, project_id, note_id, title, detail, owner, due_at, duration_days, priority, status, source_excerpt, created_at, completed_at";
const toAction = (row: {
  id: string;
  project_id: string;
  note_id: string | null;
  title: string;
  detail: string;
  owner: string;
  due_at: string;
  duration_days: number;
  priority: number;
  status: string;
  source_excerpt: string;
  created_at: string;
  completed_at: string | null;
}) => ({
  id: row.id,
  projectId: row.project_id,
  noteId: row.note_id,
  title: row.title,
  detail: row.detail,
  owner: row.owner,
  dueAt: row.due_at,
  durationDays: Number(row.duration_days),
  priority: row.priority,
  status: row.status === "done" ? ("done" as const) : ("due" as const),
  sourceExcerpt: row.source_excerpt,
  createdAt: row.created_at,
  completedAt: row.completed_at,
});

export const Route = createFileRoute("/api/public/actions")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listActionItems",
        input: z.object({
          projectId: z.uuid().optional(),
          status: z.enum(["due", "done"]).optional(),
        }),
        output: z.object({ actions: z.array(Action) }),
        handler: async ({ input, supabase }) => {
          let query = supabase
            .from("action_items")
            .select(actionFields)
            .order("priority", { ascending: true })
            .order("due_at", { ascending: true })
            .order("id", { ascending: true })
            .limit(500);
          if (input.projectId) query = query.eq("project_id", input.projectId);
          if (input.status) query = query.eq("status", input.status);
          const { data, error } = await query;
          if (error) throw error;
          return { actions: data.map(toAction) };
        },
      }),
    ),
  },
});
