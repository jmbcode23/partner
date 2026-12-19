import { createFileRoute } from "@tanstack/react-router";
import { ProfileScreen } from "@/features/profile/profile-screen";
import { profileQueryOptions } from "@/features/app/queries";
import { RouteError, RouteNotFound, RoutePending } from "@/features/app/route-states";

export const Route = createFileRoute("/_authenticated/profile")({
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQueryOptions()),
  pendingComponent: RoutePending,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Your account · Partner" },
      { name: "description", content: "Manage your profile, reminders, and Partner account." },
      { property: "og:title", content: "Your account · Partner" },
      {
        property: "og:description",
        content: "Manage your profile, reminders, and Partner account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProfileScreen,
});
