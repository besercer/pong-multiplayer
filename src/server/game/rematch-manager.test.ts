import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { RematchManager, type RematchHooks } from "./rematch-manager";

vi.mock("../../lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

const TIMEOUT_MS = 15_000;

let voterIds: string[];
let statusCalls: Array<{ accepted: number; total: number; countdown: number; declined: boolean }>;
let allAccepted: ReturnType<typeof vi.fn<() => void>>;
let manager: RematchManager;

function createManager(): RematchManager {
  const hooks: RematchHooks = {
    roomId: "room-1",
    label: "Rematch",
    getVoterIds: () => voterIds,
    onStatus: (status) => statusCalls.push(status),
    onAllAccepted: allAccepted,
  };
  return new RematchManager(TIMEOUT_MS, hooks);
}

beforeEach(() => {
  vi.useFakeTimers();
  voterIds = ["p1", "p2"];
  statusCalls = [];
  allAccepted = vi.fn();
  manager = createManager();
});

afterEach(() => {
  manager.destroy();
  vi.useRealTimers();
});

describe("RematchManager (#260)", () => {
  it("init broadcasts 0 accepted with full countdown", () => {
    manager.init();
    expect(statusCalls).toEqual([{ accepted: 0, total: 2, countdown: 15, declined: false }]);
  });

  it("accept votes broadcast progress without triggering restart", () => {
    manager.init();
    manager.vote("p1", true);
    expect(statusCalls.at(-1)).toEqual({ accepted: 1, total: 2, countdown: 15, declined: false });
    expect(allAccepted).not.toHaveBeenCalled();
  });

  it("fires onAllAccepted when every voter accepts", () => {
    manager.init();
    manager.vote("p1", true);
    manager.vote("p2", true);
    expect(allAccepted).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a decline cancels the window with declined status", () => {
    manager.init();
    manager.vote("p1", true);
    manager.vote("p2", false);
    expect(allAccepted).not.toHaveBeenCalled();
    expect(statusCalls.at(-1)).toEqual({ accepted: 1, total: 2, countdown: 0, declined: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("times out after the window and broadcasts declined", () => {
    manager.init();
    manager.vote("p1", true);
    vi.advanceTimersByTime(TIMEOUT_MS + 1);
    expect(allAccepted).not.toHaveBeenCalled();
    expect(statusCalls.at(-1)).toEqual({ accepted: 1, total: 2, countdown: 0, declined: true });
  });

  it("destroy clears the pending timeout", () => {
    manager.init();
    manager.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("solo voter restarts immediately", () => {
    voterIds = ["solo"];
    manager.init();
    manager.vote("solo", true);
    expect(allAccepted).toHaveBeenCalledOnce();
  });
});
