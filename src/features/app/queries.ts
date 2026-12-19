import { queryOptions } from "@tanstack/react-query";
import { appApi } from "./api";

export type ProjectRecord = {
  id: string;
  name: string;
  durationDays: number | null;
  isIndefinite: boolean;
  createdAt: string;
};
export type ActionRecord = {
  id: string;
  projectId: string;
  noteId: string | null;
  title: string;
  detail: string;
  owner: string;
  dueAt: string;
  durationDays: number;
  priority: number;
  status: "due" | "done";
  sourceExcerpt: string;
  createdAt: string;
  completedAt: string | null;
};
export type ConversationRecord = {
  id: string;
  title: string;
  projectId: string | null;
  createdAt: string;
  updatedAt: string;
};
export type MessageRecord = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};
export type ProfileRecord = {
  userId: string;
  displayName: string;
  preferences: Record<string, string>;
};

export const projectsQueryOptions = () =>
  queryOptions({
    queryKey: ["projects"],
    queryFn: () => appApi<{ projects: ProjectRecord[] }>("/api/public/projects"),
    staleTime: 30_000,
  });
export const actionsQueryOptions = () =>
  queryOptions({
    queryKey: ["actions"],
    queryFn: () => appApi<{ actions: ActionRecord[] }>("/api/public/actions"),
    staleTime: 15_000,
  });
export const conversationsQueryOptions = () =>
  queryOptions({
    queryKey: ["conversations"],
    queryFn: () => appApi<{ conversations: ConversationRecord[] }>("/api/public/conversations"),
    staleTime: 30_000,
  });
export const conversationQueryOptions = (id: string) =>
  queryOptions({
    queryKey: ["conversation", id],
    queryFn: () => appApi<ConversationRecord>(`/api/public/conversations/${id}`),
    staleTime: 30_000,
  });
export const messagesQueryOptions = (id: string) =>
  queryOptions({
    queryKey: ["conversation-messages", id],
    queryFn: () =>
      appApi<{ messages: MessageRecord[] }>(`/api/public/conversations/${id}/messages`),
    staleTime: 15_000,
  });
export const profileQueryOptions = () =>
  queryOptions({
    queryKey: ["profile"],
    queryFn: () => appApi<ProfileRecord>("/api/public/profile"),
    staleTime: 60_000,
  });
