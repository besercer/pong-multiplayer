// ─── AudioManager Singleton ─────────────────────────────────
// Manages Web Audio API context, volume, and mute state.
// Lazy-initializes AudioContext on first user gesture (browser autoplay policy).

const STORAGE_KEY_VOLUME = "pong-audio-volume";
const STORAGE_KEY_MUSIC_VOLUME = "pong-music-volume";
const STORAGE_KEY_MUTED = "pong-audio-muted";

export type SoundName =
  | "paddleHit"
  | "wallBounce"
  | "score"
  | "scoredOn"
  | "matchStart"
  | "matchEnd"
  | "powerUpSpawn"
  | "powerUpCollect"
  | "shieldBlock"
  | "roomJoin"
  | "rematchVote";

export type SoundFn = (ctx: AudioContext, destination: AudioNode, time: number) => void;

class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sounds = new Map<SoundName, SoundFn>();
  private _volume: number;
  private _musicVolume: number;
  private _muted: boolean;

  constructor() {
    this._volume = this.loadNumber(STORAGE_KEY_VOLUME, 0.7);
    this._musicVolume = this.loadNumber(STORAGE_KEY_MUSIC_VOLUME, 0.4);
    this._muted = this.loadBoolean(STORAGE_KEY_MUTED, false);
  }

  private loadNumber(key: string, fallback: number): number {
    if (typeof window === "undefined") return fallback;
    const stored = localStorage.getItem(key);
    if (stored === null) return fallback;
    const parsed = parseFloat(stored);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : fallback;
  }

  private loadBoolean(key: string, fallback: boolean): boolean {
    if (typeof window === "undefined") return fallback;
    const stored = localStorage.getItem(key);
    if (stored === null) return fallback;
    return stored === "true";
  }

  /** Ensure AudioContext exists (must be called from user gesture) */
  ensureContext(): AudioContext {
    if (this.ctx) return this.ctx;

    this.ctx = new AudioContext();
    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.musicGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.applyVolume();
    return this.ctx;
  }

  /** Resume suspended context (e.g., after tab switch) */
  async resume(): Promise<void> {
    if (this.ctx?.state === "suspended") {
      await this.ctx.resume();
    }
  }

  /** Register a sound synthesis function */
  registerSound(name: SoundName, fn: SoundFn): void {
    this.sounds.set(name, fn);
  }

  /** Play a registered sound */
  play(name: SoundName): void {
    if (this._muted) return;
    const fn = this.sounds.get(name);
    if (!fn) return;

    const ctx = this.ensureContext();
    if (ctx.state === "suspended") return;

    fn(ctx, this.sfxGain!, ctx.currentTime);
  }

  /** Play an ad-hoc SoundFn directly (for parameterized/dynamic sounds) */
  playFn(fn: SoundFn): void {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") return;
    fn(ctx, this.sfxGain!, ctx.currentTime);
  }

  /** Get the music destination node for music playback */
  getMusicDestination(): AudioNode | null {
    return this.musicGain;
  }

  getContext(): AudioContext | null {
    return this.ctx;
  }

  // ─── Volume Controls ──────────────────────────────────────

  get volume(): number {
    return this._volume;
  }

  set volume(v: number) {
    this._volume = Math.max(0, Math.min(1, v));
    localStorage.setItem(STORAGE_KEY_VOLUME, String(this._volume));
    this.applyVolume();
  }

  get musicVolume(): number {
    return this._musicVolume;
  }

  set musicVolume(v: number) {
    this._musicVolume = Math.max(0, Math.min(1, v));
    localStorage.setItem(STORAGE_KEY_MUSIC_VOLUME, String(this._musicVolume));
    this.applyVolume();
  }

  get muted(): boolean {
    return this._muted;
  }

  set muted(v: boolean) {
    this._muted = v;
    localStorage.setItem(STORAGE_KEY_MUTED, String(v));
    this.applyVolume();
  }

  toggleMute(): boolean {
    this.muted = !this._muted;
    return this._muted;
  }

  private applyVolume(): void {
    if (!this.masterGain || !this.sfxGain || !this.musicGain) return;
    const effective = this._muted ? 0 : this._volume;
    this.masterGain.gain.setValueAtTime(effective, this.ctx!.currentTime);
    this.sfxGain.gain.setValueAtTime(1, this.ctx!.currentTime);
    this.musicGain.gain.setValueAtTime(
      this._muted ? 0 : this._musicVolume,
      this.ctx!.currentTime
    );
  }

  /** Cleanup on unmount */
  dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.sfxGain = null;
      this.musicGain = null;
    }
  }
}

// Singleton — one AudioManager per app
let instance: AudioManager | null = null;

export function getAudioManager(): AudioManager {
  if (!instance) {
    instance = new AudioManager();
  }
  return instance;
}

export { AudioManager };
