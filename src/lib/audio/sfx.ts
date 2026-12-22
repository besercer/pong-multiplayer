// ─── Procedural SFX Library ─────────────────────────────────
// All sounds synthesized via Web Audio API — no audio files needed.
// Overhauled in Sprint 11d for deeper, more satisfying arcade feel.

import { getAudioManager, type SoundFn } from "./audio-manager";

// ─── Helper: create oscillator with envelope ────────────────

function osc(
  ctx: AudioContext,
  dest: AudioNode,
  type: OscillatorType,
  freq: number,
  startTime: number,
  duration: number,
  volume = 0.3,
  freqEnd?: number,
): void {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, startTime);
  if (freqEnd !== undefined) {
    o.frequency.linearRampToValueAtTime(freqEnd, startTime + duration);
  }
  g.gain.setValueAtTime(volume, startTime);
  g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
  o.connect(g);
  g.connect(dest);
  o.start(startTime);
  o.stop(startTime + duration);
}

// ─── Helper: noise burst (for percussive sounds) ────────────

function noiseBurst(
  ctx: AudioContext,
  dest: AudioNode,
  startTime: number,
  duration: number,
  volume = 0.15,
  highpass = 2000,
): void {
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const g = ctx.createGain();
  g.gain.setValueAtTime(volume, startTime);
  g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.setValueAtTime(highpass, startTime);

  source.connect(filter);
  filter.connect(g);
  g.connect(dest);
  source.start(startTime);
  source.stop(startTime + duration);
}

// ─── Sound Definitions ──────────────────────────────────────

// ─── Parameterized factory fns (AC5/AC6/AC8) ────────────────

/** AC5+AC6: Speed-dependent paddle hit with ±10% pitch, ±5% vol variation */
export function createPaddleHitFn(speedFrac: number): SoundFn {
  // speedFrac 0-1: 0=slow ball, 1=fast ball
  const pitchMult = 0.8 + speedFrac * 0.5;             // 0.8x (slow) → 1.3x (fast) per AC5
  const jitter = () => 0.9 + Math.random() * 0.2;      // ±10% pitch variation per AC6
  const volJitter = () => 0.95 + Math.random() * 0.1;  // ±5% volume variation per AC6
  return (ctx, dest, time) => {
    const p = pitchMult * jitter();
    const v = volJitter();
    osc(ctx, dest, "sine", 100 * p, time, 0.06, 0.3 * v);
    osc(ctx, dest, "square", 250 * p, time, 0.04, 0.2 * v);
    noiseBurst(ctx, dest, time, 0.03, 0.08 * v, 3000);
  };
}

/** AC8: Wall bounce volume proportional to speed (quiet at slow, full at fast) */
export function createWallBounceFn(speedFrac: number): SoundFn {
  const vol = 0.05 + speedFrac * 0.1;                  // 0.05 min → 0.15 max
  const pitchJitter = () => 0.93 + Math.random() * 0.14; // ±7% variation
  return (ctx, dest, time) => {
    const p = pitchJitter();
    osc(ctx, dest, "sine", 200 * p, time, 0.08, vol, 400 * p);
    osc(ctx, dest, "triangle", 600 * p, time, 0.06, vol * 0.5);
  };
}

// ─── Registered static SoundFns ─────────────────────────────

const paddleHit: SoundFn = (ctx, dest, time) => {
  // Deep arcade bumper — bass sine + punchy square + click noise (fallback/medium speed)
  osc(ctx, dest, "sine", 100, time, 0.06, 0.3);
  osc(ctx, dest, "square", 250, time, 0.04, 0.2);
  noiseBurst(ctx, dest, time, 0.03, 0.08, 3000);
};

const wallBounce: SoundFn = (ctx, dest, time) => {
  // Metallic ring — higher pitch sine sweep, distinct from paddle hit
  osc(ctx, dest, "sine", 200, time, 0.08, 0.15, 400);  // upward sweep
  osc(ctx, dest, "triangle", 600, time, 0.06, 0.08);   // metallic ring
};

const score: SoundFn = (ctx, dest, time) => {
  // AC7: Dramatic goal sound — bass body + ascending fanfare + reverb-like tail
  osc(ctx, dest, "sine", 60, time, 0.4, 0.35);          // deep bass sustain
  osc(ctx, dest, "sine", 120, time, 0.25, 0.2);          // bass octave
  osc(ctx, dest, "square", 587, time, 0.08, 0.25);       // D5
  osc(ctx, dest, "square", 740, time + 0.07, 0.08, 0.25); // F#5
  osc(ctx, dest, "square", 880, time + 0.14, 0.1, 0.3);  // A5
  osc(ctx, dest, "square", 1175, time + 0.22, 0.2, 0.2); // D6 — triumphant top
  // Reverb-like tails
  osc(ctx, dest, "sine", 880, time + 0.25, 0.3, 0.04);
  osc(ctx, dest, "sine", 1175, time + 0.4, 0.25, 0.025);
};

