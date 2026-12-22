import { createServer, type AddressInfo } from "net";
import { beforeAll, expect, it, vi } from "vitest";
import WebSocket from "ws";

const SECRET = "secret-session-id";

vi.mock("../lib/redis", () => ({
  getAnonymousSession: vi.fn(async (id: string) =>
    id === SECRET
      ? { sessionId: SECRET, playerId: "public-id", displayName: "Guest", createdAt: 1 }
      : null,
  ),
  disconnectRedis: vi.fn(),
}));
vi.mock("./tournament/tournament-manager", () => ({
  TournamentManager: class {
    static async cancelStale() {}
    removePlayerEverywhere() {}
  },
}));

let port: number;

beforeAll(async () => {
  port = await new Promise<number>((resolve) => {
    const probe = createServer().listen(0, () => {
      const { port: free } = probe.address() as AddressInfo;
      probe.close(() => resolve(free));
    });
  });
  vi.stubEnv("WS_PORT", String(port));
  vi.stubEnv("ALLOWED_ORIGINS", "http://localhost:3000");
  await import("./index");
});

function connect(cookie: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`, {
      headers: { cookie: `pong-anon-session=${cookie}`, origin: "http://localhost:3000" },
    });
    ws.on("error", reject);
    ws.on("message", (data) => {
      const text = data.toString();
      if (JSON.parse(text).type !== "system:connected") return;
      ws.close();
      resolve(text);
    });
  });
}

it("announces guests by their public id and never sends the session secret", async () => {
  const message = await connect(SECRET);
  expect(JSON.parse(message).payload.playerId).toBe("public-id");
  expect(message).not.toContain(SECRET);
});

it("does not accept a public player id as a session", async () => {
  const message = await connect("public-id");
  expect(JSON.parse(message).payload.playerId).not.toBe("public-id");
});
