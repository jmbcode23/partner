import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/reminders/reminder-runs.server", () => ({
  getUserTimeZone: async () => "Africa/Johannesburg",
  scheduleReminders: vi.fn(async () => true),
}));

import { runPartnerTool } from "./partner-tools.server";
import { projectDeadline } from "./saved-context.server";

type Row = Record<string, unknown>;

/** A stand-in for the person's own data: only what the tools read and write. */
function account(tables: { projects?: Row[]; action_items?: Row[] }) {
  const data: Record<string, Row[]> = {
    projects: tables.projects ?? [],
    action_items: tables.action_items ?? [],
  };
  const from = (table: string) => {
    let rows = data[table] ?? [];
    let patch: Row | undefined;
    let error: { code: string } | null = null;
    const run = () => {
      if (patch) for (const row of rows) Object.assign(row, patch);
      return rows;
    };
    const query = {
      select: () => query,
      limit: () => query,
      order: () => query,
      range: (start: number, end: number) => {
        rows = rows.slice(start, end + 1);
        return query;
      },
      eq: (column: string, value: unknown) => {
        rows = rows.filter((row) => row[column] === value);
        return query;
      },
      insert: (row: Row) => {
        if (
          table === "projects" &&
          data[table]?.some(
            (existing) =>
              String(existing["name"]).trim().toLowerCase() ===
              String(row["name"]).trim().toLowerCase(),
          )
        ) {
          error = { code: "23505" };
          rows = [];
          return query;
        }
        const saved = {
          id: `new-${data[table]?.length}`,
          created_at: "2026-12-20T10:00:00Z",
          ...row,
        };
        data[table]?.push(saved);
        rows = [saved];
        return query;
      },
      update: (values: Row) => {
        patch = values;
        return query;
      },
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      single: async () => ({ data: run()[0] ?? null, error }),
      then: (resolve: (value: { data: Row[]; error: null }) => unknown) =>
        resolve({ data: run(), error: null }),
    };
    return query;
  };
  return {
    data,
    account: { supabase: { from }, userId: "me", timeZone: "Africa/Johannesburg" } as never,
  };
}

const action = {
  id: "7f1c1e0a-3b7e-4f39-9d0e-0c1a2b3c4d5e",
  title: "Send the budget",
  status: "due",
  completed_at: null,
  due_at: "2026-12-22T09:00:00+02:00",
  duration_days: 1,
};

describe("what Partner may change when asked", () => {
  it("creates a project with no deadline", async () => {
    const { data, account: me } = account({});
    const result = await runPartnerTool(
      me,
      "create_project",
      JSON.stringify({ name: "Mobile Redesign", duration_days: null }),
    );
    expect(result.changed).toBe(true);
    expect(result.output).toEqual({
      status: "created",
      project: { name: "Mobile Redesign", deadline: "no deadline" },
    });
    expect(data["projects"]).toMatchObject([
      { name: "Mobile Redesign", is_indefinite: true, duration_days: null, user_id: "me" },
    ]);
  });

  it("creates a project with a deadline counted in days", async () => {
    const { data, account: me } = account({});
    const result = await runPartnerTool(
      me,
      "create_project",
      JSON.stringify({ name: "Launch", duration_days: 30 }),
    );
    expect(data["projects"]).toMatchObject([{ is_indefinite: false, duration_days: 30 }]);
    expect(result.output).toMatchObject({ project: { deadline: "2027-01-19" } });
  });

  it("does not create a second project with the same name", async () => {
    const { data, account: me } = account({
      projects: [
        {
          id: "p",
          name: "Launch",
          duration_days: null,
          is_indefinite: true,
          created_at: "2026-12-01T00:00:00Z",
        },
      ],
    });
    const result = await runPartnerTool(
      me,
      "create_project",
      JSON.stringify({ name: " launch ", duration_days: 10 }),
    );
    expect(result.changed).toBe(false);
    expect(result.output).toMatchObject({ status: "already_exists" });
    expect(data["projects"]).toHaveLength(1);
  });

  it("reports already exists when simultaneous inserts conflict", async () => {
    const { data, account: me } = account({});
    const results = await Promise.all(
      ["Launch", " launch "].map((name) =>
        runPartnerTool(me, "create_project", JSON.stringify({ name, duration_days: null })),
      ),
    );
    expect(data["projects"]).toHaveLength(1);
    expect(results.map((result) => result.output["status"]).sort()).toEqual([
      "already_exists",
      "created",
    ]);
  });

  it("refuses a project without a usable name or deadline", async () => {
    const { data, account: me } = account({});
    for (const input of [
      { name: "  ", duration_days: null },
      { name: "X", duration_days: 0 },
    ]) {
      const result = await runPartnerTool(me, "create_project", JSON.stringify(input));
      expect(result).toMatchObject({ changed: false, output: { status: "failed" } });
    }
    expect(data["projects"]).toHaveLength(0);
  });

  it("marks an action item as done", async () => {
    const { data, account: me } = account({ action_items: [{ ...action }] });
    const result = await runPartnerTool(
      me,
      "set_action_status",
      JSON.stringify({ action_id: action.id, status: "done" }),
    );
    expect(result).toEqual({
      changed: true,
      output: { status: "updated", action: { title: "Send the budget", status: "done" } },
    });
    expect(data["action_items"]?.[0]?.["status"]).toBe("done");
    expect(data["action_items"]?.[0]?.["completed_at"]).toEqual(expect.any(String));
  });

  it("puts an action item back to due and clears when it was finished", async () => {
    const { data, account: me } = account({
      action_items: [{ ...action, status: "done", completed_at: "2026-12-20T08:00:00Z" }],
    });
    const result = await runPartnerTool(
      me,
      "set_action_status",
      JSON.stringify({ action_id: action.id, status: "due" }),
    );
    expect(result.changed).toBe(true);
    expect(data["action_items"]?.[0]).toMatchObject({ status: "due", completed_at: null });
  });

  it("changes nothing for an action it cannot find or anything else it is asked", async () => {
    const { data, account: me } = account({ action_items: [{ ...action }] });
    const missing = await runPartnerTool(
      me,
      "set_action_status",
      JSON.stringify({ action_id: "00000000-0000-4000-8000-000000000000", status: "done" }),
    );
    expect(missing).toEqual({ changed: false, output: { status: "not_found" } });
    const other = await runPartnerTool(me, "delete_everything", "{}");
    expect(other.changed).toBe(false);
    expect(data["action_items"]?.[0]?.["status"]).toBe("due");
  });
});

describe("a project's deadline", () => {
  it("counts from the person's local day, including across daylight savings", () => {
    expect(
      projectDeadline(
        { created_at: "2026-12-21T04:00:00Z", duration_days: 30, is_indefinite: false },
        "America/Los_Angeles",
      ),
    ).toBe("2027-01-19");
    expect(
      projectDeadline(
        { created_at: "2027-03-14T07:30:00Z", duration_days: 1, is_indefinite: false },
        "America/Los_Angeles",
      ),
    ).toBe("2027-03-14");
  });
  it("is its start plus its planned days, or none when it runs indefinitely", () => {
    const created_at = "2026-12-20T10:00:00Z";
    expect(
      projectDeadline(
        { created_at, duration_days: 14, is_indefinite: false },
        "Africa/Johannesburg",
      ),
    ).toBe("2027-01-03");
    expect(
      projectDeadline(
        { created_at, duration_days: null, is_indefinite: true },
        "Africa/Johannesburg",
      ),
    ).toBeNull();
  });
});
