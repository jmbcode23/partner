import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ eq: vi.fn(), limit: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: () => ({ select: () => ({ eq: mocks.eq }) }) },
}));
import { sendPushToUser } from "./push.server";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("filters devices by account and keeps successful sends when another device has a network failure", async () => {
  vi.stubEnv("LOVABLE_API_KEY", "test-key");
  vi.stubEnv("FIREBASE_MESSAGING_API_KEY", "test-connection");
  mocks.eq.mockReturnValue({ order: () => ({ limit: mocks.limit }) });
  mocks.limit.mockResolvedValue({
    data: [
      { id: "one", token: "device-one" },
      { id: "two", token: "device-two" },
    ],
    error: null,
  });
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response("{}", { status: 200 }))
    .mockRejectedValueOnce(new Error("Device network failure"));
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  await expect(
    sendPushToUser("account-a", { title: "Due today", body: "Private action" }),
  ).resolves.toEqual({ devices: 2, sent: 1 });
  expect(mocks.eq).toHaveBeenCalledWith("user_id", "account-a");
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
