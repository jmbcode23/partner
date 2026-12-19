import { toast } from "sonner";

import { appApi } from "./api";
import { supabase } from "@/integrations/supabase/client";

export type PushResult =
  "registered" | "not-configured" | "unsupported" | "open-in-new-tab" | "denied";

const TOKEN_KEY = "partner.push-token";
const APP_NAME = "partner-push";
let activeUserId: string | null = null;
let stopListening: (() => void) | undefined;

function readRegistration(): { token: string; userId: string | null } | null {
  const stored = window.localStorage.getItem(TOKEN_KEY);
  if (!stored) return null;
  try {
    const record: unknown = JSON.parse(stored);
    if (
      record &&
      typeof record === "object" &&
      "token" in record &&
      "userId" in record &&
      typeof record.token === "string" &&
      typeof record.userId === "string"
    )
      return { token: record.token, userId: record.userId };
  } catch {
    // Registrations from the earlier version have no owner; release them before reuse.
  }
  return { token: stored, userId: null };
}

function readConfig() {
  const appId = import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_APP_ID"] as
    string | undefined;
  const apiKey = import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_WEB_API_KEY"] as
    string | undefined;
  const projectId = import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_PROJECT_ID"] as
    string | undefined;
  const vapidKey = import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_VAPID_KEY"] as
    string | undefined;
  const messagingSenderId = appId?.split(":")[1] ?? "";
  if (!appId || !apiKey || !projectId || !vapidKey || !messagingSenderId) return null;
  return { vapidKey, config: { apiKey, projectId, appId, messagingSenderId } };
}

async function getPushMessaging(config: Record<string, string>) {
  const { getMessaging } = await import("firebase/messaging");
  const { initializeApp, getApps } = await import("firebase/app");
  const app = getApps().find((item) => item.name === APP_NAME) ?? initializeApp(config, APP_NAME);
  return getMessaging(app);
}

/** True when this browser already registered for reminders under the signed-in account. */
export function isPushRegisteredHere(userId: string): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted" &&
    readRegistration()?.userId === userId
  );
}

/** Shows reminders that arrive while the app is open, when the browser itself stays silent. */
export async function listenForOpenAppPush(userId: string): Promise<void> {
  const settings = readConfig();
  if (!settings || !isPushRegisteredHere(userId)) return;
  const { onMessage } = await import("firebase/messaging");
  const messaging = await getPushMessaging(settings.config);
  if (activeUserId !== userId || !isPushRegisteredHere(userId)) return;
  stopListening?.();
  stopListening = onMessage(messaging, (payload) => {
    if (activeUserId !== userId || !isPushRegisteredHere(userId)) return;
    const title = payload.notification?.title ?? "Partner";
    const body = payload.notification?.body;
    toast(title, body ? { description: body } : undefined);
  });
}

export async function enableWebPush(): Promise<PushResult> {
  const settings = readConfig();
  if (!settings) return "not-configured";
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator)
  )
    return "unsupported";
  if (window.top !== window.self) return "open-in-new-tab";
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to turn on notifications.");
  await syncPushAccount(user.id);
  const { isSupported, getToken } = await import("firebase/messaging");
  if (!(await isSupported())) return "unsupported";
  const permission =
    Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  const query = new URLSearchParams(settings.config).toString();
  const serviceWorkerRegistration = await navigator.serviceWorker.register(
    `/firebase-messaging-sw.js?${query}`,
  );
  const token = await getToken(await getPushMessaging(settings.config), {
    vapidKey: settings.vapidKey,
    serviceWorkerRegistration,
  });
  if (!token) return "denied";
  window.localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, userId: user.id }));
  try {
    if (activeUserId !== user.id) throw new Error("Your account changed. Please try again.");
    await appApi<{ saved: true }>("/api/public/push-tokens", "POST", {
      token,
      platform: "web",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  } catch (error) {
    await releasePushForThisBrowser();
    throw error;
  }
  if (activeUserId !== user.id) {
    await releasePushForThisBrowser();
    throw new Error("Your account changed. Please turn on notifications again.");
  }
  void listenForOpenAppPush(user.id);
  return "registered";
}

/** Stops this browser receiving the signed-in account's reminders; call before signing out. */
export async function releasePushForThisBrowser(): Promise<void> {
  if (typeof window === "undefined") return;
  stopListening?.();
  stopListening = undefined;
  const registration = readRegistration();
  if (!registration) return;
  // Unsubscribe locally first: even an offline server DELETE must not leave this browser receiving pushes.
  if ("serviceWorker" in navigator) {
    const worker = await navigator.serviceWorker.getRegistration("/firebase-messaging-sw.js");
    const subscription = await worker?.pushManager.getSubscription();
    if (subscription && !(await subscription.unsubscribe()))
      throw new Error(
        "Couldn't stop notifications on this browser. Please try again before signing out.",
      );
  }
  window.localStorage.removeItem(TOKEN_KEY);
  try {
    const input = encodeURIComponent(JSON.stringify({ token: registration.token }));
    await appApi<{ removed: true }>(`/api/public/push-tokens?input=${input}`, "DELETE");
  } catch {
    // The local subscription is gone; Firebase will reject the stale token on its next send.
  }
}

/** Called for initial session and every identity transition, including expiry and another tab's sign-out. */
export async function syncPushAccount(userId: string | null): Promise<void> {
  activeUserId = userId;
  stopListening?.();
  stopListening = undefined;
  if (typeof window === "undefined") return;
  const registration = readRegistration();
  if (registration && (!userId || registration.userId !== userId))
    await releasePushForThisBrowser();
  if (userId && activeUserId === userId) await listenForOpenAppPush(userId);
}

export function sendTestPush(): Promise<{ devices: number; sent: number }> {
  return appApi<{ devices: number; sent: number }>("/api/public/push-test", "POST");
}
