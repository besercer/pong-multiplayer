// ─── Procedural Background Music per Theme ──────────────────
// Each theme has a unique ambient loop generated via Web Audio API.
// Overhauled in Sprint 11d: 4-8 second loops, multi-layer (bass + lead/arp).

import type { MapTheme } from "@/types/game";
import { getAudioManager } from "./audio-manager";

type MusicGenerator = (ctx: AudioContext, dest: AudioNode) => { stop: () => void };

// ─── Helper: schedule repeating notes ──────────────────────

function scheduleLoop(
  ctx: AudioContext,
  dest: AudioNode,
  bpm: number,
  pattern: Array<{ beat: number; freq: number; type: OscillatorType; dur: number; vol?: number }>,
  bars: number,
): { stop: () => void } {
  const beatDur = 60 / bpm;
  const loopDur = bars * 4 * beatDur; // 4 beats per bar
  let running = true;
  let nextStart = ctx.currentTime + 0.1;
  const nodes: Array<OscillatorNode | AudioBufferSourceNode> = [];

  function scheduleBar(startTime: number): void {
    for (const note of pattern) {
      const t = startTime + note.beat * beatDur;
      if (t < ctx.currentTime - 0.1) continue;

      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = note.type;
      o.frequency.setValueAtTime(note.freq, t);
      g.gain.setValueAtTime(note.vol ?? 0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + note.dur * beatDur);
      o.connect(g);
      g.connect(dest);
      o.start(t);
      o.stop(t + note.dur * beatDur + 0.01);
      nodes.push(o);

      o.onended = () => {
        const idx = nodes.indexOf(o);
        if (idx >= 0) nodes.splice(idx, 1);
      };
    }
  }

  function tick(): void {
    if (!running) return;
    while (nextStart < ctx.currentTime + loopDur * 2) {
      scheduleBar(nextStart);
      nextStart += loopDur;
    }
    setTimeout(tick, loopDur * 500);
  }

  tick();

  return {
    stop() {
      running = false;
      for (const n of nodes) {
        try { n.stop(); } catch { /* already stopped */ }
      }
      nodes.length = 0;
    },
  };
}

// ─── Theme Music Generators ─────────────────────────────────

const classicMusic: MusicGenerator = (ctx, dest) => {
  // Retro-synthwave: sawtooth bass (110 BPM) + square arpeggio
  return scheduleLoop(ctx, dest, 110, [
    // Bass line (sawtooth, A minor progression)
    { beat: 0, freq: 110, type: "sawtooth", dur: 1.8, vol: 0.06 },   // A2
    { beat: 2, freq: 110, type: "sawtooth", dur: 0.8, vol: 0.05 },
    { beat: 3, freq: 131, type: "sawtooth", dur: 0.8, vol: 0.05 },   // C3
    { beat: 4, freq: 147, type: "sawtooth", dur: 1.8, vol: 0.06 },   // D3
    { beat: 6, freq: 131, type: "sawtooth", dur: 0.8, vol: 0.05 },   // C3
    { beat: 7, freq: 110, type: "sawtooth", dur: 0.8, vol: 0.05 },   // A2
    { beat: 8, freq: 98, type: "sawtooth", dur: 1.8, vol: 0.06 },    // G2
    { beat: 10, freq: 110, type: "sawtooth", dur: 0.8, vol: 0.05 },  // A2
    { beat: 11, freq: 131, type: "sawtooth", dur: 0.8, vol: 0.05 },  // C3
    { beat: 12, freq: 110, type: "sawtooth", dur: 1.8, vol: 0.06 },  // A2
    { beat: 14, freq: 98, type: "sawtooth", dur: 1.5, vol: 0.05 },   // G2
    // Square arpeggio (high, quiet)
    { beat: 0, freq: 440, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 1, freq: 523, type: "square", dur: 0.3, vol: 0.02 },
    { beat: 2, freq: 659, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 3, freq: 523, type: "square", dur: 0.3, vol: 0.02 },
    { beat: 4, freq: 587, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 5, freq: 440, type: "square", dur: 0.3, vol: 0.02 },
    { beat: 6, freq: 523, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 7, freq: 659, type: "square", dur: 0.3, vol: 0.02 },
    { beat: 8, freq: 392, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 9, freq: 523, type: "square", dur: 0.3, vol: 0.02 },
    { beat: 10, freq: 440, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 11, freq: 523, type: "square", dur: 0.3, vol: 0.02 },
    { beat: 12, freq: 440, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 13, freq: 523, type: "square", dur: 0.3, vol: 0.02 },
    { beat: 14, freq: 659, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 15, freq: 523, type: "square", dur: 0.3, vol: 0.02 },
  ], 4);
};

