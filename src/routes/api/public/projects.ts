import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";

const Project = z.object({
  id: z.uuid(),
  name: z.string(),
  durationDays: z.number().nullable(),
  isIndefinite: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
});
const projectFields = "id, name, duration_days, is_indefinite, created_at";
const toProject = (row: {
  id: string;
  name: string;
  duration_days: number | null;
  is_indefinite: boolean;
  created_at: string;
}) => ({
  id: row.id,
  name: row.name,
  durationDays: row.duration_days,
  isIndefinite: row.is_indefinite,
  createdAt: row.created_at,
});

export const Route = createFileRoute("/api/public/projects")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listProjects",
        output: z.object({ projects: z.array(Project) }),
        handler: async ({ supabase }) => {
          const { data, error } = await supabase
            .from("projects")
            .select(projectFields)
            .order("created_at", { ascending: false })
            .limit(200);
          if (error) throw error;
          return { projects: data.map(toProject) };
        },
      }),
      apiPost({
        name: "createProject",
        input: z.object({
          name: z.string().trim().min(1).max(120),
          isIndefinite: z.boolean(),
          durationDays: z.number().int().positive().max(3650).nullable(),
        }),
        output: Project,
        handler: async ({ input, userId, supabase }) => {
          const { data, error } = await supabase
            .from("projects")
            .insert({
              user_id: userId,
              name: input.name,
              is_indefinite: input.isIndefinite,
              duration_days: input.isIndefinite ? null : input.durationDays,
            })
            .select(projectFields)
            .single();
          if (error?.code === "23505")
            throw apiError(409, "A project with this name already exists.");
          if (error) throw error;
          return toProject(data);
        },
      }),
    ),
  },
});
