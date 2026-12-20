import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { isTimeNeeded, timeNeededAt, TIME_NEEDED_RULE } from "@/features/actions/time-needed";
import { apiError, apiHandlers, apiPatch, withoutUndefined } from "@/lib/api-route";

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

export const Route = createFileRoute("/api/public/actions/$id")({
  server: {
    handlers: apiHandlers(
      apiPatch({
        name: "updateActionItem",
        input: z.object({
          id: z.uuid(),
          status: z.enum(["due", "done"]).optional(),
          owner: z.string().trim().min(1).max(120).optional(),
          dueAt: z.iso.datetime({ offset: true }).optional(),
          durationDays: z
            .number()
            .positive()
            .max(365)
            .refine(isTimeNeeded, TIME_NEEDED_RULE)
            .optional(),
        }),
        output: Action,
        handler: async ({ input, userId, supabase }) => {
          const { data: current, error: currentError } = await supabase
            .from("action_items")
            .select("due_at, duration_days")
            .eq("id", input.id)
            .maybeSingle();
          if (currentError) throw currentError;
          if (!current) throw apiError(404, "Action not found");
          const { getUserTimeZone } = await import("@/features/reminders/reminder-runs.server");
          const timeZone = await getUserTimeZone(supabase, userId);
          const durationDays = timeNeededAt(
            input.durationDays ?? Number(current.duration_days),
            input.dueAt ?? current.due_at,
            timeZone,
          );
          const patch = withoutUndefined({
            status: input.status,
            completed_at:
              input.status === undefined
                ? undefined
                : input.status === "done"
                  ? new Date().toISOString()
                  : null,
            owner: input.owner,
            due_at: input.dueAt,
            duration_days: durationDays,
          });
          const { data, error } = await supabase
            .from("action_items")
            .update(patch)
            .eq("id", input.id)
            .select(
              "id, project_id, note_id, title, detail, owner, due_at, duration_days, priority, status, source_excerpt, created_at, completed_at",
            )
            .maybeSingle();
          if (error) throw error;
          if (!data) throw apiError(404, "Action not found");
          if (data.status === "due") {
            // A new due date, estimate or reopening starts a fresh reminder; the old one stops itself.
            try {
              const { getUserTimeZone, scheduleReminders } =
                await import("@/features/reminders/reminder-runs.server");
              await scheduleReminders(
                [{ id: data.id, dueAt: data.due_at, durationDays: Number(data.duration_days) }],
                await getUserTimeZone(supabase, userId),
              );
            } catch (scheduleError) {
              console.error("[reminders] could not schedule after an edit", scheduleError);
            }
          }
          return {
            id: data.id,
            projectId: data.project_id,
            noteId: data.note_id,
            title: data.title,
            detail: data.detail,
            owner: data.owner,
            dueAt: data.due_at,
            durationDays: Number(data.duration_days),
            priority: data.priority,
            status: data.status === "done" ? ("done" as const) : ("due" as const),
            sourceExcerpt: data.source_excerpt,
            createdAt: data.created_at,
            completedAt: data.completed_at,
          };
        },
      }),
    ),
  },
});
