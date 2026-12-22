import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => new Map<string, string>());

vi.mock("ioredis", () => ({
  default: class {
    on() {
      return this;
    }
    async set(key: string, value: string) {
      store.set(key, value);
    }
    async get(key: string) {
      return store.get(key) ?? null;
    }
  },
}));
vi.mock("@/lib/rate-limit", () => ({
  REGISTER_LIMIT: {},
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true, retryAfterMs: 0 }),
}));

import { logger } from "@/lib/logger";
import { GET, POST } from "./route";

const URL = "http://localhost/api/auth/anonymous";

describe("/api/auth/anonymous", () => {
  beforeEach(() => store.clear());

  it("never exposes the session secret in a response body", async () => {
    const created = await POST(new Request(URL, { method: "POST" }));
    const secret = created.headers.get("set-cookie")?.match(/pong-anon-session=([^;]+)/)?.[1];
    expect(secret).toBeTruthy();
    const createdBody = await created.text();
    expect(createdBody).not.toContain(secret);

    const checked = await GET(
      new Request(URL, { headers: { cookie: `pong-anon-session=${secret}` } }),
    );
    const checkedBody = await checked.text();
    expect(checkedBody).not.toContain(secret);
    expect(JSON.parse(checkedBody).data.playerId).toBe(JSON.parse(createdBody).data.playerId);
  });

  it("keeps the session secret out of the log when Redis fails", async () => {
    const error = Object.assign(new Error("READONLY"), {
      command: { name: "get", args: ["anon:session:top-secret"] },
    });
    vi.spyOn(store, "get").mockImplementationOnce(() => {
      throw error;
    });
    const log = vi.spyOn(logger, "error").mockImplementation(() => undefined);

    const res = await GET(
      new Request(URL, { headers: { cookie: "pong-anon-session=top-secret" } }),
    );

    expect(res.status).toBe(500);
    const [fields] = log.mock.calls[0] as unknown as [{ err: unknown }];
    expect(fields.err).toBe("READONLY");
    log.mockRestore();
  });

  it("does not accept a public playerId as a session cookie", async () => {
    const created = await POST(new Request(URL, { method: "POST" }));
    const { playerId } = (await created.json()).data;

    const res = await GET(
      new Request(URL, { headers: { cookie: `pong-anon-session=${playerId}` } }),
    );
    expect((await res.json()).data).toBeNull();
  });
});
