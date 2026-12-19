import { createFileRoute } from "@tanstack/react-router";
import { ConversationList } from "@/features/assistant/conversation-list";
import { conversationsQueryOptions } from "@/features/app/queries";
import { RouteError, RouteNotFound, RoutePending } from "@/features/app/route-states";

export const Route = createFileRoute("/_authenticated/assistant/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(conversationsQueryOptions()),
  pendingComponent: RoutePending,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Ask Partner · Your conversations" },
      {
        name: "description",
        content: "Ask questions about past notes, set priorities, and plan your day.",
      },
      { property: "og:title", content: "Ask Partner · Your conversations" },
      {
        property: "og:description",
        content: "Ask questions about past notes, set priorities, and plan your day.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ConversationList,
});
