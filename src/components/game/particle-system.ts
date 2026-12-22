// ─── Particle System (Pool-based, zero GC) ──────────────────

const POOL_SIZE = 50;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;    // remaining life in ms
  maxLife: number;  // initial life in ms
  color: string;
  size: number;     // 1-3 px
  active: boolean;
}

export interface EmitConfig {
  /** Number of particles to emit */
  count: number;
  /** Base color (CSS color string) */
  color: string;
  /** Velocity spread (normalized, 0..1) */
  spread?: number;
  /** Direction bias (radians, 0 = right) */
  angle?: number;
  /** Angle range (radians, default Math.PI * 2 = full circle) */
  angleRange?: number;
  /** Base speed (normalized per second) */
  speed?: number;
  /** Particle lifetime in ms */
  lifetime?: number;
  /** Particle size range (min) */
  sizeMin?: number;
  /** Particle size range (max) */
  sizeMax?: number;
}

export class ParticlePool {
  private particles: Particle[];
  private nextIdx = 0;
  private lastTime = 0;

  constructor(size = POOL_SIZE) {
    this.particles = Array.from({ length: size }, () => ({
      x: 0, y: 0, vx: 0, vy: 0,
      life: 0, maxLife: 0,
      color: "#fff", size: 2, active: false,
    }));
  }

  /** Emit particles at normalized position (0..1) */
  emit(x: number, y: number, config: EmitConfig): void {
    const {
      count,
      color,
      spread = 0.3,
      angle = 0,
      angleRange = Math.PI * 2,
      speed = 0.5,
      lifetime = 450,
      sizeMin = 1,
      sizeMax = 3,
    } = config;

    for (let i = 0; i < count; i++) {
      const p = this.particles[this.nextIdx];
      this.nextIdx = (this.nextIdx + 1) % this.particles.length;

      const a = angle - angleRange / 2 + Math.random() * angleRange;
      const s = speed * (0.5 + Math.random() * spread);

      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.life = lifetime * (0.6 + Math.random() * 0.4);
      p.maxLife = p.life;
      p.color = color;
      p.size = sizeMin + Math.random() * (sizeMax - sizeMin);
      p.active = true;
    }
  }

  /** Update particle positions and lifetimes */
  update(now: number): void {
    if (this.lastTime === 0) {
      this.lastTime = now;
      return;
    }
    const dt = Math.min(now - this.lastTime, 50); // cap at 50ms to avoid jumps
    this.lastTime = now;
    const dtSec = dt / 1000;

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      // Slight deceleration
      p.vx *= 0.98;
      p.vy *= 0.98;
    }
  }

  /** Render active particles to canvas */
  render(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      const alpha = p.life / p.maxLife;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(
        p.x * w - p.size / 2,
        p.y * h - p.size / 2,
        p.size,
        p.size,
      );
    }
    ctx.globalAlpha = 1;
  }

  /** Check if any particles are active */
  get hasActive(): boolean {
    return this.particles.some((p) => p.active);
  }

  /** Reset all particles */
  reset(): void {
    for (const p of this.particles) {
      p.active = false;
    }
    this.nextIdx = 0;
    this.lastTime = 0;
  }
}
