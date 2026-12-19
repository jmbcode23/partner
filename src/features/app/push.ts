import { appApi } from "./api";

export type PushResult =
  "registered" | "not-configured" | "unsupported" | "open-in-new-tab" | "denied";

export async function enableWebPush(): Promise<PushResult> {
  const appId = import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_APP_ID"] as
    string | undefined;
  const apiKey = import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_WEB_API_KEY"] as
    string | undefined;
  const projectId = import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_PROJECT_ID"] as
    string | undefined;
  const vapidKey = import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_VAPID_KEY"] as
    string | undefined;
  const messagingSenderId = appId?.split(":")[1] ?? "";
  if (!appId || !apiKey || !projectId || !vapidKey || !messagingSenderId) return "not-configured";
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator)
  )
    return "unsupported";
  if (window.top !== window.self) return "open-in-new-tab";
  const { isSupported, getMessaging, getToken } = await import("firebase/messaging");
  const { initializeApp, getApps } = await import("firebase/app");
  if (!(await isSupported())) return "unsupported";
  const permission =
    Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  const config = { apiKey, projectId, appId, messagingSenderId };
  const query = new URLSearchParams(config).toString();
  const serviceWorkerRegistration = await navigator.serviceWorker.register(
    `/firebase-messaging-sw.js?${query}`,
  );
  const app =
    getApps().find((item) => item.name === "partner-push") ?? initializeApp(config, "partner-push");
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration });
  if (!token) return "denied";
  await appApi<{ saved: true }>("/api/public/push-tokens", "POST", { token, platform: "web" });
  return "registered";
}
