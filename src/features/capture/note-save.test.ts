import { expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (config: unknown) => config }));
vi.mock("@/lib/api-route", () => ({
  apiGet: (config: unknown) => config,
  apiPost: (config: unknown) => config,
  apiHandlers: (...handlers: unknown[]) => handlers,
}));
vi.mock("@/features/reminders/reminder-runs.server", () => {
  throw new Error("Reminder module unavailable");
});

import { Route } from "@/routes/api/public/notes";

it("returns the saved note successfully even when the reminder module cannot load", async () => {
  const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    // The route helper is mocked above so its POST handler can be exercised without HTTP or live data.
    const config = Route as unknown as {
      server: {
        handlers: [
          unknown,
          {
            handler: (context: unknown) => Promise<unknown>;
          },
        ];
      };
    };
    const rpc = vi.fn().mockResolvedValue({ data: [{ note_id: "saved-note" }], error: null });
    const result = await config.server.handlers[1].handler({
      input: {
        projectId: "project",
        title: "Notes",
        rawText: "Text",
        summary: "Summary",
        actions: [],
      },
      userId: "account-a",
      supabase: { rpc },
    });
    expect(rpc).toHaveBeenCalledOnce();
    expect(result).toEqual({ noteId: "saved-note", remindersScheduled: false });
    expect(errorLog).toHaveBeenCalledOnce();
  } finally {
    errorLog.mockRestore();
  }
});
