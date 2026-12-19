import { supabaseAdmin } from "@/integrations/supabase/client.server";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/firebase_messaging";

export type PushMessage = { title: string; body: string; tag?: string };
export type PushOutcome = { devices: number; sent: number };

/**
 * Sends one notification to the devices registered by one account, and to no one else:
 * the device list is always read by that account's ID.
 */
export async function sendPushToUser(userId: string, message: PushMessage): Promise<PushOutcome> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["FIREBASE_MESSAGING_API_KEY"];
  if (!lovableKey) throw new Error("LOVABLE_API_KEY is not configured");
  if (!connectionKey) throw new Error("FIREBASE_MESSAGING_API_KEY is not configured");

  const { data: rows, error } = await supabaseAdmin
    .from("push_tokens")
    .select("id, token")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;

  const results = await Promise.allSettled(
    rows.map(async (row) => {
      const response = await fetch(`${GATEWAY_URL}/v1/projects/_/messages:send`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${lovableKey}`,
          "X-Connection-Api-Key": connectionKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            token: row.token,
            notification: { title: message.title, body: message.body },
            webpush: {
              notification: {
                icon: "/icons/partner-192.png",
                badge: "/icons/partner-192.png",
                ...(message.tag ? { tag: message.tag } : {}),
              },
            },
            data: { path: "/actions" },
          },
        }),
      });
      if (response.ok) return true;
      const body = await response.text();
      const stale =
        response.status === 404 ||
        (response.status === 400 && /registration token|UNREGISTERED/i.test(body));
      if (stale) {
        // The browser dropped this registration, so stop sending to it.
        await supabaseAdmin.from("push_tokens").delete().eq("id", row.id).eq("user_id", userId);
      } else {
        console.error(`[push] send failed [${response.status}]: ${body}`);
      }
      return false;
    }),
  );
  // A failed device must not restart a workflow step after another device already received its reminder.
  for (const result of results) {
    if (result.status === "rejected") console.error("[push] device send failed", result.reason);
  }
  return {
    devices: rows.length,
    sent: results.filter((result) => result.status === "fulfilled" && result.value).length,
  };
}
