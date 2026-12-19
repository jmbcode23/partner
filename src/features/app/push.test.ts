import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ api: vi.fn(), unsubscribe: vi.fn(), subscription: vi.fn() }));
vi.mock("./api", () => ({ appApi: mocks.api }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {} } }));

import { isPushRegisteredHere, releasePushForThisBrowser, syncPushAccount } from "./push";

describe("browser push ownership", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.stubGlobal("Notification", { permission: "granted" });
    mocks.unsubscribe.mockResolvedValue(true);
    mocks.subscription.mockResolvedValue({ unsubscribe: mocks.unsubscribe });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        getRegistration: vi
          .fn()
          .mockResolvedValue({ pushManager: { getSubscription: mocks.subscription } }),
      },
    });
    mocks.api.mockRejectedValue(new Error("Offline"));
  });
  afterEach(() => vi.unstubAllGlobals());

  function register() {
    localStorage.setItem(
      "partner.push-token",
      JSON.stringify({ token: "token-a", userId: "account-a" }),
    );
  }

  it("does not tell another account that this browser's notifications are registered", () => {
    register();
    expect(isPushRegisteredHere("account-a")).toBe(true);
    expect(isPushRegisteredHere("account-b")).toBe(false);
  });

  it("unsubscribes locally before an offline sign-out release tries the server", async () => {
    register();
    await releasePushForThisBrowser();
    expect(mocks.unsubscribe).toHaveBeenCalledOnce();
    expect(mocks.unsubscribe.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.api.mock.invocationCallOrder[0]!,
    );
    expect(localStorage.getItem("partner.push-token")).toBeNull();
  });

  it("releases the previous subscription when a different account signs in", async () => {
    register();
    await syncPushAccount("account-b");
    expect(mocks.unsubscribe).toHaveBeenCalledOnce();
    expect(isPushRegisteredHere("account-b")).toBe(false);
  });

  it("releases the subscription when the session expires", async () => {
    register();
    await syncPushAccount(null);
    expect(mocks.unsubscribe).toHaveBeenCalledOnce();
    expect(localStorage.getItem("partner.push-token")).toBeNull();
  });

  it("releases legacy ownerless registrations even when already signed out", async () => {
    localStorage.setItem("partner.push-token", "legacy-token");
    await syncPushAccount(null);
    expect(mocks.unsubscribe).toHaveBeenCalledOnce();
    expect(localStorage.getItem("partner.push-token")).toBeNull();
  });

  it("keeps the registration for retry and rejects sign-out if local unsubscribe fails", async () => {
    register();
    mocks.unsubscribe.mockResolvedValue(false);
    await expect(releasePushForThisBrowser()).rejects.toThrow("Couldn't stop notifications");
    expect(localStorage.getItem("partner.push-token")).not.toBeNull();
    expect(mocks.api).not.toHaveBeenCalled();
  });
});
