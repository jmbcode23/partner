import type { SupabaseClient } from "@supabase/supabase-js";

import { localDate } from "@/features/reminders/reminder-schedule";

import type { Database } from "@/integrations/supabase/types";

const DAY_MS = 86_400_000;
const priorityNames: Record<number, string> = { 1: "high", 2: "normal", 3: "low" };

/** The day a project is planned to end; null when it runs with no deadline. */
export function projectDeadline(
  project: {
    created_at: string;
    duration_days: number | null;
    is_indefinite: boolean;
  },
  timeZone: string,
): string | null {
  if (project.is_indefinite || project.duration_days === null) return null;
  const started = Date.parse(project.created_at);
  if (Number.isNaN(started)) return null;
  const startDay = Date.parse(`${localDate(started, timeZone)}T00:00:00Z`);
  return new Date(startDay + project.duration_days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The signed-in person's projects, action items and recent notes, as the reference data Partner
 * answers from. Reads through the person's own access, so it only ever holds their rows.
 * Null when it can't be read.
 */
export async function loadSavedContext(
  supabase: SupabaseClient<Database>,
  timeZone: string,
): Promise<string | null> {
  const [projects, notes, actions] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, duration_days, is_indefinite, created_at")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("notes")
      .select("title, summary, raw_text, created_at, project_id")
      .order("created_at", { ascending: false })
      .limit(25),
    // What is still open comes first, so a long history of finished work never crowds it out.
    supabase
      .from("action_items")
      .select("id, project_id, title, detail, owner, due_at, duration_days, priority, status")
      .order("status", { ascending: false })
      .order("due_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(150),
  ]);
  if (projects.error || notes.error || actions.error) return null;
  const names = new Map(projects.data.map((project) => [project.id, project.name]));
  return JSON.stringify({
    projects: projects.data.map((project) => ({
      name: project.name,
      deadline: projectDeadline(project, timeZone) ?? "no deadline",
      plannedDays: project.is_indefinite ? null : project.duration_days,
      startedOn: localDate(Date.parse(project.created_at), timeZone),
    })),
    actionItems: actions.data.map((action) => ({
      id: action.id,
      project: names.get(action.project_id) ?? "Unknown project",
      title: action.title,
      detail: action.detail,
      owner: action.owner,
      dueAt: action.due_at,
      durationDays: action.duration_days,
      priority: priorityNames[action.priority] ?? "normal",
      status: action.status,
    })),
    recentNotes: notes.data.map((note) => ({
      project: names.get(note.project_id) ?? "Unknown project",
      title: note.title,
      summary: note.summary,
      text: note.raw_text.slice(0, 1200),
      createdAt: note.created_at,
    })),
  });
}
