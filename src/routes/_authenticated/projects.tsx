import { createFileRoute } from "@tanstack/react-router";
import { ProjectsScreen } from "@/features/projects/projects-screen";
import { projectsQueryOptions } from "@/features/app/queries";
import { RouteError, RouteNotFound, RoutePending } from "@/features/app/route-states";

export const Route = createFileRoute("/_authenticated/projects")({
  loader: ({ context }) => context.queryClient.ensureQueryData(projectsQueryOptions()),
  pendingComponent: RoutePending,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Projects · Partner" },
      {
        name: "description",
        content: "Group meeting notes and action items by project and set a finish line.",
      },
      { property: "og:title", content: "Projects · Partner" },
      {
        property: "og:description",
        content: "Group meeting notes and action items by project and set a finish line.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProjectsScreen,
});
