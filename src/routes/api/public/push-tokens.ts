import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/push-tokens")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "registerPushToken",
        input: z.object({
          token: z.string().min(1).max(4096),
          platform: z.literal("web"),
          timezone: z.string().min(1).max(64).optional(),
        }),
        output: z.object({ saved: z.literal(true) }),
        handler: async ({ input, userId, supabase }) => {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { safeTimeZone } = await import("@/features/reminders/reminder-schedule");
          const { getUserTimeZone, scheduleReminders } =
            await import("@/features/reminders/reminder-runs.server");

          // A browser belongs to whoever signed in last: take it away from any other account first.
          const { error: releaseError } = await supabaseAdmin
            .from("push_tokens")
            .delete()
            .eq("token", input.token)
            .neq("user_id", userId);
          if (releaseError) throw releaseError;
          const { error } = await supabase
            .from("push_tokens")
            .upsert(
              { user_id: userId, token: input.token, platform: input.platform },
              { onConflict: "token" },
            );
          if (error) throw error;

          if (input.timezone && safeTimeZone(input.timezone) === input.timezone) {
            const { data: profile, error: profileError } = await supabase
              .from("profiles")
              .select("display_name, preferences")
              .eq("user_id", userId)
              .maybeSingle();
            if (profileError) throw profileError;
            const current =
              profile &&
              typeof profile.preferences === "object" &&
              profile.preferences !== null &&
              !Array.isArray(profile.preferences)
                ? profile.preferences
                : {};
            const { error: saveError } = await supabase.from("profiles").upsert({
              user_id: userId,
              display_name: profile?.display_name ?? "",
              preferences: { ...current, timezone: input.timezone },
            });
            if (saveError) throw saveError;
          }

          // Actions saved before this device was registered get their reminders now.
          const { data: actions, error: actionsError } = await supabase
            .from("action_items")
            .select("id, due_at, duration_days")
            .eq("status", "due")
            .gte("due_at", new Date(Date.now() - 86_400_000).toISOString())
            .order("due_at", { ascending: true })
            .order("id", { ascending: true })
            .limit(200);
          if (actionsError) throw actionsError;
          await scheduleReminders(
            actions.map((row) => ({
              id: row.id,
              dueAt: row.due_at,
              durationDays: Number(row.duration_days),
            })),
            await getUserTimeZone(supabase, userId),
          );
          return { saved: true as const };
        },
      }),
      apiDelete({
        name: "removePushToken",
        input: z.object({ token: z.string().min(1).max(4096) }),
        output: z.object({ removed: z.literal(true) }),
        handler: async ({ input, supabase }) => {
          const { error } = await supabase.from("push_tokens").delete().eq("token", input.token);
          if (error) throw error;
          return { removed: true as const };
        },
      }),
    ),
  },
});
