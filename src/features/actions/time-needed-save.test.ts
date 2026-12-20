import { afterEach, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (config: unknown) => config }));
vi.mock("@/lib/api-route", () => ({
  apiGet: (config: unknown) => config,
  apiPost: (config: unknown) => config,
  apiPatch: (config: unknown) => config,
  apiHandlers: (...handlers: unknown[]) => handlers,
  withoutUndefined: (values: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)),
  apiError: (_status: number, message: string) => new Error(message),
}));
vi.mock("@/features/reminders/reminder-runs.server", () => ({
  getUserTimeZone: async () => "Africa/Johannesburg",
  scheduleReminders: async () => true,
}));
import { Route as Notes } from "@/routes/api/public/notes";
import { Route as Actions } from "@/routes/api/public/actions.$id";
type Config = { server: { handlers: { handler: (context: unknown) => Promise<unknown> }[] } };
const today = "2026-12-21T09:00:00+02:00";
function clock() {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-20T23:30:00Z"));
}
afterEach(() => vi.useRealTimers());
it("stores half a day for a note action due today in the account timezone", async () => {
  clock();
  const rpc = vi.fn().mockResolvedValue({ data: [{ note_id: "note" }], error: null });
  const chain = { select: () => chain, eq: async () => ({ data: [], error: null }) };
  await (Notes as unknown as Config).server.handlers[1]!.handler({
    input: {
      projectId: "project",
      title: "Note",
      rawText: "Note text",
      summary: "Summary",
      actions: [
        {
          title: "Task",
          detail: "",
          owner: "Sam",
          dueAt: today,
          durationDays: 3,
          priority: 1,
          sourceExcerpt: "",
        },
      ],
    },
    userId: "account",
    supabase: { rpc, from: () => chain },
  });
  expect(rpc.mock.calls[0]?.[1].p_actions[0].duration_days).toBe(0.5);
});
for (const input of [{ dueAt: today }, { durationDays: 3 }, { status: "done" }]) {
  it(`applies today's rule to the resulting action for ${Object.keys(input)[0]} edits`, async () => {
    clock();
    const update = vi.fn((patch: Record<string, unknown>) => {
      saved = patch;
      return chain;
    });
    let saved: Record<string, unknown> | undefined;
    const chain = {
      select: () => chain,
      eq: () => chain,
      update,
      maybeSingle: async () => ({
        data: saved
          ? { id: "action", due_at: today, duration_days: saved["duration_days"], status: "done" }
          : { due_at: today, duration_days: 3 },
        error: null,
      }),
    };
    await (Actions as unknown as Config).server.handlers[0]!.handler({
      input: { id: "action", ...input },
      userId: "account",
      supabase: { from: () => chain },
    });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ duration_days: 0.5 }));
  });
}
