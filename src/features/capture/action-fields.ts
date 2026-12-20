export type MissingActionField = "owner" | "dueAt" | "durationDays";

export type ActionFieldValues = {
  owner: string;
  dueAt: string;
  durationDays: string | number | null;
};

export type Priority = "high" | "normal" | "low";

/** An action as it stands on the note screen, before it is saved. `dueAt` is a local `YYYY-MM-DDTHH:mm`. */
export type DraftAction = {
  title: string;
  detail: string;
  owner: string;
  dueAt: string;
  durationDays: number | null;
  priority: Priority;
  sourceExcerpt: string;
};

export function getMissingActionFields(action: ActionFieldValues): MissingActionField[] {
  const missing: MissingActionField[] = [];
  if (!action.owner.trim()) missing.push("owner");
  if (!action.dueAt) missing.push("dueAt");
  const duration = Number(action.durationDays ?? 0);
  if (!Number.isFinite(duration) || duration <= 0) missing.push("durationDays");
  return missing;
}

const QUESTION: Record<MissingActionField, string> = {
  owner: "who owns it",
  dueAt: "when is it due",
  durationDays: "how much time does it need",
};

/** The follow-up question for one action's missing details; empty when nothing is missing. */
export function detailQuestion(missing: MissingActionField[]): string {
  const parts = missing.map((field) => QUESTION[field]);
  const last = parts.pop();
  if (!last) return "";
  const sentence = parts.length ? `${parts.join(", ")}, and ${last}?` : `${last}?`;
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}
