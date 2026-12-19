import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers, apiPatch } from "@/lib/api-route";

const Profile = z.object({
  userId: z.uuid(),
  displayName: z.string(),
  preferences: z.record(z.string(), z.string()),
});
function asRecord(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}
const toProfile = (row: { user_id: string; display_name: string; preferences: unknown }) => ({
  userId: row.user_id,
  displayName: row.display_name,
  preferences: asRecord(row.preferences),
});

export const Route = createFileRoute("/api/public/profile")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMyProfile",
        output: Profile,
        handler: async ({ userId, supabase }) => {
          const { data, error } = await supabase
            .from("profiles")
            .select("user_id, display_name, preferences")
            .eq("user_id", userId)
            .maybeSingle();
          if (error) throw error;
          if (!data) {
            const { data: created, error: createError } = await supabase
              .from("profiles")
              .insert({ user_id: userId })
              .select("user_id, display_name, preferences")
              .single();
            if (createError) throw createError;
            return toProfile(created);
          }
          return toProfile(data);
        },
      }),
      apiPatch({
        name: "saveMyProfile",
        input: z.object({
          displayName: z.string().trim().max(120),
          preferences: z.record(z.string(), z.string()),
        }),
        output: Profile,
        handler: async ({ input, userId, supabase }) => {
          const { data, error } = await supabase
            .from("profiles")
            .upsert({
              user_id: userId,
              display_name: input.displayName,
              preferences: input.preferences,
            })
            .select("user_id, display_name, preferences")
            .single();
          if (error) throw error;
          return toProfile(data);
        },
      }),
    ),
  },
});
