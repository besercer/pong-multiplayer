import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("ensureAnonymousSession", () => {
  let session: { playerId: string } | null;
  let posts: number;
  let checkStatus: number;

  beforeEach(() => {
    vi.resetModules();
    session = null;
    posts = 0;
    checkStatus = 200;
    vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (init?.method === "POST") {
        posts++;
        session = { playerId: `p${posts}` };
        return Response.json({ data: session }, { status: 201 });
      }
      return Response.json({ data: session }, { status: checkStatus });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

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
    const { ensureAnonymousSession } = await import("./use-websocket");
    await ensureAnonymousSession();
    session = null;
    await ensureAnonymousSession();
    expect(posts).toBe(2);
  });

  it("keeps the current session when the check fails on the server", async () => {
    checkStatus = 500;
    const { ensureAnonymousSession } = await import("./use-websocket");
    await ensureAnonymousSession();
    expect(posts).toBe(0);
  });
});
