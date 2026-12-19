import { createFileRoute } from "@tanstack/react-router";
import { CaptureScreen } from "@/features/capture/capture-screen";
import { projectsQueryOptions } from "@/features/app/queries";
import { RouteError, RouteNotFound, RoutePending } from "@/features/app/route-states";

export const Route = createFileRoute("/_authenticated/capture")({
  loader: ({ context }) => context.queryClient.ensureQueryData(projectsQueryOptions()),
  pendingComponent: RoutePending,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Capture a note · Partner" },
      {
        name: "description",
        content: "Turn meeting notes and transcripts into a clear summary and owned next steps.",
      },
      { property: "og:title", content: "Capture a note · Partner" },
      {
        property: "og:description",
        content: "Turn meeting notes and transcripts into a clear summary and owned next steps.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CaptureScreen,
});
