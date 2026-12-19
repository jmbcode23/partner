import { useState } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, MessageCircle, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { appApi } from "@/features/app/api";
import { conversationsQueryOptions, type ConversationRecord } from "@/features/app/queries";

type Conversation = ConversationRecord;

export function ConversationList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: result } = useSuspenseQuery(conversationsQueryOptions());
  const conversations = result.conversations;
  const [creating, setCreating] = useState(false);
  const [confirmId, setConfirmId] = useState("");

  async function createConversation() {
    setCreating(true);
    try {
      const created = await appApi<Conversation>("/api/public/conversations", "POST", {});
      void queryClient.invalidateQueries({ queryKey: conversationsQueryOptions().queryKey });
      await navigate({ to: "/assistant/$threadId", params: { threadId: created.id } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't start a conversation.");
    } finally {
      setCreating(false);
    }
  }

  async function deleteConversation(conversation: Conversation) {
    try {
      await appApi<{ deleted: true }>(`/api/public/conversations/${conversation.id}`, "DELETE");
      queryClient.setQueryData<{ conversations: Conversation[] }>(
        conversationsQueryOptions().queryKey,
        (current) =>
          current
            ? { conversations: current.conversations.filter((item) => item.id !== conversation.id) }
            : current,
      );
      setConfirmId("");
      toast.success("Conversation deleted.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete that conversation.");
    }
  }

  return (
    <>
      <section>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          A thinking partner
        </p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Ask Partner</h1>
            <p className="mt-3 max-w-xl text-[15px] leading-7 text-muted-foreground">
              Ask about your past notes, decide what deserves attention, or shape a plan for today.
            </p>
          </div>
          <Button
            type="button"
            disabled={creating}
            onClick={() => {
              void createConversation();
            }}
            className="min-h-11 rounded-control px-4"
          >
            <Plus className="mr-2 size-4" />
            {creating ? "Starting…" : "New conversation"}
          </Button>
        </div>
      </section>
      <section className="mt-9">
        <h2 className="font-display text-2xl">Your conversations</h2>
        {conversations.length === 0 ? (
          <div className="mt-4 border-t border-border pt-6">
            <p className="text-sm text-muted-foreground">
              Your questions and answers will stay together here.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void createConversation();
              }}
              className="mt-4 min-h-11 rounded-control"
            >
              <MessageCircle className="mr-2 size-4" />
              Start your first conversation
            </Button>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-border border-t border-border">
            {conversations.map((conversation) => (
              <li key={conversation.id} className="py-4">
                <div className="flex items-center gap-3">
                  <Link
                    to="/assistant/$threadId"
                    params={{ threadId: conversation.id }}
                    className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-4 rounded-control px-2 transition-colors hover:bg-secondary/60"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{conversation.title}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        Updated{" "}
                        {new Intl.DateTimeFormat(undefined, {
                          month: "short",
                          day: "numeric",
                        }).format(new Date(conversation.updatedAt))}
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Delete ${conversation.title}`}
                    onClick={() =>
                      setConfirmId((current) =>
                        current === conversation.id ? "" : conversation.id,
                      )
                    }
                    className="min-h-11 min-w-11 rounded-full text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                {confirmId === conversation.id && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-destructive/8 px-4 py-3">
                    <p className="flex-1 text-sm">
                      Delete this conversation and its saved messages?
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setConfirmId("")}
                        className="min-h-10 rounded-full px-3 text-xs"
                      >
                        Keep it
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        onClick={() => {
                          void deleteConversation(conversation);
                        }}
                        className="min-h-10 rounded-full px-3 text-xs"
                      >
                        Delete permanently
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