const tennisMusic: MusicGenerator = (ctx, dest) => {
  // Ambient pads (richer) + subtle delayed arpeggio
  return scheduleLoop(ctx, dest, 80, [
    // Pad chords (sine, longer sustain)
    { beat: 0, freq: 220, type: "sine", dur: 6, vol: 0.05 },
    { beat: 0, freq: 277, type: "sine", dur: 6, vol: 0.03 },
    { beat: 0, freq: 330, type: "sine", dur: 6, vol: 0.04 },
    { beat: 8, freq: 196, type: "sine", dur: 6, vol: 0.05 },
    { beat: 8, freq: 247, type: "sine", dur: 6, vol: 0.03 },
    { beat: 8, freq: 294, type: "sine", dur: 6, vol: 0.04 },
    // Subtle arp (triangle, delayed feel)
    { beat: 2, freq: 660, type: "triangle", dur: 0.5, vol: 0.015 },
    { beat: 4, freq: 880, type: "triangle", dur: 0.5, vol: 0.012 },
    { beat: 6, freq: 660, type: "triangle", dur: 0.5, vol: 0.015 },
    { beat: 10, freq: 588, type: "triangle", dur: 0.5, vol: 0.015 },
    { beat: 12, freq: 784, type: "triangle", dur: 0.5, vol: 0.012 },
    { beat: 14, freq: 588, type: "triangle", dur: 0.5, vol: 0.015 },
  ], 4);
};

const hockeyMusic: MusicGenerator = (ctx, dest) => {
  // Energetic (140 BPM) + bass layer
  return scheduleLoop(ctx, dest, 140, [
    // Bass (sawtooth, energetic root movement)
    { beat: 0, freq: 110, type: "sawtooth", dur: 0.8, vol: 0.05 },
    { beat: 2, freq: 131, type: "sawtooth", dur: 0.8, vol: 0.05 },
    { beat: 4, freq: 147, type: "sawtooth", dur: 0.8, vol: 0.05 },
    { beat: 6, freq: 131, type: "sawtooth", dur: 0.8, vol: 0.05 },
    { beat: 8, freq: 165, type: "sawtooth", dur: 0.8, vol: 0.05 },
    { beat: 10, freq: 147, type: "sawtooth", dur: 0.8, vol: 0.05 },
    { beat: 12, freq: 131, type: "sawtooth", dur: 0.8, vol: 0.05 },
    { beat: 14, freq: 110, type: "sawtooth", dur: 0.8, vol: 0.05 },
    // Lead (triangle, fast)
    { beat: 0, freq: 330, type: "triangle", dur: 0.25, vol: 0.04 },
    { beat: 0.5, freq: 330, type: "triangle", dur: 0.15, vol: 0.025 },
    { beat: 1, freq: 392, type: "triangle", dur: 0.25, vol: 0.04 },
    { beat: 2, freq: 330, type: "triangle", dur: 0.25, vol: 0.04 },
    { beat: 2.5, freq: 440, type: "triangle", dur: 0.15, vol: 0.025 },
    { beat: 3, freq: 494, type: "triangle", dur: 0.4, vol: 0.04 },
    { beat: 4, freq: 262, type: "triangle", dur: 0.25, vol: 0.04 },
    { beat: 5, freq: 330, type: "triangle", dur: 0.25, vol: 0.035 },
    { beat: 6, freq: 392, type: "triangle", dur: 0.25, vol: 0.04 },
    { beat: 7, freq: 440, type: "triangle", dur: 0.5, vol: 0.04 },
    { beat: 8, freq: 330, type: "triangle", dur: 0.25, vol: 0.04 },
    { beat: 9, freq: 392, type: "triangle", dur: 0.25, vol: 0.035 },
    { beat: 10, freq: 494, type: "triangle", dur: 0.4, vol: 0.04 },
    { beat: 11, freq: 440, type: "triangle", dur: 0.25, vol: 0.035 },
    { beat: 12, freq: 392, type: "triangle", dur: 0.25, vol: 0.04 },
    { beat: 13, freq: 330, type: "triangle", dur: 0.25, vol: 0.035 },
    { beat: 14, freq: 262, type: "triangle", dur: 0.5, vol: 0.04 },
    { beat: 15, freq: 330, type: "triangle", dur: 0.3, vol: 0.035 },
  ], 4);
};

