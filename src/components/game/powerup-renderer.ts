// ─── Power-Up Canvas Rendering ──────────────────────────────
// Procedural icons drawn directly on canvas (no images needed).

import type { PowerUp, PowerUpType, ActiveEffect, Shield } from "@/types/game";
import { POWERUP_RADIUS, POWERUP_DURATION_MS } from "@/server/game/constants";

// ─── Color Map ──────────────────────────────────────────────

const POWERUP_COLORS: Record<PowerUpType, { fill: string; glow: string }> = {
  "wide-paddle": { fill: "#22c55e", glow: "#22c55e80" },    // green
  "shrink-opponent": { fill: "#ef4444", glow: "#ef444480" }, // red
  "speed-ball": { fill: "#f59e0b", glow: "#f59e0b80" },     // amber
  "slow-ball": { fill: "#3b82f6", glow: "#3b82f680" },      // blue
  "shield": { fill: "#a855f7", glow: "#a855f780" },         // purple
  "multi-ball": { fill: "#06b6d4", glow: "#06b6d480" },     // cyan
  "invert-controls": { fill: "#d946ef", glow: "#d946ef80" }, // fuchsia
  "curve-ball": { fill: "#14b8a6", glow: "#14b8a680" },     // teal
};

// ─── Icon Drawers ───────────────────────────────────────────

function drawWidePaddle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  // Horizontal double arrow ↔
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  const hw = r * 0.6;
  // Center line
  ctx.beginPath();
  ctx.moveTo(cx - hw, cy);
  ctx.lineTo(cx + hw, cy);
  ctx.stroke();
  // Left arrow
  ctx.beginPath();
  ctx.moveTo(cx - hw + 3, cy - 3);
  ctx.lineTo(cx - hw, cy);
  ctx.lineTo(cx - hw + 3, cy + 3);
  ctx.stroke();
  // Right arrow
  ctx.beginPath();
  ctx.moveTo(cx + hw - 3, cy - 3);
  ctx.lineTo(cx + hw, cy);
  ctx.lineTo(cx + hw - 3, cy + 3);
  ctx.stroke();
}

function drawShrinkOpponent(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  // Vertical compress arrows ↕
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  const hh = r * 0.5;
  // Top arrow pointing down
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh);
  ctx.lineTo(cx, cy - 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 3, cy - hh + 3);
  ctx.lineTo(cx, cy - hh);
  ctx.lineTo(cx + 3, cy - hh + 3);
  ctx.stroke();
  // Bottom arrow pointing up
  ctx.beginPath();
  ctx.moveTo(cx, cy + hh);
  ctx.lineTo(cx, cy + 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 3, cy + hh - 3);
  ctx.lineTo(cx, cy + hh);
  ctx.lineTo(cx + 3, cy + hh - 3);
  ctx.stroke();
}

function drawSpeedBall(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  // Lightning bolt ⚡
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  const s = r * 0.4;
  ctx.moveTo(cx + s * 0.2, cy - s);
  ctx.lineTo(cx - s * 0.3, cy + s * 0.1);
  ctx.lineTo(cx + s * 0.1, cy + s * 0.1);
  ctx.lineTo(cx - s * 0.2, cy + s);
  ctx.lineTo(cx + s * 0.3, cy - s * 0.1);
  ctx.lineTo(cx - s * 0.1, cy - s * 0.1);
  ctx.closePath();
  ctx.fill();
}

function drawSlowBall(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  // Clock/hourglass
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.5;
  const s = r * 0.45;
  // Circle
  ctx.beginPath();
  ctx.arc(cx, cy, s, 0, Math.PI * 2);
  ctx.stroke();
  // Clock hands
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy - s * 0.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + s * 0.4, cy + s * 0.2);
  ctx.stroke();
}

function drawShieldIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  // Shield shape
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  const s = r * 0.5;
  ctx.moveTo(cx, cy - s);
  ctx.quadraticCurveTo(cx + s * 1.2, cy - s * 0.5, cx + s, cy + s * 0.2);
  ctx.quadraticCurveTo(cx, cy + s * 1.2, cx, cy + s);
  ctx.quadraticCurveTo(cx, cy + s * 1.2, cx - s, cy + s * 0.2);
  ctx.quadraticCurveTo(cx - s * 1.2, cy - s * 0.5, cx, cy - s);
  ctx.fill();
}

function drawMultiBall(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  // Two overlapping circles
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.5;
  const s = r * 0.3;
  ctx.beginPath();
  ctx.arc(cx - s * 0.4, cy, s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + s * 0.4, cy, s, 0, Math.PI * 2);
  ctx.stroke();
}

