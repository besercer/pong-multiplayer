import { describe, it, expect, beforeEach, vi } from "vitest";
import { AudioManager } from "./audio-manager";

// Mock window + localStorage
const storage = new Map<string, string>();
vi.stubGlobal("window", {});
vi.stubGlobal("localStorage", {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
});

// Minimal AudioContext mock
class MockGainNode {
  gain = { setValueAtTime: vi.fn() };
  connect = vi.fn();
}

class MockAudioContext {
  state = "running";
  currentTime = 0;
  sampleRate = 44100;
  destination = {};
  createGain() { return new MockGainNode(); }
  createOscillator() {
    return {
      type: "sine",
      frequency: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
  }
  close() { return Promise.resolve(); }
  resume() { return Promise.resolve(); }
}

vi.stubGlobal("AudioContext", MockAudioContext);

describe("AudioManager", () => {
  beforeEach(() => {
    storage.clear();
  });

  it("initializes with default volume and unmuted", () => {
    const mgr = new AudioManager();
    expect(mgr.volume).toBe(0.7);
    expect(mgr.musicVolume).toBe(0.4);
    expect(mgr.muted).toBe(false);
  });

  it("loads saved volume from localStorage", () => {
    storage.set("pong-audio-volume", "0.3");
    storage.set("pong-music-volume", "0.8");
    const mgr = new AudioManager();
    expect(mgr.volume).toBeCloseTo(0.3);
    expect(mgr.musicVolume).toBeCloseTo(0.8);
  });

  it("persists volume changes to localStorage", () => {
    const mgr = new AudioManager();
    mgr.volume = 0.5;
    expect(storage.get("pong-audio-volume")).toBe("0.5");
  });

  it("toggles mute state", () => {
    const mgr = new AudioManager();
    expect(mgr.muted).toBe(false);
    mgr.toggleMute();
    expect(mgr.muted).toBe(true);
    expect(storage.get("pong-audio-muted")).toBe("true");
    mgr.toggleMute();
    expect(mgr.muted).toBe(false);
  });

  it("clamps volume to 0-1 range", () => {
    const mgr = new AudioManager();
    mgr.volume = -0.5;
    expect(mgr.volume).toBe(0);
    mgr.volume = 1.5;
    expect(mgr.volume).toBe(1);
  });

  it("lazy-creates AudioContext on ensureContext", () => {
    const mgr = new AudioManager();
    expect(mgr.getContext()).toBeNull();
    mgr.ensureContext();
    expect(mgr.getContext()).not.toBeNull();
  });

  it("registers and plays sounds", () => {
    const mgr = new AudioManager();
    mgr.ensureContext();
    const mockFn = vi.fn();
    mgr.registerSound("paddleHit", mockFn);
    mgr.play("paddleHit");
    expect(mockFn).toHaveBeenCalledOnce();
  });

  it("does not play when muted", () => {
    const mgr = new AudioManager();
    mgr.ensureContext();
    const mockFn = vi.fn();
    mgr.registerSound("paddleHit", mockFn);
    mgr.muted = true;
    mgr.play("paddleHit");
    expect(mockFn).not.toHaveBeenCalled();
  });

  it("cleans up on dispose", () => {
    const mgr = new AudioManager();
    mgr.ensureContext();
    mgr.dispose();
    expect(mgr.getContext()).toBeNull();
  });
});