const tableTennisMusic: MusicGenerator = (ctx, dest) => {
  // Clean rhythmic ping-pong + alternating bass note
  return scheduleLoop(ctx, dest, 110, [
    // Bass (alternating root)
    { beat: 0, freq: 131, type: "sine", dur: 1.5, vol: 0.045 },   // C3
    { beat: 4, freq: 110, type: "sine", dur: 1.5, vol: 0.045 },   // A2
    { beat: 8, freq: 147, type: "sine", dur: 1.5, vol: 0.045 },   // D3
    { beat: 12, freq: 110, type: "sine", dur: 1.5, vol: 0.045 },  // A2
    // Ping-pong lead (sine, clean)
    { beat: 0, freq: 523, type: "sine", dur: 0.15, vol: 0.035 },
    { beat: 1, freq: 330, type: "sine", dur: 0.15, vol: 0.025 },
    { beat: 2, freq: 523, type: "sine", dur: 0.15, vol: 0.035 },
    { beat: 3, freq: 392, type: "sine", dur: 0.15, vol: 0.025 },
    { beat: 4, freq: 587, type: "sine", dur: 0.15, vol: 0.035 },
    { beat: 5, freq: 330, type: "sine", dur: 0.15, vol: 0.025 },
    { beat: 6, freq: 523, type: "sine", dur: 0.2, vol: 0.035 },
    { beat: 7, freq: 440, type: "sine", dur: 0.2, vol: 0.025 },
    { beat: 8, freq: 587, type: "sine", dur: 0.15, vol: 0.035 },
    { beat: 9, freq: 440, type: "sine", dur: 0.15, vol: 0.025 },
    { beat: 10, freq: 523, type: "sine", dur: 0.15, vol: 0.035 },
    { beat: 11, freq: 392, type: "sine", dur: 0.15, vol: 0.025 },
    { beat: 12, freq: 440, type: "sine", dur: 0.15, vol: 0.035 },
    { beat: 13, freq: 330, type: "sine", dur: 0.15, vol: 0.025 },
    { beat: 14, freq: 523, type: "sine", dur: 0.2, vol: 0.035 },
    { beat: 15, freq: 440, type: "sine", dur: 0.2, vol: 0.025 },
  ], 4);
};

const playgroundMusic: MusicGenerator = (ctx, dest) => {
  // Playful chiptune + bass backing
  return scheduleLoop(ctx, dest, 130, [
    // Bass (square, bouncy)
    { beat: 0, freq: 131, type: "square", dur: 0.5, vol: 0.035 },
    { beat: 2, freq: 165, type: "square", dur: 0.5, vol: 0.035 },
    { beat: 4, freq: 131, type: "square", dur: 0.5, vol: 0.035 },
    { beat: 6, freq: 110, type: "square", dur: 0.5, vol: 0.035 },
    { beat: 8, freq: 147, type: "square", dur: 0.5, vol: 0.035 },
    { beat: 10, freq: 165, type: "square", dur: 0.5, vol: 0.035 },
    { beat: 12, freq: 131, type: "square", dur: 0.5, vol: 0.035 },
    { beat: 14, freq: 110, type: "square", dur: 0.5, vol: 0.035 },
    // Melody (square, playful)
    { beat: 0, freq: 523, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 0.5, freq: 659, type: "square", dur: 0.2, vol: 0.018 },
    { beat: 1, freq: 784, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 2, freq: 659, type: "square", dur: 0.2, vol: 0.018 },
    { beat: 2.5, freq: 523, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 3.5, freq: 440, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 4, freq: 523, type: "square", dur: 0.5, vol: 0.025 },
    { beat: 5, freq: 659, type: "square", dur: 0.2, vol: 0.018 },
    { beat: 5.5, freq: 784, type: "square", dur: 0.2, vol: 0.018 },
    { beat: 6, freq: 880, type: "square", dur: 0.4, vol: 0.025 },
    { beat: 7, freq: 784, type: "square", dur: 0.3, vol: 0.018 },
    { beat: 8, freq: 659, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 9, freq: 784, type: "square", dur: 0.2, vol: 0.018 },
    { beat: 10, freq: 880, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 11, freq: 784, type: "square", dur: 0.2, vol: 0.018 },
    { beat: 12, freq: 659, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 13, freq: 523, type: "square", dur: 0.3, vol: 0.025 },
    { beat: 14, freq: 440, type: "square", dur: 0.5, vol: 0.025 },
    { beat: 15, freq: 523, type: "square", dur: 0.3, vol: 0.018 },
  ], 4);
};

