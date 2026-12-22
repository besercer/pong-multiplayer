// ─── Canvas Effects ─────────────────────────────────────────
// Shared helpers for ball trail, speed indicator, scoring effects,
// and color resolution from CSS custom properties.

import {
  BALL_INITIAL_SPEED,
  BALL_MAX_SPEED,
} from "@/server/game/constants";
import type { GameThemeColors as GameColors } from "@/lib/theme-colors";

// ─── Speed Indicator Helpers ─────────────────────────────────

export function getSpeedFraction(speed: number): number {
  return Math.min(1, Math.max(0, (speed - BALL_INITIAL_SPEED) / (BALL_MAX_SPEED - BALL_INITIAL_SPEED)));
}

export function getSpeedColor(fraction: number): string {
  // green → yellow → orange → red (speed intensity gradient)
  if (fraction < 0.33) {
    const t = fraction / 0.33;
    const r = Math.round(34 + t * (234 - 34));
    const g = Math.round(197 + t * (179 - 197));
    const b = Math.round(94 - t * 94);
    return `rgb(${r}, ${g}, ${b})`;
  } else if (fraction < 0.66) {
    const t = (fraction - 0.33) / 0.33;
    const r = Math.round(234 + t * (220 - 234));
    const g = Math.round(179 - t * (179 - 100));
    const b = Math.round(0 + t * 44);
    return `rgb(${r}, ${g}, ${b})`;
  } else {
    const t = (fraction - 0.66) / 0.34;
    const r = Math.round(220 - t * (220 - 194));
    const g = Math.round(100 - t * (100 - 64));
    const b = Math.round(44 + t * (52 - 44));
    return `rgb(${r}, ${g}, ${b})`;
  }
}

// ─── Colors (resolved from CSS custom properties at runtime) ──

export function getGameColors(canvas: HTMLCanvasElement): GameColors {
  const style = getComputedStyle(canvas);
  return {
    bg: style.getPropertyValue("--game-bg").trim() || "#0a0a14",
    ball: style.getPropertyValue("--game-ball").trim() || "#f0f0f0",
    paddle: style.getPropertyValue("--game-paddle").trim() || "#f0f0f0",
    score: style.getPropertyValue("--game-score").trim() || "#22d3ee",
    net: style.getPropertyValue("--game-net").trim() || "#404040",
  };
}

// ─── Ball Trail (circular buffer) ────────────────────────────

export const TRAIL_MAX = 5;

interface TrailPos {
  x: number;
  y: number;
}

export interface TrailState {
  /** Circular buffer of recent ball positions */
  positions: TrailPos[];
  /** Write index into the circular buffer */
  writeIdx: number;
  /** Number of filled entries (capped at TRAIL_MAX) */
  count: number;
  /** Last known ball position to detect teleport (goal reset) */
  lastX: number;
  lastY: number;
}

export function createTrailState(): TrailState {
  return {
    positions: Array.from({ length: TRAIL_MAX }, () => ({ x: 0, y: 0 })),
    writeIdx: 0,
    count: 0,
    lastX: 0.5,
    lastY: 0.5,
  };
}

export function updateTrail(trail: TrailState, bx: number, by: number): void {
  // Detect teleport (goal reset): if ball jumps > 30% of field, clear history
  const dx = Math.abs(bx - trail.lastX);
  const dy = Math.abs(by - trail.lastY);
  if (dx > 0.3 || dy > 0.3) {
    trail.count = 0;
    trail.writeIdx = 0;
  }

  trail.positions[trail.writeIdx] = { x: bx, y: by };
  trail.writeIdx = (trail.writeIdx + 1) % TRAIL_MAX;
  if (trail.count < TRAIL_MAX) trail.count++;
  trail.lastX = bx;
  trail.lastY = by;
}

export function renderTrail(
  ctx: CanvasRenderingContext2D,
  trail: TrailState,
  w: number,
  h: number,
  ballRadius: number,
  ballColor: string,
  speed: number,
): void {
  if (trail.count <= 1) return;
  // Reduce ghost count for slow balls
  const ghostCount = speed < 3 ? Math.min(trail.count - 1, 2) : trail.count - 1;

  for (let i = 1; i <= ghostCount; i++) {
    // Read from newest (just before current) backwards
    const idx = (trail.writeIdx - 1 - i + TRAIL_MAX * 2) % TRAIL_MAX;
    const pos = trail.positions[idx];
    const t = i / TRAIL_MAX; // 0..1, older = higher
    const opacity = 0.35 * (1 - t);
    const radius = ballRadius * w * (1 - t * 0.1);

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = ballColor;
    ctx.beginPath();
    ctx.arc(pos.x * w, pos.y * h, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ─── Scoring Effects State ───────────────────────────────────

export interface ScoringEffectState {
  /** Timestamp when last score happened */
  flashStartTime: number;
  /** Which side scored (for scale animation) */
  scoredSide: "left" | "right" | null;
  /** Last known score values */
  prevScoreLeft: number;
  prevScoreRight: number;
}

export function createScoringEffectState(): ScoringEffectState {
  return { flashStartTime: 0, scoredSide: null, prevScoreLeft: 0, prevScoreRight: 0 };
}
