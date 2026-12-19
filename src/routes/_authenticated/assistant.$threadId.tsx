import { createFileRoute } from "@tanstack/react-router";
import { ConversationScreen } from "@/features/assistant/conversation-screen";
import { conversationQueryOptions, messagesQueryOptions } from "@/features/app/queries";
import { RouteError, RouteNotFound, RoutePending } from "@/features/app/route-states";

export const Route = createFileRoute("/_authenticated/assistant/$threadId")({
  loader: async ({ context, params }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(conversationQueryOptions(params.threadId)),
      context.queryClient.ensureQueryData(messagesQueryOptions(params.threadId)),
    ]);
  },
  pendingComponent: RoutePending,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Saved conversation · Partner" },
      {
        name: "description",
        content: "Continue a saved conversation about your notes, priorities, and plans.",
      },
      { property: "og:title", content: "Saved conversation · Partner" },
      {
        property: "og:description",
        content: "Continue a saved conversation about your notes, priorities, and plans.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: function AssistantThread() {
    const { threadId } = Route.useParams();
    return <ConversationScreen key={threadId} threadId={threadId} />;
  },
});
