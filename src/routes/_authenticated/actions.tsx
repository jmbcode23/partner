import { createFileRoute } from "@tanstack/react-router";
import { ActionsScreen } from "@/features/actions/actions-screen";
import { actionsQueryOptions, projectsQueryOptions } from "@/features/app/queries";
import { RouteError, RouteNotFound, RoutePending } from "@/features/app/route-states";

export const Route = createFileRoute("/_authenticated/actions")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(actionsQueryOptions()),
      context.queryClient.ensureQueryData(projectsQueryOptions()),
    ]);
  },
  pendingComponent: RoutePending,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Your actions · Partner" },
      { name: "description", content: "See what is due, overdue, and done across your projects." },
      { property: "og:title", content: "Your actions · Partner" },
      {
        property: "og:description",
        content: "See what is due, overdue, and done across your projects.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ActionsScreen,
});
