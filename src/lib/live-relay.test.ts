import { beforeEach, describe, expect, it, vi } from "vitest";

const connectLive = vi.fn();
const authenticate = vi.fn();
vi.mock("@lovable.dev/ai-gateway", () => ({ connectLive, streamResponse: vi.fn() }));
vi.mock("@/lib/supabase-auth-api.server", () => ({ authenticateApiRequest: authenticate }));

const { bindLiveConnection } = await import("./live-relay.server");

function call() {
  const sent: { type: string; error?: { message: string } }[] = [];
  let receive: (data: unknown) => void = () => {};
  bindLiveConnection(
    {
      readyState: 1,
      send: (data) => sent.push(JSON.parse(data)),
      close: () => {},
      onMessage: (handler) => {
        receive = handler;
      },
      onClose: () => {},
      onError: () => {},
    },
    { key: "test", liveModel: "openai/gpt-live-1.1", backendModel: "openai/gpt-6.1-sol" },
    { waitUntil: () => {} },
  );
  return { sent, say: (message: object) => receive(JSON.stringify(message)) };
}
const start = {
  type: "app.start",
  sdp: "v=0\r\n",
  accessToken: "a.b.c",
  conversationId: null,
  localToday: "2026-12-20",
  timeZone: "Africa/Johannesburg",
};

describe("who may talk with Partner", () => {
  beforeEach(() => {
    connectLive.mockReset();
    authenticate.mockReset();
  });

  it("opens no voice session for a caller who sends no sign-in", () => {
    const { sent, say } = call();
    say({ type: "app.start", sdp: "v=0\r\n" });
    expect(connectLive).not.toHaveBeenCalled();
    expect(sent.map((event) => event.type)).toEqual(["app.error"]);
  });

  it("opens no voice session when the sign-in is not valid", async () => {
    authenticate.mockResolvedValue(null);
    const { sent, say } = call();
    say(start);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(connectLive).not.toHaveBeenCalled();
    expect(sent[0]?.error?.message).toBe("Sign in to talk with Partner.");
  });
});
