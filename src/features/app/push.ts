import { toast } from "sonner";

import { appApi } from "./api";

export type PushResult =
  "registered" | "not-configured" | "unsupported" | "open-in-new-tab" | "denied";

const TOKEN_KEY = "partner.push-token";
const APP_NAME = "partner-push";
let listening = false;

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
export function isPushRegisteredHere(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted" &&
    window.localStorage.getItem(TOKEN_KEY) !== null
  );
}

/** Shows reminders that arrive while the app is open, when the browser itself stays silent. */
export async function listenForOpenAppPush(): Promise<void> {
  const settings = readConfig();
  if (listening || !settings || !isPushRegisteredHere()) return;
  listening = true;
  const { onMessage } = await import("firebase/messaging");
  onMessage(await getPushMessaging(settings.config), (payload) => {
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
  await appApi<{ saved: true }>("/api/public/push-tokens", "POST", {
    token,
    platform: "web",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  window.localStorage.setItem(TOKEN_KEY, token);
  void listenForOpenAppPush();
  return "registered";
}

/** Stops this browser receiving the signed-in account's reminders; call before signing out. */
export async function releasePushForThisBrowser(): Promise<void> {
  if (typeof window === "undefined") return;
  const token = window.localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  window.localStorage.removeItem(TOKEN_KEY);
  try {
    const input = encodeURIComponent(JSON.stringify({ token }));
    await appApi<{ removed: true }>(`/api/public/push-tokens?input=${input}`, "DELETE");
  } catch {
    // Signing out must still work offline; the next account to register here takes the device over.
  }
}

export function sendTestPush(): Promise<{ devices: number; sent: number }> {
  return appApi<{ devices: number; sent: number }>("/api/public/push-test", "POST");
}
