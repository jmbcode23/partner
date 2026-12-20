import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { projectDeadline } from "./saved-context.server";

/** What Partner may change when the person asks: start a project, and tick an action off or back on. */
export const partnerTools = [
  {
    type: "function",
    name: "create_project",
    description:
      "Create a project for the person. Use only when they ask for a new project and have said its name and whether it has a deadline.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "The project's name, as the person said it." },
        duration_days: {
          type: ["integer", "null"],
          description:
            "Whole days from today until the project's deadline. Null when the person said it has no deadline.",
        },
      },
      required: ["name", "duration_days"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    type: "function",
    name: "set_action_status",
    description:
      "Mark one of the person's action items as done, or as due again when they say it is not finished after all.",
    parameters: {
      type: "object",
      properties: {
        action_id: {
          type: "string",
          description: "The id of the action item in the saved context.",
        },
        status: { type: "string", enum: ["done", "due"] },
      },
      required: ["action_id", "status"],
      additionalProperties: false,
    },
    strict: true,
  },
] as const;

const CreateProject = z.object({
  name: z.string().trim().min(1).max(120),
  duration_days: z.number().int().positive().max(3650).nullable(),
});
const SetActionStatus = z.object({ action_id: z.uuid(), status: z.enum(["done", "due"]) });

export type PartnerToolResult = {
  /** What happened, as verified in the saved data; this is what Partner reports back. */
  output: Record<string, unknown>;
  /** True when saved data changed, so open screens can refresh. */
  changed: boolean;
};

type Account = { supabase: SupabaseClient<Database>; userId: string; timeZone: string };

function parseArguments(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

async function createProject(account: Account, raw: unknown): Promise<PartnerToolResult> {
  const input = CreateProject.safeParse(raw);
  if (!input.success) {
    return {
      output: {
        status: "failed",
        reason:
          "A project needs a name of up to 120 characters and a deadline of 1 to 3650 days, or no deadline.",
      },
      changed: false,
    };
  }
  const { supabase, userId } = account;
  const fields = "id, name, duration_days, is_indefinite, created_at";
  const findExisting = async () => {
    let offset = 0;
    for (;;) {
      const { data, error } = await supabase
        .from("projects")
        .select(fields)
        .order("id")
        .range(offset, offset + 199);
      if (error) throw error;
      const same = data.find(
        (project) => project.name.trim().toLowerCase() === input.data.name.toLowerCase(),
      );
      if (same || data.length === 0) return same;
      offset += data.length;
    }
  };
  let same;
  try {
    same = await findExisting();
  } catch {
    return { output: { status: "failed", reason: "Projects could not be read." }, changed: false };
  }
  if (same) {
    return {
      output: {
        status: "already_exists",
        project: {
          name: same.name,
          deadline: projectDeadline(same, account.timeZone) ?? "no deadline",
        },
      },
      changed: false,
    };
  }
  const { data, error } = await supabase
    .from("projects")
    .insert({
      user_id: userId,
      name: input.data.name,
      is_indefinite: input.data.duration_days === null,
      duration_days: input.data.duration_days,
    })
    .select(fields)
    .single();
  if (error?.code === "23505") {
    try {
      const existing = await findExisting();
      if (existing)
        return {
          output: {
            status: "already_exists",
            project: {
              name: existing.name,
              deadline: projectDeadline(existing, account.timeZone) ?? "no deadline",
            },
          },
          changed: false,
        };
    } catch {
      /* Fall through to the save failure if the row cannot be read. */
    }
  }
  if (error)
    return {
      output: { status: "failed", reason: "The project could not be saved." },
      changed: false,
    };
  return {
    output: {
      status: "created",
      project: {
        name: data.name,
        deadline: projectDeadline(data, account.timeZone) ?? "no deadline",
      },
    },
    changed: true,
  };
}

async function setActionStatus(account: Account, raw: unknown): Promise<PartnerToolResult> {
  const input = SetActionStatus.safeParse(raw);
  if (!input.success) {
    return {
      output: {
        status: "failed",
        reason: "That is not one of the action items in the saved context.",
      },
      changed: false,
    };
  }
  const { supabase, userId } = account;
  const { data: current, error: currentError } = await supabase
    .from("action_items")
    .select("id, title, status")
    .eq("id", input.data.action_id)
    .maybeSingle();
  if (currentError)
    return {
      output: { status: "failed", reason: "The action could not be read." },
      changed: false,
    };
  if (!current) return { output: { status: "not_found" }, changed: false };
  if (current.status === input.data.status) {
    return {
      output: { status: "unchanged", action: { title: current.title, status: current.status } },
      changed: false,
    };
  }
  const { data, error } = await supabase
    .from("action_items")
    .update({
      status: input.data.status,
      completed_at: input.data.status === "done" ? new Date().toISOString() : null,
    })
    .eq("id", input.data.action_id)
    .select("id, title, status, due_at, duration_days")
    .maybeSingle();
  if (error || !data) {
    return {
      output: { status: "failed", reason: "The action could not be updated." },
      changed: false,
    };
  }
  if (data.status === "due") {
    // Reopening starts a fresh reminder; a finished action's reminders stop themselves.
    try {
      const { getUserTimeZone, scheduleReminders } =
        await import("@/features/reminders/reminder-runs.server");
      await scheduleReminders(
        [{ id: data.id, dueAt: data.due_at, durationDays: Number(data.duration_days) }],
        await getUserTimeZone(supabase, userId),
      );
    } catch (scheduleError) {
      console.error("[reminders] could not schedule after reopening", scheduleError);
    }
  }
  return {
    output: { status: "updated", action: { title: data.title, status: data.status } },
    changed: true,
  };
}

/** Carries out one thing Partner was asked to do, as the signed-in person and only on their own data. */
export async function runPartnerTool(
  account: Account,
  name: string,
  rawArguments: string,
): Promise<PartnerToolResult> {
  const input = parseArguments(rawArguments);
  if (name === "create_project") return createProject(account, input);
  if (name === "set_action_status") return setActionStatus(account, input);
  return { output: { status: "failed", reason: "Partner cannot do that." }, changed: false };
}
