// ─── Polygon Canvas Renderer ─────────────────────────────────
// Pure render functions for the polygon game canvas.
// No React dependencies — operates on CanvasRenderingContext2D.

import type { MapTheme, PolygonGameState, PolygonVertex } from "@/types/game";
import { POLY_BALL_MAX_SPEED, POLY_BALL_RADIUS, POLY_PADDLE_THICKNESS } from "@/server/game/polygon/constants";
import type { PolygonThemeColors } from "@/lib/theme-colors";

// ─── Effect Types ────────────────────────────────────────────

export interface GoalFlash {
  sideIndex: number;
  startTime: number;
}

export interface EliminationBlink {
  sideIndex: number;
  startTime: number;
}

// ─── Theme Background Renderers ──────────────────────────────

function renderPolygonThemeBackground(
  ctx: CanvasRenderingContext2D,
  theme: MapTheme,
  polygon: PolygonGameState["polygon"],
  size: number,
  colors: PolygonThemeColors,
): void {
  if (polygon.vertices.length === 0) return;

  // Clip to polygon shape so effects stay inside
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < polygon.vertices.length; i++) {
    const v = polygon.vertices[i];
    if (i === 0) ctx.moveTo(v.x * size, v.y * size);
    else ctx.lineTo(v.x * size, v.y * size);
  }
  ctx.closePath();
  ctx.clip();

  const cx = polygon.center.x * size;
  const cy = polygon.center.y * size;

  if (theme === "classic") {
    // Tron-style grid inside polygon
    const gridSpacing = size * 0.1;
    ctx.strokeStyle = "rgba(0, 220, 255, 0.04)";
    ctx.lineWidth = 1;
    for (let x = 0; x < size; x += gridSpacing) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, size); ctx.stroke();
    }
    for (let y = 0; y < size; y += gridSpacing) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke();
    }
  } else if (theme === "tennis") {
    // Court boundary lines along polygon edges
    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = 2;
    const margin = size * 0.03;
    for (let i = 0; i < polygon.vertices.length; i++) {
      const a = polygon.vertices[i];
      const b = polygon.vertices[(i + 1) % polygon.vertices.length];
      // Inset line (parallel to edge, slightly inside)
      const nx = b.y - a.y;
      const ny = -(b.x - a.x);
      const len = Math.sqrt(nx * nx + ny * ny);
      const inx = (nx / len) * margin;
      const iny = (ny / len) * margin;
      ctx.beginPath();
      ctx.moveTo(a.x * size + inx, a.y * size + iny);
      ctx.lineTo(b.x * size + inx, b.y * size + iny);
      ctx.stroke();
    }
  } else if (theme === "hockey") {
    // Ice center circle
    ctx.strokeStyle = "rgba(26, 74, 122, 0.3)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, polygon.radius * size * 0.35, 0, Math.PI * 2);
    ctx.stroke();
    // Ice center dot
    ctx.fillStyle = "rgba(26, 74, 122, 0.4)";
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme === "table-tennis") {
    // Court lines + center mark
    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = 2;
    const margin = size * 0.03;
    for (let i = 0; i < polygon.vertices.length; i++) {
      const a = polygon.vertices[i];
      const b = polygon.vertices[(i + 1) % polygon.vertices.length];
      const nx = b.y - a.y;
      const ny = -(b.x - a.x);
      const len = Math.sqrt(nx * nx + ny * ny);
      const inx = (nx / len) * margin;
      const iny = (ny / len) * margin;
      ctx.beginPath();
      ctx.moveTo(a.x * size + inx, a.y * size + iny);
      ctx.lineTo(b.x * size + inx, b.y * size + iny);
      ctx.stroke();
    }
    // Center dot
    ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme === "playground") {
    // Colorful vertex decorations
    const cornerColors = ["#e74c3c", "#27ae60", "#8e44ad", "#f39c12", "#3498db", "#e91e63", "#00bcd4", "#ff5722"];
    for (let i = 0; i < polygon.vertices.length; i++) {
      const v = polygon.vertices[i];
      ctx.fillStyle = cornerColors[i % cornerColors.length] + "55";
      ctx.beginPath();
      ctx.arc(v.x * size, v.y * size, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (theme === "party") {
    // Disco grid lines inside polygon
    const gridSpacing = size * 0.12;
    ctx.strokeStyle = `${colors.accent}18`;
    ctx.lineWidth = 1;
    for (let x = 0; x < size; x += gridSpacing) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, size); ctx.stroke();
    }
    for (let y = 0; y < size; y += gridSpacing) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke();
    }
  }

  ctx.restore();
}

