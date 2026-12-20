import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { isTimeNeeded, timeNeededAt, TIME_NEEDED_RULE } from "@/features/actions/time-needed";
import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";

const Note = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  title: z.string(),
  rawText: z.string(),
  summary: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
});
const ActionDraft = z.object({
  title: z.string().trim().min(1).max(240),
  detail: z.string().max(1000),
  owner: z.string().trim().min(1).max(120),
  dueAt: z.iso.datetime({ offset: true }),
  durationDays: z.number().positive().max(365).refine(isTimeNeeded, TIME_NEEDED_RULE),
  priority: z.number().int().min(1).max(3),
  sourceExcerpt: z.string().max(500),
});

export const Route = createFileRoute("/api/public/notes")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listNotes",
        input: z.object({ projectId: z.uuid().optional() }),
        output: z.object({ notes: z.array(Note) }),
        handler: async ({ input, supabase }) => {
          let query = supabase
            .from("notes")
            .select("id, project_id, title, raw_text, summary, created_at")
            .order("created_at", { ascending: false })
            .limit(200);
          if (input.projectId) query = query.eq("project_id", input.projectId);
          const { data, error } = await query;
          if (error) throw error;
          return {
            notes: data.map((row) => ({
              id: row.id,
              projectId: row.project_id,
              title: row.title,
              rawText: row.raw_text,
              summary: row.summary,
              createdAt: row.created_at,
            })),
          };
        },
      }),
      apiPost({
        name: "saveNoteWithActions",
        input: z.object({
          projectId: z.uuid(),
          title: z.string().trim().min(1).max(120),
          rawText: z.string().trim().min(1).max(30000),
          summary: z.string().trim().min(1).max(2000),
          actions: z.array(ActionDraft).max(40),
        }),
        output: z.object({ noteId: z.uuid(), remindersScheduled: z.boolean() }),
        handler: async ({ input, userId, supabase }) => {
          const timeZone = input.actions.length
            ? await (
                await import("@/features/reminders/reminder-runs.server")
              ).getUserTimeZone(supabase, userId)
            : "UTC";
          const now = Date.now();
          const { data, error } = await supabase.rpc("save_note_with_actions", {
            p_project_id: input.projectId,
            p_title: input.title,
            p_raw_text: input.rawText,
            p_summary: input.summary,
            p_actions: input.actions.map((action) => ({
              title: action.title,
              detail: action.detail,
              owner: action.owner,
              due_at: action.dueAt,
              duration_days: timeNeededAt(action.durationDays, action.dueAt, timeZone, now),
              priority: action.priority,
              source_excerpt: action.sourceExcerpt,
            })),
          });
          if (error) throw error;
          const first = data[0];
          if (!first) throw new Error("Could not save this note");
          let remindersScheduled = false;
          try {
            const { getUserTimeZone, scheduleReminders } =
              await import("@/features/reminders/reminder-runs.server");
            const { data: saved, error: savedError } = await supabase
              .from("action_items")
              .select("id, due_at, duration_days")
              .eq("note_id", first.note_id);
            if (savedError) throw savedError;
            remindersScheduled = await scheduleReminders(
              saved.map((row) => ({
                id: row.id,
                dueAt: row.due_at,
                durationDays: Number(row.duration_days),
              })),
              await getUserTimeZone(supabase, userId),
            );
          } catch (scheduleError) {
            // The note is already saved; a failed start must not make the person save it twice.
            console.error("[reminders] could not schedule after saving a note", scheduleError);
          }
          return { noteId: first.note_id, remindersScheduled };
        },
      }),
    ),
  },
});
