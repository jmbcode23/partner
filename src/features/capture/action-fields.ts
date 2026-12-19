export type MissingActionField = "owner" | "dueAt" | "durationDays";

export type ActionFieldValues = {
  owner: string;
  dueAt: string;
  durationDays: string | number;
};

export function getMissingActionFields(action: ActionFieldValues): MissingActionField[] {
  const missing: MissingActionField[] = [];
  if (!action.owner.trim()) missing.push("owner");
  if (!action.dueAt) missing.push("dueAt");
  const duration = Number(action.durationDays);
  if (!Number.isFinite(duration) || duration <= 0) missing.push("durationDays");
  return missing;
}
