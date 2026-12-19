import { createFileRoute } from "@tanstack/react-router";
import { AuthScreen } from "@/features/auth/auth-screen";

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { mode?: "sign-up" } =>
    search["mode"] === "sign-up" ? { mode: "sign-up" } : {},
  head: () => ({
    meta: [
      { title: "Sign in · Partner" },
      {
        name: "description",
        content: "Sign in to keep meeting notes, actions, and plans together.",
      },
      { property: "og:title", content: "Sign in · Partner" },
      {
        property: "og:description",
        content: "Sign in to keep meeting notes, actions, and plans together.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthScreen,
});
