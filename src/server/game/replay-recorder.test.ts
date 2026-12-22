import { describe, it, expect, vi, beforeEach } from "vitest";
import { gunzipSync } from "node:zlib";
import {
  ReplayRecorder,
  saveReplay,
  SNAPSHOT_EVERY_NTH_TICK,
  MAX_SNAPSHOTS,
  REPLAY_VERSION,
  type ReplayPayload,
} from "./replay-recorder";
import type { GameState } from "../../types/game";
import { PADDLE_HEIGHT } from "./constants";

vi.mock("../../lib/db", () => ({
  prisma: {
    replay: {
      create: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  },
}));

vi.mock("../../lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { prisma } from "../../lib/db";

function state(tick: number): GameState {
  return {
    phase: "playing",
    tick,
    ball: { x: 0.5, y: 0.5, vx: 0.4, vy: 0.2, speed: 0.45 },
    paddles: {
      left: { y: 0.5, height: PADDLE_HEIGHT },
      right: { y: 0.5, height: PADDLE_HEIGHT },
    },
    score: { left: 0, right: 0, limit: 5 },
    countdown: 0,
    rallies: 0,
  };
}

const META = {
  mapTheme: "space",
  gameMode: "1v1",
  scoreLimit: 5,
  players: [
    { side: "left", displayName: "Alice" },
    { side: "right", displayName: "Bob" },
  ],
};

describe("ReplayRecorder (#271)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("records every Nth tick", () => {
    const recorder = new ReplayRecorder();
    for (let i = 0; i < 60; i++) recorder.record(state(i));
    expect(recorder.length).toBe(60 / SNAPSHOT_EVERY_NTH_TICK);
  });

  it("deep-copies snapshots so later mutations don't leak in", () => {
    const recorder = new ReplayRecorder();
    const current = state(0);
    for (let i = 0; i < SNAPSHOT_EVERY_NTH_TICK; i++) recorder.record(current);
    current.ball.x = 0.99;
    const detached = recorder.detach();
    expect(detached[0].ball.x).toBe(0.5);
  });

  it("stops recording at the snapshot cap", () => {
    const recorder = new ReplayRecorder();
    for (let i = 0; i < (MAX_SNAPSHOTS + 10) * SNAPSHOT_EVERY_NTH_TICK; i++) {
      recorder.record(state(i));
    }
    expect(recorder.length).toBe(MAX_SNAPSHOTS);
  });

  it("detach hands over the buffer and resets", () => {
    const recorder = new ReplayRecorder();
    for (let i = 0; i < 12; i++) recorder.record(state(i));
    const detached = recorder.detach();
    expect(detached.length).toBeGreaterThan(0);
    expect(recorder.length).toBe(0);
  });
});

describe("saveReplay (#271)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("persists a gzip payload that round-trips", async () => {
    const snapshots = [state(6), state(12)];
    await saveReplay(snapshots, "match-1", META);

    expect(prisma.replay.deleteMany).toHaveBeenCalledOnce(); // retention
    expect(prisma.replay.create).toHaveBeenCalledOnce();

    const args = vi.mocked(prisma.replay.create).mock.calls[0][0];
    expect(args.data.matchId).toBe("match-1");
    expect(args.data.version).toBe(REPLAY_VERSION);

    const decoded = JSON.parse(
      gunzipSync(args.data.data as Buffer).toString(),
    ) as ReplayPayload;
    expect(decoded.snapshots).toHaveLength(2);
    expect(decoded.meta.mapTheme).toBe("space");
  });

  it("skips persistence for empty recordings", async () => {
    await saveReplay([], "match-2", META);
    expect(prisma.replay.create).not.toHaveBeenCalled();
  });

  it("swallows persistence errors (match save must not fail)", async () => {
    vi.mocked(prisma.replay.create).mockRejectedValueOnce(new Error("db down"));
    await expect(saveReplay([state(6)], "match-3", META)).resolves.toBeUndefined();
  });
});