const scoredOn: SoundFn = (ctx, dest, time) => {
  // AC7: Dramatic "scored on" — deep wah-wah descent + bass thud + longer tail
  // Deep bass thud
  osc(ctx, dest, "sine", 80, time, 0.15, 0.4, 30);
  osc(ctx, dest, "sine", 40, time, 0.4, 0.3);

  // Wah-wah sawtooth with vibrato LFO — held longer
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();

  o.type = "sawtooth";
  o.frequency.setValueAtTime(380, time);
  o.frequency.linearRampToValueAtTime(100, time + 0.5);

  // Vibrato — stronger for more drama
  lfo.type = "sine";
  lfo.frequency.setValueAtTime(7, time);
  lfoGain.gain.setValueAtTime(30, time);
  lfo.connect(lfoGain);
  lfoGain.connect(o.frequency);

  g.gain.setValueAtTime(0.2, time);
  g.gain.exponentialRampToValueAtTime(0.001, time + 0.55);

  o.connect(g);
  g.connect(dest);
  o.start(time);
  o.stop(time + 0.55);
  lfo.start(time);
  lfo.stop(time + 0.55);
};

const matchStart: SoundFn = (ctx, dest, time) => {
  // Deep countdown beeps (808-kick feel) + snare hit for GO
  // 3-2-1: low sine punch
  for (let i = 0; i < 3; i++) {
    const t = time + i * 0.4;
    osc(ctx, dest, "sine", 80, t, 0.08, 0.25, 40);     // 808-style kick
    osc(ctx, dest, "sine", 440, t, 0.06, 0.1);          // beep on top
  }
  // GO: snare-like hit
  osc(ctx, dest, "sine", 120, time + 1.2, 0.05, 0.3, 60);
  noiseBurst(ctx, dest, time + 1.2, 0.06, 0.15, 1500);
  osc(ctx, dest, "sine", 880, time + 1.2, 0.15, 0.2);  // bright GO tone
};

const matchEnd: SoundFn = (ctx, dest, time) => {
  // Victory fanfare — ascending arpeggio with extra weight
  osc(ctx, dest, "square", 523, time, 0.12, 0.2);       // C5
  osc(ctx, dest, "square", 659, time + 0.1, 0.12, 0.2); // E5
  osc(ctx, dest, "square", 784, time + 0.2, 0.12, 0.2); // G5
  osc(ctx, dest, "square", 1047, time + 0.3, 0.25, 0.25); // C6
  osc(ctx, dest, "sine", 130, time, 0.4, 0.15);         // bass sustain
};

const powerUpSpawn: SoundFn = (ctx, dest, time) => {
  // Shimmer + deeper pad layer
  osc(ctx, dest, "sine", 1200, time, 0.15, 0.1, 2400);
  osc(ctx, dest, "sine", 1800, time + 0.05, 0.12, 0.06, 3000);
  osc(ctx, dest, "sine", 200, time, 0.2, 0.08);         // bass pad layer
};

const powerUpCollect: SoundFn = (ctx, dest, time) => {
  // Coin-insert sound — high metallic bling + resonant decay
  osc(ctx, dest, "sine", 1568, time, 0.04, 0.25);       // G6 - bright ping
  osc(ctx, dest, "sine", 2093, time + 0.03, 0.06, 0.2); // C7 - higher ping
  osc(ctx, dest, "triangle", 3136, time + 0.06, 0.08, 0.1); // G7 - shimmer
  // Resonant body
  osc(ctx, dest, "sine", 784, time + 0.03, 0.15, 0.12); // G5 resonance
};

const shieldBlock: SoundFn = (ctx, dest, time) => {
  // Enhanced metallic clang
  osc(ctx, dest, "square", 300, time, 0.1, 0.2, 100);
  osc(ctx, dest, "square", 310, time, 0.1, 0.15, 105);
  osc(ctx, dest, "triangle", 600, time, 0.08, 0.1);     // metallic overtone
  noiseBurst(ctx, dest, time, 0.06, 0.18, 1800);
};

const roomJoin: SoundFn = (ctx, dest, time) => {
  // Subtle 2-note ascending chime
  osc(ctx, dest, "sine", 880, time, 0.08, 0.12);        // A5
  osc(ctx, dest, "sine", 1109, time + 0.08, 0.1, 0.12); // C#6
};

const rematchVote: SoundFn = (ctx, dest, time) => {
  // Coin-insert variant — single bright bling
  osc(ctx, dest, "sine", 1568, time, 0.05, 0.2);        // G6
  osc(ctx, dest, "triangle", 2349, time + 0.04, 0.08, 0.1); // D7
};

// ─── Registration ───────────────────────────────────────────

export function registerAllSounds(): void {
  const mgr = getAudioManager();
  mgr.registerSound("paddleHit", paddleHit);
  mgr.registerSound("wallBounce", wallBounce);
  mgr.registerSound("score", score);
  mgr.registerSound("scoredOn", scoredOn);
  mgr.registerSound("matchStart", matchStart);
  mgr.registerSound("matchEnd", matchEnd);
  mgr.registerSound("powerUpSpawn", powerUpSpawn);
  mgr.registerSound("powerUpCollect", powerUpCollect);
  mgr.registerSound("shieldBlock", shieldBlock);
  mgr.registerSound("roomJoin", roomJoin);
  mgr.registerSound("rematchVote", rematchVote);
}
