import { createFileRoute } from "@tanstack/react-router";
import { AuthScreen } from "@/features/auth/auth-screen";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({ meta: [
    { title: "Sign in · Momentum" },
    { name: "description", content: "Sign in to keep meeting notes, actions, and plans together." },
    { property: "og:title", content: "Sign in · Momentum" },
    { property: "og:description", content: "Sign in to keep meeting notes, actions, and plans together." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: AuthScreen,
});
