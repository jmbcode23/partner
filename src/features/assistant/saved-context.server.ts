import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

/**
 * The signed-in person's recent notes and action items, as the reference data Partner answers from.
 * Reads through the person's own access, so it only ever holds their rows. Null when it can't be read.
 */
export async function loadSavedContext(supabase: SupabaseClient<Database>): Promise<string | null> {
  const [{ data: notes, error: notesError }, { data: actions, error: actionsError }] =
    await Promise.all([
      supabase
        .from("notes")
        .select("title, summary, raw_text, created_at")
        .order("created_at", { ascending: false })
        .limit(25),
      supabase
        .from("action_items")
        .select("title, detail, owner, due_at, duration_days, priority, status")
        .order("due_at", { ascending: true })
        .limit(60),
    ]);
  if (notesError || actionsError) return null;
  return JSON.stringify({
    recentNotes: (notes ?? []).map((note) => ({
      title: note.title,
      summary: note.summary,
      text: note.raw_text.slice(0, 1200),
      createdAt: note.created_at,
    })),
    actionItems: (actions ?? []).map((action) => ({
      title: action.title,
      detail: action.detail,
      owner: action.owner,
      dueAt: action.due_at,
      durationDays: action.duration_days,
      priority: action.priority,
      status: action.status,
    })),
  });
}
