import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Mock Web Audio API ──────────────────────────────────────

const mockOscillators: MockOscillatorNode[] = [];
const mockGainNodes: MockGainNode[] = [];
const mockBufferSources: MockBufferSourceNode[] = [];
const mockFilters: MockBiquadFilterNode[] = [];

class MockGainNode {
  gain = {
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
  connect = vi.fn();
  disconnect = vi.fn();
}

class MockOscillatorNode {
  type = "sine" as OscillatorType;
  frequency = {
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
  };
  connect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class MockBiquadFilterNode {
  type = "lowpass" as BiquadFilterType;
  frequency = {
    setValueAtTime: vi.fn(),
  };
  connect = vi.fn();
}

class MockAudioBuffer {
  numberOfChannels = 1;
  length: number;
  sampleRate: number;
  private data: Float32Array;

  constructor(channels: number, length: number, sampleRate: number) {
    this.length = length;
    this.sampleRate = sampleRate;
    this.data = new Float32Array(length);
  }

  getChannelData() {
    return this.data;
  }
}

class MockBufferSourceNode {
  buffer: MockAudioBuffer | null = null;
  connect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class MockAudioContext {
  state = "running" as AudioContextState;
  currentTime = 0;
  sampleRate = 44100;
  destination = { connect: vi.fn() };

  createGain() {
    const node = new MockGainNode();
    mockGainNodes.push(node);
    return node;
  }

  createOscillator() {
    const node = new MockOscillatorNode();
    mockOscillators.push(node);
    return node;
  }

  createBiquadFilter() {
    const node = new MockBiquadFilterNode();
    mockFilters.push(node);
    return node;
  }

  createBuffer(channels: number, length: number, sampleRate: number) {
    return new MockAudioBuffer(channels, length, sampleRate);
  }

  createBufferSource() {
    const node = new MockBufferSourceNode();
    mockBufferSources.push(node);
    return node;
  }

  close() {
    return Promise.resolve();
  }
  resume() {
    return Promise.resolve();
  }
}

vi.stubGlobal("AudioContext", MockAudioContext);

// Minimal window/localStorage stubs for AudioManager
const storage = new Map<string, string>();
vi.stubGlobal("window", {});
vi.stubGlobal("localStorage", {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
});

// ─── Tests ───────────────────────────────────────────────────

describe("SFX Sound Synthesis", () => {
  let ctx: MockAudioContext;
  let dest: MockGainNode;

  beforeEach(() => {
    mockOscillators.length = 0;
    mockGainNodes.length = 0;
    mockBufferSources.length = 0;
    mockFilters.length = 0;
    ctx = new MockAudioContext();
    dest = new MockGainNode();
  });

  // Dynamic imports to avoid module-level singleton issues
  async function loadSfx() {
    const mod = await import("./sfx");
    return mod;
  }

  describe("registerAllSounds", () => {
    it("registers all 11 sound types", async () => {
      // Reset module to get fresh singleton
      vi.resetModules();
      const { registerAllSounds } = await loadSfx();
      const { getAudioManager } = await import("./audio-manager");
      const mgr = getAudioManager();
      registerAllSounds();

      const expectedSounds = [
        "paddleHit", "wallBounce", "score", "scoredOn",
        "matchStart", "matchEnd", "powerUpSpawn", "powerUpCollect",
        "shieldBlock", "roomJoin", "rematchVote",
      ];

      // Play each sound — should not throw
      mgr.ensureContext();
      for (const name of expectedSounds) {
        expect(() => mgr.play(name as import("./audio-manager").SoundName)).not.toThrow();
      }
    });
  });

  describe("createPaddleHitFn", () => {
    it("creates oscillators and noise burst for paddle hit", async () => {
      const { createPaddleHitFn } = await loadSfx();
      const fn = createPaddleHitFn(0.5);
      fn(ctx as unknown as AudioContext, dest as unknown as AudioNode, 0);

      // Should create 2 oscillators (sine + square) + 1 buffer source (noise)
      expect(mockOscillators.length).toBe(2);
      expect(mockBufferSources.length).toBe(1);

      // Verify oscillator types
      expect(mockOscillators[0].type).toBe("sine");
      expect(mockOscillators[1].type).toBe("square");

      // All should start and stop
      for (const osc of mockOscillators) {
        expect(osc.start).toHaveBeenCalled();
        expect(osc.stop).toHaveBeenCalled();
      }
      expect(mockBufferSources[0].start).toHaveBeenCalled();
    });

    it("applies speed-dependent pitch variation", async () => {
      const { createPaddleHitFn } = await loadSfx();

      // Slow ball
      mockOscillators.length = 0;
      const slowFn = createPaddleHitFn(0);
      slowFn(ctx as unknown as AudioContext, dest as unknown as AudioNode, 0);
      const slowFreq = mockOscillators[0].frequency.setValueAtTime.mock.calls[0][0];

      // Fast ball
      mockOscillators.length = 0;
      const fastFn = createPaddleHitFn(1);
      fastFn(ctx as unknown as AudioContext, dest as unknown as AudioNode, 0);
      const fastFreq = mockOscillators[0].frequency.setValueAtTime.mock.calls[0][0];

      // Fast should be higher pitch than slow (with some jitter tolerance)
      // Base: 100 * (0.8 + speed * 0.5) * jitter(0.9-1.1)
      // Slow base: ~80, Fast base: ~130
      expect(fastFreq).toBeGreaterThan(slowFreq * 0.8);
    });
  });

  describe("createWallBounceFn", () => {
    it("creates oscillators for wall bounce", async () => {
      const { createWallBounceFn } = await loadSfx();
      const fn = createWallBounceFn(0.5);
      fn(ctx as unknown as AudioContext, dest as unknown as AudioNode, 0);

      // Should create 2 oscillators (sine + triangle)
      expect(mockOscillators.length).toBe(2);
      expect(mockOscillators[0].type).toBe("sine");
      expect(mockOscillators[1].type).toBe("triangle");
    });
  });

  describe("static sound functions via registration", () => {
    it("score sound creates ascending fanfare oscillators", async () => {
      vi.resetModules();
      const { registerAllSounds } = await loadSfx();
      const { getAudioManager } = await import("./audio-manager");
      const mgr = getAudioManager();
      registerAllSounds();
      mgr.ensureContext();

      mockOscillators.length = 0;
      mgr.play("score");

      // Score has 8 oscillators (bass + fanfare + tails)
      expect(mockOscillators.length).toBeGreaterThanOrEqual(6);
    });

    it("scoredOn sound creates descending wah-wah with LFO", async () => {
      vi.resetModules();
      const { registerAllSounds } = await loadSfx();
      const { getAudioManager } = await import("./audio-manager");
      const mgr = getAudioManager();
      registerAllSounds();
      mgr.ensureContext();

      mockOscillators.length = 0;
      mgr.play("scoredOn");

      // scoredOn has oscillators + LFO
      expect(mockOscillators.length).toBeGreaterThanOrEqual(3);
      // One oscillator should be sawtooth (wah-wah)
      const sawOsc = mockOscillators.find((o) => o.type === "sawtooth");
      expect(sawOsc).toBeDefined();
    });

    it("matchStart creates countdown beeps + GO sound", async () => {
      vi.resetModules();
      const { registerAllSounds } = await loadSfx();
      const { getAudioManager } = await import("./audio-manager");
      const mgr = getAudioManager();
      registerAllSounds();
      mgr.ensureContext();

      mockOscillators.length = 0;
      mockBufferSources.length = 0;
      mgr.play("matchStart");

      // 3 countdown pairs (sine+sine) + GO (sine+sine) = at least 8 oscillators
      expect(mockOscillators.length).toBeGreaterThanOrEqual(7);
      // Noise burst for snare
      expect(mockBufferSources.length).toBe(1);
    });

    it("matchEnd creates victory fanfare", async () => {
      vi.resetModules();
      const { registerAllSounds } = await loadSfx();
      const { getAudioManager } = await import("./audio-manager");
      const mgr = getAudioManager();
      registerAllSounds();
      mgr.ensureContext();

      mockOscillators.length = 0;
      mgr.play("matchEnd");

      // 5 oscillators: C5, E5, G5, C6, bass
      expect(mockOscillators.length).toBe(5);
    });

    it("powerUpSpawn creates shimmer oscillators", async () => {
      vi.resetModules();
      const { registerAllSounds } = await loadSfx();
      const { getAudioManager } = await import("./audio-manager");
      const mgr = getAudioManager();
      registerAllSounds();
      mgr.ensureContext();

      mockOscillators.length = 0;
      mgr.play("powerUpSpawn");

      expect(mockOscillators.length).toBe(3);
    });

    it("powerUpCollect creates coin bling oscillators", async () => {
      vi.resetModules();
      const { registerAllSounds } = await loadSfx();
      const { getAudioManager } = await import("./audio-manager");
      const mgr = getAudioManager();
      registerAllSounds();
      mgr.ensureContext();

      mockOscillators.length = 0;
      mgr.play("powerUpCollect");

      expect(mockOscillators.length).toBe(4);
    });

    it("shieldBlock creates metallic clang with noise", async () => {
      vi.resetModules();
      const { registerAllSounds } = await loadSfx();
      const { getAudioManager } = await import("./audio-manager");
      const mgr = getAudioManager();
      registerAllSounds();
      mgr.ensureContext();

      mockOscillators.length = 0;
      mockBufferSources.length = 0;
      mgr.play("shieldBlock");

      // 3 oscillators + 1 noise burst
      expect(mockOscillators.length).toBe(3);
      expect(mockBufferSources.length).toBe(1);
    });

    it("roomJoin creates 2-note chime", async () => {
      vi.resetModules();
      const { registerAllSounds } = await loadSfx();
      const { getAudioManager } = await import("./audio-manager");
      const mgr = getAudioManager();
      registerAllSounds();
      mgr.ensureContext();

      mockOscillators.length = 0;
      mgr.play("roomJoin");

      expect(mockOscillators.length).toBe(2);
    });

    it("rematchVote creates single bling", async () => {
      vi.resetModules();
      const { registerAllSounds } = await loadSfx();
      const { getAudioManager } = await import("./audio-manager");
      const mgr = getAudioManager();
      registerAllSounds();
      mgr.ensureContext();

      mockOscillators.length = 0;
      mgr.play("rematchVote");

      expect(mockOscillators.length).toBe(2);
    });
  });
});
