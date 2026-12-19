import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/projects/$id")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "deleteProject",
        input: z.object({ id: z.uuid() }),
        output: z.object({ deleted: z.literal(true) }),
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase
            .from("projects")
            .delete()
            .eq("id", input.id)
            .select("id")
            .maybeSingle();
          if (error) throw error;
          if (!data) throw apiError(404, "Project not found");
          return { deleted: true as const };
        },
      }),
    ),
  },
});