const partyMusic: MusicGenerator = (ctx, dest) => {
  // Faster BPM (130), pulsing bass, synth stabs
  return scheduleLoop(ctx, dest, 130, [
    // Pulsing bass (sawtooth, four-on-the-floor feel)
    { beat: 0, freq: 110, type: "sawtooth", dur: 0.3, vol: 0.06 },
    { beat: 1, freq: 110, type: "sawtooth", dur: 0.2, vol: 0.04 },
    { beat: 2, freq: 131, type: "sawtooth", dur: 0.3, vol: 0.06 },
    { beat: 3, freq: 110, type: "sawtooth", dur: 0.2, vol: 0.04 },
    { beat: 4, freq: 147, type: "sawtooth", dur: 0.3, vol: 0.06 },
    { beat: 5, freq: 131, type: "sawtooth", dur: 0.2, vol: 0.04 },
    { beat: 6, freq: 110, type: "sawtooth", dur: 0.3, vol: 0.06 },
    { beat: 7, freq: 131, type: "sawtooth", dur: 0.2, vol: 0.04 },
    { beat: 8, freq: 98, type: "sawtooth", dur: 0.3, vol: 0.06 },
    { beat: 9, freq: 98, type: "sawtooth", dur: 0.2, vol: 0.04 },
    { beat: 10, freq: 131, type: "sawtooth", dur: 0.3, vol: 0.06 },
    { beat: 11, freq: 110, type: "sawtooth", dur: 0.2, vol: 0.04 },
    { beat: 12, freq: 147, type: "sawtooth", dur: 0.3, vol: 0.06 },
    { beat: 13, freq: 131, type: "sawtooth", dur: 0.2, vol: 0.04 },
    { beat: 14, freq: 110, type: "sawtooth", dur: 0.3, vol: 0.06 },
    { beat: 15, freq: 98, type: "sawtooth", dur: 0.3, vol: 0.04 },
    // Synth stabs (square, bright)
    { beat: 0, freq: 880, type: "square", dur: 0.1, vol: 0.025 },
    { beat: 2, freq: 880, type: "square", dur: 0.1, vol: 0.025 },
    { beat: 4, freq: 1047, type: "square", dur: 0.1, vol: 0.025 },
    { beat: 6, freq: 880, type: "square", dur: 0.1, vol: 0.025 },
    { beat: 8, freq: 784, type: "square", dur: 0.1, vol: 0.025 },
    { beat: 10, freq: 880, type: "square", dur: 0.1, vol: 0.025 },
    { beat: 12, freq: 1047, type: "square", dur: 0.15, vol: 0.025 },
    { beat: 14, freq: 880, type: "square", dur: 0.1, vol: 0.025 },
    // Arp layer (triangle, fast)
    { beat: 0.5, freq: 440, type: "triangle", dur: 0.15, vol: 0.015 },
    { beat: 1.5, freq: 523, type: "triangle", dur: 0.15, vol: 0.012 },
    { beat: 2.5, freq: 659, type: "triangle", dur: 0.15, vol: 0.015 },
    { beat: 3.5, freq: 523, type: "triangle", dur: 0.15, vol: 0.012 },
    { beat: 4.5, freq: 587, type: "triangle", dur: 0.15, vol: 0.015 },
    { beat: 5.5, freq: 440, type: "triangle", dur: 0.15, vol: 0.012 },
    { beat: 6.5, freq: 523, type: "triangle", dur: 0.15, vol: 0.015 },
    { beat: 7.5, freq: 659, type: "triangle", dur: 0.15, vol: 0.012 },
    { beat: 8.5, freq: 392, type: "triangle", dur: 0.15, vol: 0.015 },
    { beat: 9.5, freq: 523, type: "triangle", dur: 0.15, vol: 0.012 },
    { beat: 10.5, freq: 440, type: "triangle", dur: 0.15, vol: 0.015 },
    { beat: 11.5, freq: 523, type: "triangle", dur: 0.15, vol: 0.012 },
    { beat: 12.5, freq: 587, type: "triangle", dur: 0.15, vol: 0.015 },
    { beat: 13.5, freq: 440, type: "triangle", dur: 0.15, vol: 0.012 },
    { beat: 14.5, freq: 523, type: "triangle", dur: 0.15, vol: 0.015 },
    { beat: 15.5, freq: 440, type: "triangle", dur: 0.15, vol: 0.012 },
  ], 4);
};

const THEME_MUSIC: Record<MapTheme, MusicGenerator> = {
  classic: classicMusic,
  tennis: tennisMusic,
  hockey: hockeyMusic,
  "table-tennis": tableTennisMusic,
  playground: playgroundMusic,
  party: partyMusic,
  // Space reuses the classic ambient track (PONG-32 non-goal: no new music)
  space: classicMusic,
};

// ─── Music Controller ───────────────────────────────────────

let activeMusic: { stop: () => void } | null = null;
let activeTheme: MapTheme | null = null;

export function startMusic(theme: MapTheme): void {
  // Already playing this theme
  if (activeTheme === theme && activeMusic) return;

  stopMusic();

  const mgr = getAudioManager();
  const ctx = mgr.getContext();
  const dest = mgr.getMusicDestination();
  if (!ctx || !dest) return;

  const generator = THEME_MUSIC[theme];
  activeMusic = generator(ctx, dest);
  activeTheme = theme;
}

export function stopMusic(): void {
  if (activeMusic) {
    activeMusic.stop();
    activeMusic = null;
    activeTheme = null;
  }
}