// ─── Main Polygon Field Renderer ─────────────────────────────

export function renderPolygonField(
  ctx: CanvasRenderingContext2D,
  state: PolygonGameState,
  size: number,
  mySideIndex: number | null,
  localPaddlePos: number | null,
  colors: PolygonThemeColors,
  theme: MapTheme,
  ballTrail: Array<{ x: number; y: number }>,
  goalFlash: GoalFlash | null,
  eliminationBlinks: EliminationBlink[],
  squashFrames = 0,
  reducedMotion = false,
): void {
  const s = size;
  const poly = state.polygon;

  // Clear background first
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, s, s);

  // Guard: vertices not yet received from server
  if (poly.vertices.length === 0) return;

  // Convert normalized coords to pixel coords
  function toPixel(v: PolygonVertex): [number, number] {
    return [v.x * s, v.y * s];
  }

  // Draw polygon fill
  ctx.beginPath();
  for (let i = 0; i < poly.vertices.length; i++) {
    const [px, py] = toPixel(poly.vertices[i]);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = colors.polygon;
  ctx.fill();

  // Draw theme-specific background effects inside polygon
  renderPolygonThemeBackground(ctx, theme, poly, s, colors);

  // Draw center dot
  const [cx, cy] = toPixel(poly.center);
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fillStyle = colors.centerDot;
  ctx.fill();

  // Draw edges (walls and paddle sides)
  const wallSides = new Set<number>();
  for (const p of state.players) {
    if (p.eliminated && p.sideIndex >= 0) wallSides.add(p.sideIndex);
  }

  const now = Date.now();

  for (let i = 0; i < poly.vertices.length; i++) {
    const start = poly.vertices[i];
    const end = poly.vertices[(i + 1) % poly.vertices.length];
    const [sx, sy] = toPixel(start);
    const [ex, ey] = toPixel(end);

    // Goal flash overlay (red flash on scored edge)
    const isFlashing = goalFlash?.sideIndex === i;
    const flashAlpha = isFlashing
      ? Math.max(0, 1 - (now - goalFlash!.startTime) / 300)
      : 0;

    // Elimination blink overlay
    const blinkEntry = eliminationBlinks.find((b) => b.sideIndex === i);
    const blinkAlpha = blinkEntry
      ? 0.5 + 0.5 * Math.sin((now - blinkEntry.startTime) / 80)
      : 0;

    if (wallSides.has(i)) {
      // Wall: dashed line
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = colors.wallStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Active edge: solid line
      ctx.strokeStyle = colors.polygonStroke;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    // Draw goal flash on top
    if (flashAlpha > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(239, 68, 68, ${flashAlpha})`;
      ctx.lineWidth = 4;
      ctx.shadowColor = "rgba(239, 68, 68, 0.8)";
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.restore();
    }

    // Draw elimination blink on top (orange pulsing)
    if (blinkAlpha > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(251, 146, 60, ${blinkAlpha * 0.8})`;
      ctx.lineWidth = 3;
      ctx.shadowColor = `rgba(251, 146, 60, 0.6)`;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Draw paddles on active edges
  for (const player of state.players) {
    if (player.eliminated || player.sideIndex < 0 || player.sideIndex >= poly.vertices.length) continue;

    const startV = poly.vertices[player.sideIndex];
    const endV = poly.vertices[(player.sideIndex + 1) % poly.vertices.length];

    // Paddle position along edge
    let paddlePos = player.paddlePos;
    if (player.sideIndex === mySideIndex && localPaddlePos !== null) {
      paddlePos = localPaddlePos;
    }

    const halfLen = player.paddleLength / 2;
    const pStart = Math.max(0, paddlePos - halfLen);
    const pEnd = Math.min(1, paddlePos + halfLen);

    const psx = startV.x + (endV.x - startV.x) * pStart;
    const psy = startV.y + (endV.y - startV.y) * pStart;
    const pex = startV.x + (endV.x - startV.x) * pEnd;
    const pey = startV.y + (endV.y - startV.y) * pEnd;

    const [px1, py1] = [psx * s, psy * s];
    const [px2, py2] = [pex * s, pey * s];

    const isMyPaddle = player.sideIndex === mySideIndex;

    // Draw paddle glow
    ctx.save();
    if (isMyPaddle) {
      ctx.shadowColor = colors.myPaddleGlow;
      ctx.shadowBlur = 12;
    } else {
      ctx.shadowColor = player.paddleColor || colors.paddleDefault;
      ctx.shadowBlur = 5;
    }
    ctx.strokeStyle = player.paddleColor || colors.paddleDefault;
    ctx.lineWidth = POLY_PADDLE_THICKNESS * s;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(px1, py1);
    ctx.lineTo(px2, py2);
    ctx.stroke();
    ctx.restore();

    // Draw paddle
    ctx.strokeStyle = player.paddleColor || colors.paddleDefault;
    ctx.lineWidth = POLY_PADDLE_THICKNESS * s;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(px1, py1);
    ctx.lineTo(px2, py2);
    ctx.stroke();
  }

  // Draw ball + trail
  if (state.phase !== "finished") {
    const [bx, by] = [state.ball.x * s, state.ball.y * s];
    const br = POLY_BALL_RADIUS * s;

    // Ball trail
    for (let t = 0; t < ballTrail.length; t++) {
      const alpha = ((t + 1) / ballTrail.length) * 0.25;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = colors.ballGlow;
      ctx.beginPath();
      ctx.arc(ballTrail[t].x * s, ballTrail[t].y * s, br * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ball glow + squash/stretch
    const bSpeedFrac = Math.min(1, Math.max(0, state.ball.speed / POLY_BALL_MAX_SPEED));
    const bAngle = Math.atan2(state.ball.vy, state.ball.vx);
    const applyTransform = !reducedMotion && (squashFrames > 0 || bSpeedFrac > 0.3);
    if (applyTransform) {
      const stretchX = squashFrames > 0 ? 0.75 : (1 + bSpeedFrac * 0.3);
      const stretchY = squashFrames > 0 ? 1.3 : (1 / (1 + bSpeedFrac * 0.3));
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(bAngle);
      ctx.scale(stretchX, stretchY);
      ctx.translate(-bx, -by);
    }

    ctx.save();
    ctx.shadowColor = colors.ballGlow;
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = colors.ball;
    ctx.fill();
    ctx.restore();

    if (applyTransform) ctx.restore();
  }

  // Draw player labels around the polygon
  ctx.font = "bold 11px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (const player of state.players) {
    if (player.sideIndex < 0 || player.sideIndex >= poly.vertices.length) continue;

    const startV = poly.vertices[player.sideIndex];
    const endV = poly.vertices[(player.sideIndex + 1) % poly.vertices.length];
    const midX = (startV.x + endV.x) / 2;
    const midY = (startV.y + endV.y) / 2;

    // Push label outward from center
    const dx = midX - poly.center.x;
    const dy = midY - poly.center.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const pushDist = 0.04;
    const labelX = (midX + (dx / dist) * pushDist) * s;
    const labelY = (midY + (dy / dist) * pushDist) * s;

    if (player.eliminated) {
      ctx.fillStyle = colors.eliminatedText;
      ctx.globalAlpha = 0.5;
    } else if (player.sideIndex === mySideIndex) {
      ctx.fillStyle = colors.myPaddleGlow;
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = colors.scoreText;
      ctx.globalAlpha = 0.8;
    }

    // Player name
    const name = player.displayName.length > 8
      ? player.displayName.slice(0, 7) + "…"
      : player.displayName;
    ctx.fillText(name, labelX, labelY);

    // Goals conceded indicator
    if (!player.eliminated && state.eliminationThreshold > 1) {
      ctx.font = "9px sans-serif";
      ctx.fillStyle = colors.scoreSubtext;
      ctx.globalAlpha = 0.6;
      ctx.fillText(`${player.goalsConceded}/${state.eliminationThreshold}`, labelX, labelY + 14);
      ctx.font = "bold 11px sans-serif";
    }

    ctx.globalAlpha = 1;
  }

  // Countdown overlay
  if (state.phase === "countdown" && state.countdown > 0) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    ctx.fillRect(0, 0, s, s);

    const scale = 1 + Math.sin(Date.now() / 150) * 0.08;
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.scale(scale, scale);
    ctx.font = "bold 72px sans-serif";
    ctx.fillStyle = colors.countdown;
    ctx.shadowColor = colors.countdown;
    ctx.shadowBlur = 20;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(state.countdown), 0, 0);
    ctx.restore();
  }

  // Paused overlay
  if (state.phase === "paused") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    ctx.fillRect(0, 0, s, s);
  }
}
