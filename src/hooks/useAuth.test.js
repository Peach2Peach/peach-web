import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let refreshBlockedUsers;
let auth;

const reply = (ok, body) => {
  globalThis.fetch = vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body }));
};

beforeAll(async () => {
  // useApi.js touches window at import time, so stub it before importing.
  vi.stubGlobal("window", globalThis);
  ({ refreshBlockedUsers } = await import("./useAuth.js"));
});

beforeEach(() => {
  vi.stubGlobal("sessionStorage", { setItem: vi.fn(), removeItem: vi.fn() });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  auth = { token: "t", baseUrl: "https://api.test/v1" };
  window.__PEACH_AUTH__ = auth;
});

describe("refreshBlockedUsers", () => {
  it("counts blockedUserIds from /v069/selfUser", async () => {
    reply(true, { user: { blockedUserIds: ["a", "b"] } });
    await refreshBlockedUsers();
    expect(fetch.mock.calls[0][0]).toBe("https://api.test/v069/selfUser");
    expect(auth.blockedUsers).toEqual({ count: 2 });
  });

  it("reports a real zero", async () => {
    reply(true, { user: { blockedUserIds: [] } });
    await refreshBlockedUsers();
    expect(auth.blockedUsers).toEqual({ count: 0 });
  });

  it("does not turn a failure into zero", async () => {
    reply(false, {});
    await refreshBlockedUsers();
    expect(auth.blockedUsers).toBeUndefined();
  });

  it("keeps the previous count on failure", async () => {
    auth.blockedUsers = { count: 3 };
    reply(false, {});
    await refreshBlockedUsers();
    expect(auth.blockedUsers).toEqual({ count: 3 });
  });

  it("does not re-persist the session after a logout mid-request", async () => {
    reply(true, { user: { blockedUserIds: ["a"] } });
    const pending = refreshBlockedUsers();
    window.__PEACH_AUTH__ = null;
    await pending;
    expect(sessionStorage.setItem).not.toHaveBeenCalled();
  });
});
