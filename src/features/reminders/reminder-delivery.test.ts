import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  zone: vi.fn(),
  send: vi.fn(),
  eq: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: () => ({ select: () => ({ eq: mocks.eq }) }) },
}));
vi.mock("./reminder-runs.server", () => ({ getUserTimeZone: mocks.zone }));
vi.mock("./push.server", () => ({ sendPushToUser: mocks.send }));

import { deliverReminder } from "./reminder-delivery.server";

describe("reminder delivery", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T08:00:00Z"));
    vi.clearAllMocks();
    mocks.eq.mockReturnValue({ maybeSingle: mocks.read });
    mocks.read.mockResolvedValue({
      data: {
        id: "action-a",
        user_id: "account-a",
        title: "Private action",
        owner: "Jonathan",
        due_at: "2026-12-24T15:00:00Z",
        duration_days: 2,
        status: "due",
      },
      error: null,
    });
    mocks.zone.mockResolvedValue("America/New_York");
    mocks.send.mockResolvedValue({ devices: 1, sent: 1 });
  });
  afterEach(() => vi.useRealTimers());

  it("skips an old UTC run after the account registers its actual timezone", async () => {
    const result = await deliverReminder("action-a", Date.parse("2026-12-22T08:00:00Z"));
    expect(mocks.send).not.toHaveBeenCalled();
    expect(result).toEqual({
      outcome: "skipped",
      devices: 0,
      nextRemindAt: Date.parse("2026-12-22T13:00:00Z"),
    });
  });

  it("sends the local-morning run only to the action's owning account", async () => {
    const result = await deliverReminder("action-a", Date.parse("2026-12-22T13:00:00Z"));
    expect(mocks.send).toHaveBeenCalledExactlyOnceWith("account-a", {
      title: "Due in 2 days",
      body: "Private action · Jonathan",
      tag: "action-a",
    });
    expect(result.nextRemindAt).toBe(Date.parse("2026-12-23T13:00:00Z"));
  });

  it("does not send after the action is completed", async () => {
    mocks.read.mockResolvedValue({ data: { status: "done" }, error: null });
    expect((await deliverReminder("action-a", Date.parse("2026-12-22T13:00:00Z"))).outcome).toBe(
      "skipped",
    );
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
