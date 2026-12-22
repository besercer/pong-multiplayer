import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("ensureAnonymousSession", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  function stubFetch(postOk: boolean) {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === "POST"
        ? new Response("{}", { status: postOk ? 201 : 500 })
        : Response.json({ data: null }),
    );
    vi.stubGlobal("fetch", fetchMock);
    return () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").length;
  }

  it("creates only one session for parallel callers", async () => {
    const posts = stubFetch(true);
    const { ensureAnonymousSession } = await import("./use-websocket");
    await Promise.all([ensureAnonymousSession(), ensureAnonymousSession()]);
    await ensureAnonymousSession();
    expect(posts()).toBe(1);
  });

  it("tries again after a failed creation", async () => {
    const posts = stubFetch(false);
    const { ensureAnonymousSession } = await import("./use-websocket");
    await ensureAnonymousSession();
    await ensureAnonymousSession();
    expect(posts()).toBe(2);
  });
});
