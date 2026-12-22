import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("ensureAnonymousSession", () => {
  let session: { playerId: string; createdAt: number } | null;
  let requests: number;
  let posts: number;
  let checkStatus: number;

  beforeEach(() => {
    vi.resetModules();
    session = null;
    requests = 0;
    posts = 0;
    checkStatus = 200;
    vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
      requests++;
      await Promise.resolve();
      if (init?.method === "POST") {
        posts++;
        session = { playerId: `p${posts}`, createdAt: Date.now() };
        return Response.json({ data: session }, { status: 201 });
      }
      return Response.json({ data: session }, { status: checkStatus });
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("creates only one session for parallel callers", async () => {
    const { ensureAnonymousSession } = await import("./use-websocket");
    await Promise.all([ensureAnonymousSession(), ensureAnonymousSession()]);
    expect(posts).toBe(1);
  });

  it("creates only one session for two tabs opened at once", async () => {
    let queue: Promise<unknown> = Promise.resolve();
    vi.stubGlobal("navigator", {
      locks: {
        request: (_name: string, task: () => Promise<void>) => (queue = queue.then(task)),
      },
    });
    const tabA = await import("./use-websocket");
    vi.resetModules();
    const tabB = await import("./use-websocket");
    await Promise.all([tabA.ensureAnonymousSession(), tabB.ensureAnonymousSession()]);
    expect(posts).toBe(1);
  });

  it("renews a session that expired while the tab stayed open", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { ensureAnonymousSession } = await import("./use-websocket");
    await ensureAnonymousSession();
    session = null;
    vi.setSystemTime(Date.now() + 25 * 60 * 60 * 1000);
    await ensureAnonymousSession();
    expect(posts).toBe(2);
  });

  it("reconnects without asking the server about a known session", async () => {
    session = { playerId: "known", createdAt: Date.now() };
    const { ensureAnonymousSession } = await import("./use-websocket");
    await ensureAnonymousSession();
    await ensureAnonymousSession();
    expect(requests).toBe(1);
  });

  it("gives up on a hanging check instead of blocking the connection", async () => {
    vi.stubGlobal(
      "fetch",
      (_url: string, init?: RequestInit) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("timeout")));
        }),
    );
    const { ensureAnonymousSession } = await import("./use-websocket");
    await expect(ensureAnonymousSession()).resolves.toBeUndefined();
  });

  it("still creates a session when the browser refuses the tab lock", async () => {
    vi.stubGlobal("navigator", {
      locks: { request: () => Promise.reject(new Error("SecurityError")) },
    });
    const { ensureAnonymousSession } = await import("./use-websocket");
    await ensureAnonymousSession();
    expect(posts).toBe(1);
  });

  it("keeps the current session when the check fails on the server", async () => {
    checkStatus = 500;
    const { ensureAnonymousSession } = await import("./use-websocket");
    await ensureAnonymousSession();
    expect(posts).toBe(0);
  });
});