function drawInvertControls(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  // Two crossing arrows (shuffle)
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  const s = r * 0.5;
  // Down-right diagonal
  ctx.beginPath();
  ctx.moveTo(cx - s, cy - s * 0.6);
  ctx.lineTo(cx + s, cy + s * 0.6);
  ctx.stroke();
  // Up-right diagonal
  ctx.beginPath();
  ctx.moveTo(cx - s, cy + s * 0.6);
  ctx.lineTo(cx + s, cy - s * 0.6);
  ctx.stroke();
  // Arrowheads on the right ends
  ctx.beginPath();
  ctx.moveTo(cx + s, cy + s * 0.6);
  ctx.lineTo(cx + s * 0.5, cy + s * 0.55);
  ctx.moveTo(cx + s, cy + s * 0.6);
  ctx.lineTo(cx + s * 0.9, cy + s * 0.1);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + s, cy - s * 0.6);
  ctx.lineTo(cx + s * 0.5, cy - s * 0.55);
  ctx.moveTo(cx + s, cy - s * 0.6);
  ctx.lineTo(cx + s * 0.9, cy - s * 0.1);
  ctx.stroke();
}

function drawCurveBall(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  // Spiral arc
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  const s = r * 0.55;
  ctx.beginPath();
  ctx.arc(cx, cy, s, Math.PI * 0.2, Math.PI * 1.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.55, Math.PI * 1.2, Math.PI * 2.4);
  ctx.stroke();
  // Small dot in the center
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(cx, cy, 1.5, 0, Math.PI * 2);
  ctx.fill();
}

const ICON_DRAWERS: Record<PowerUpType, (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => void> = {
  "wide-paddle": drawWidePaddle,
  "shrink-opponent": drawShrinkOpponent,
  "speed-ball": drawSpeedBall,
  "slow-ball": drawSlowBall,
  "shield": drawShieldIcon,
  "multi-ball": drawMultiBall,
  "invert-controls": drawInvertControls,
  "curve-ball": drawCurveBall,
};

// ─── Main Render Functions ──────────────────────────────────

export function renderPowerUps(
  ctx: CanvasRenderingContext2D,
  powerUps: PowerUp[],
  w: number,
  h: number,
  now: number,
): void {
  for (const pu of powerUps) {
    const px = pu.x * w;
    // Floating animation: gentle oscillation
    const floatOffset = Math.sin(now / 400 + pu.x * 10) * 3;
    const py = pu.y * h + floatOffset;
    const r = POWERUP_RADIUS * w;

    const colors = POWERUP_COLORS[pu.type];

    // Pulsing glow
    const pulse = 0.5 + 0.5 * Math.sin(now / 300);
    ctx.save();
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 8 + pulse * 6;

    // Background circle
    ctx.fillStyle = colors.fill;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Icon
    ctx.save();
    ctx.globalAlpha = 1;
    ICON_DRAWERS[pu.type](ctx, px, py, r);
    ctx.restore();
  }
}

export function renderActiveEffects(
  ctx: CanvasRenderingContext2D,
  effects: ActiveEffect[],
  w: number,
  h: number,
  now: number,
): void {
  // Group effects by side
  const leftEffects = effects.filter((e) => e.side === "left");
  const rightEffects = effects.filter((e) => e.side === "right");

  const drawEffectIcons = (effs: ActiveEffect[], startX: number, startY: number) => {
    effs.forEach((effect, i) => {
      const x = startX;
      const y = startY + i * 22;
      const colors = POWERUP_COLORS[effect.type];
      const remaining = Math.max(0, effect.expiresAt - now);
      const totalDuration = POWERUP_DURATION_MS;
      const fraction = remaining / totalDuration;

      // Small icon circle
      ctx.save();
      ctx.fillStyle = colors.fill;
      ctx.globalAlpha = 0.7 + 0.3 * fraction;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();

      // Duration bar
      ctx.fillStyle = colors.fill;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(x + 12, y - 2, 30 * fraction, 4);
      ctx.restore();
    });
  };

  // Left side effects (near left paddle)
  if (leftEffects.length > 0) {
    drawEffectIcons(leftEffects, 50, h * 0.15);
  }

  // Right side effects (near right paddle)
  if (rightEffects.length > 0) {
    drawEffectIcons(rightEffects, w - 50, h * 0.15);
  }
}

export function renderShields(
  ctx: CanvasRenderingContext2D,
  shields: Shield[],
  w: number,
  h: number,
  now: number,
): void {
  for (const shield of shields) {
    if (!shield.active) continue;

    const x = shield.side === "left" ? 2 : w - 4;
    const pulse = 0.5 + 0.3 * Math.sin(now / 200);

    ctx.save();
    ctx.strokeStyle = POWERUP_COLORS["shield"].fill;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.5 + pulse * 0.3;
    ctx.setLineDash([8, 4]);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}
