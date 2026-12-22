import type { MapTheme } from "@/types/game";
import type { GameThemeColors as GameColors } from "@/lib/theme-colors";

// ─── Classic / Neon Arcade Theme ─────────────────────────────

function renderClassicBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Tron-style grid lines
  const gridSpacing = w * 0.1;
  ctx.strokeStyle = "rgba(0, 220, 255, 0.04)";
  ctx.lineWidth = 1;

  // Vertical grid lines
  for (let x = gridSpacing; x < w; x += gridSpacing) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  // Horizontal grid lines
  for (let y = gridSpacing; y < h; y += gridSpacing) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

function renderClassicNet(ctx: CanvasRenderingContext2D, w: number, h: number, colors: GameColors): void {
  const cx = w / 2;

  // Neon cyan dashed center line with glow
  ctx.save();
  ctx.strokeStyle = colors.net;
  ctx.shadowColor = colors.net;
  ctx.shadowBlur = 8;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, h);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function renderClassicBallEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ballX: number,
  ballY: number,
  radius: number,
  colors: GameColors,
): void {
  const bx = ballX * w;
  const by = ballY * h;
  const br = radius * w;

  // Cyan glow around ball
  ctx.save();
  ctx.shadowColor = colors.ball;
  ctx.shadowBlur = 10;
  ctx.fillStyle = colors.ball;
  ctx.beginPath();
  ctx.arc(bx, by, br, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ─── Tennis Theme ─────────────────────────────────────────────

function renderTennisBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 2;

  // Outer boundary
  const margin = w * 0.02;
  ctx.strokeRect(margin, margin, w - margin * 2, h - margin * 2);

  // Service boxes (left and right)
  const serviceW = w * 0.22;

  // Left service area
  ctx.beginPath();
  ctx.moveTo(margin + serviceW, margin);
  ctx.lineTo(margin + serviceW, h - margin);
  ctx.stroke();

  // Right service area
  ctx.beginPath();
  ctx.moveTo(w - margin - serviceW, margin);
  ctx.lineTo(w - margin - serviceW, h - margin);
  ctx.stroke();

  // Horizontal center line in service boxes
  ctx.beginPath();
  ctx.moveTo(margin, h / 2);
  ctx.lineTo(margin + serviceW, h / 2);
  ctx.moveTo(w - margin - serviceW, h / 2);
  ctx.lineTo(w - margin, h / 2);
  ctx.stroke();
}

function renderTennisNet(ctx: CanvasRenderingContext2D, w: number, h: number, colors: GameColors): void {
  const cx = w / 2;

  // Net post indicators (top and bottom)
  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.fillRect(cx - 3, 0, 6, 6);
  ctx.fillRect(cx - 3, h - 6, 6, 6);

  // Mesh net: vertical line + horizontal crossbars
  ctx.strokeStyle = colors.net;
  ctx.lineWidth = 2;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, h);
  ctx.stroke();

  // Horizontal mesh lines
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.3;
  const meshSpacing = h * 0.04;
  for (let y = meshSpacing; y < h; y += meshSpacing) {
    ctx.beginPath();
    ctx.moveTo(cx - 4, y);
    ctx.lineTo(cx + 4, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function renderTennisBallEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ballX: number,
  ballY: number,
  radius: number,
): void {
  // Shadow below the ball
  ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
  ctx.beginPath();
  ctx.ellipse(ballX * w + radius * w * 0.3, ballY * h + radius * w * 1.5, radius * w * 0.9, radius * w * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
}

// ─── Table Tennis Theme ───────────────────────────────────────

function renderTableTennisBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // White boundary lines (table edges)
  ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
  ctx.lineWidth = 3;
  const m = w * 0.01;
  ctx.strokeRect(m, m, w - m * 2, h - m * 2);

  // Center line (horizontal, divides service areas for each side)
  ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(m, h / 2);
  ctx.lineTo(w - m, h / 2);
  ctx.stroke();
}

function renderTableTennisNet(ctx: CanvasRenderingContext2D, w: number, h: number, colors: GameColors): void {
  const cx = w / 2;

  // Thick net line (table tennis net is more prominent)
  ctx.strokeStyle = colors.net;
  ctx.lineWidth = 4;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, h);
  ctx.stroke();

  // Net clamp indicators (top and bottom posts)
  ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
  ctx.fillRect(cx - 5, -1, 10, 8);
  ctx.fillRect(cx - 5, h - 7, 10, 8);

  // Subtle net texture (horizontal lines across the net width)
  ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
  ctx.lineWidth = 1;
  const meshH = h * 0.03;
  for (let y = meshH; y < h; y += meshH) {
    ctx.beginPath();
    ctx.moveTo(cx - 6, y);
    ctx.lineTo(cx + 6, y);
    ctx.stroke();
  }
}

// ─── Hockey Theme ─────────────────────────────────────────────

function renderHockeyBackground(ctx: CanvasRenderingContext2D, w: number, h: number, colors: GameColors): void {
  // Ice texture: subtle gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(255, 255, 255, 0.05)");
  grad.addColorStop(0.5, "rgba(255, 255, 255, 0)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0.05)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Board edges (top and bottom)
  ctx.fillStyle = "rgba(100, 80, 60, 0.5)";
  const boardH = h * 0.015;
  ctx.fillRect(0, 0, w, boardH);
  ctx.fillRect(0, h - boardH, w, boardH);

  // Center red line (solid, thick)
  ctx.strokeStyle = colors.net;
  ctx.lineWidth = 4;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w / 2, h);
  ctx.stroke();

  // Center circle
  ctx.strokeStyle = colors.net;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, h * 0.15, 0, Math.PI * 2);
  ctx.stroke();

  // Center dot
  ctx.fillStyle = colors.net;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 4, 0, Math.PI * 2);
  ctx.fill();

  // Blue lines (1/3 and 2/3)
  ctx.strokeStyle = "#1a4a7a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w / 3, 0);
  ctx.lineTo(w / 3, h);
  ctx.moveTo((w * 2) / 3, 0);
  ctx.lineTo((w * 2) / 3, h);
  ctx.stroke();

  // Face-off dots (4 positions)
  ctx.fillStyle = colors.net;
  const dotPositions = [
    [w * 0.2, h * 0.3],
    [w * 0.2, h * 0.7],
    [w * 0.8, h * 0.3],
    [w * 0.8, h * 0.7],
  ];
  for (const [x, y] of dotPositions) {
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Face-off circles
    ctx.strokeStyle = colors.net;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, h * 0.08, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Goal creases (semicircles at left and right)
  ctx.strokeStyle = "#1a4a7a";
  ctx.lineWidth = 2;
  ctx.fillStyle = "rgba(26, 74, 122, 0.1)";

  // Left crease
  ctx.beginPath();
  ctx.arc(0, h / 2, h * 0.12, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.stroke();

  // Right crease
  ctx.beginPath();
  ctx.arc(w, h / 2, h * 0.12, Math.PI / 2, -Math.PI / 2);
  ctx.fill();
  ctx.stroke();
}

// ─── Playground Theme ─────────────────────────────────────────

function renderPlaygroundBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Boundary lines (chunky, colorful)
  ctx.strokeStyle = "rgba(231, 76, 60, 0.3)";
  ctx.lineWidth = 4;
  const m = w * 0.015;
  ctx.strokeRect(m, m, w - m * 2, h - m * 2);

  // Horizontal half-court dashes
  ctx.strokeStyle = "rgba(39, 174, 96, 0.25)";
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 6]);
  ctx.beginPath();
  ctx.moveTo(m, h / 2);
  ctx.lineTo(w / 2 - 10, h / 2);
  ctx.moveTo(w / 2 + 10, h / 2);
  ctx.lineTo(w - m, h / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Corner circles (playful decoration)
  ctx.strokeStyle = "rgba(142, 68, 173, 0.2)";
  ctx.lineWidth = 2;
  const cornerR = w * 0.04;
  ctx.beginPath();
  ctx.arc(m, m, cornerR, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - m, m, cornerR, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - m, h - m, cornerR, Math.PI, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(m, h - m, cornerR, Math.PI * 1.5, Math.PI * 2);
  ctx.stroke();
}

function renderPlaygroundNet(ctx: CanvasRenderingContext2D, w: number, h: number, colors: GameColors): void {
  const cx = w / 2;

  // Fence-style net: cross-hatch pattern
  ctx.strokeStyle = colors.net;
  ctx.lineWidth = 2;

  // Main vertical line
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, h);
  ctx.stroke();

  // Cross-hatch diagonals
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.35;
  const spacing = h * 0.05;
  for (let y = 0; y < h; y += spacing) {
    ctx.beginPath();
    ctx.moveTo(cx - 6, y);
    ctx.lineTo(cx + 6, y + spacing);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 6, y);
    ctx.lineTo(cx - 6, y + spacing);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function renderPlaygroundBallEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  _h: number,
  ballX: number,
  ballY: number,
  radius: number,
  colors: GameColors,
): void {
  // Outline ring around ball for "bouncy" look
  ctx.strokeStyle = colors.score;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ballX * w, ballY * _h, radius * w + 2, 0, Math.PI * 2);
  ctx.stroke();
}

// ─── Party Theme ──────────────────────────────────────────────

function renderPartyBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Subtle grid lines for disco floor effect
  ctx.strokeStyle = "rgba(255, 110, 199, 0.08)";
  ctx.lineWidth = 1;
  const gridSize = w * 0.05;
  for (let x = gridSize; x < w; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = gridSize; y < h; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

function renderPartyNet(ctx: CanvasRenderingContext2D, w: number, h: number, colors: GameColors): void {
  const cx = w / 2;
  const time = Date.now();

  // Pulsing neon center line
  const pulse = 0.5 + 0.5 * Math.sin(time / 400);
  ctx.strokeStyle = colors.net;
  ctx.lineWidth = 2 + pulse * 2;
  ctx.globalAlpha = 0.6 + pulse * 0.4;
  ctx.shadowColor = colors.net;
  ctx.shadowBlur = 8 + pulse * 8;
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, h);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function renderPartyBallEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ballX: number,
  ballY: number,
  radius: number,
  colors: GameColors,
): void {
  const bx = ballX * w;
  const by = ballY * h;
  const br = radius * w;

  // Trail is now handled by the unified ball trail system (Story #82)
  // Party ball: neon glow
  ctx.shadowColor = colors.ball;
  ctx.shadowBlur = 12;
  ctx.fillStyle = colors.ball;
  ctx.beginPath();
  ctx.arc(bx, by, br, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function renderPartyPaddleEffect(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  pw: number,
  pH: number,
  colors: GameColors,
): void {
  // Neon glow outline around paddle
  ctx.save();
  ctx.shadowColor = colors.paddle;
  ctx.shadowBlur = 10;
  ctx.strokeStyle = colors.paddle;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px - 1, py - 1, pw + 2, pH + 2);
  ctx.restore();
}

// ─── Public API ───────────────────────────────────────────────

/** Draw theme-specific background details (after base bg fill). */
export function renderThemeBackground(
  ctx: CanvasRenderingContext2D,
  theme: MapTheme,
  w: number,
  h: number,
  colors: GameColors,
): void {
  switch (theme) {
    case "classic":
      renderClassicBackground(ctx, w, h);
      break;
    case "tennis":
      renderTennisBackground(ctx, w, h);
      break;
    case "table-tennis":
      renderTableTennisBackground(ctx, w, h);
      break;
    case "hockey":
      renderHockeyBackground(ctx, w, h, colors);
      break;
    case "playground":
      renderPlaygroundBackground(ctx, w, h);
      break;
    case "party":
      renderPartyBackground(ctx, w, h);
      break;
    case "space":
      renderSpaceBackground(ctx, w, h);
      break;
  }
}

// ─── Space Theme (PONG-32) ───────────────────────────────────

// Deterministic starfield — seeded LCG so stars stay put across frames
// without allocating per frame.
const SPACE_STARS: Array<{ x: number; y: number; size: number; phase: number }> = (() => {
  let seed = 42;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  return Array.from({ length: 90 }, () => ({
    x: next(),
    y: next(),
    size: 0.6 + next() * 1.4,
    phase: next() * Math.PI * 2,
  }));
})();

function renderSpaceBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Nebula glows
  const nebula1 = ctx.createRadialGradient(w * 0.25, h * 0.3, 0, w * 0.25, h * 0.3, w * 0.35);
  nebula1.addColorStop(0, "rgba(99, 102, 241, 0.10)");
  nebula1.addColorStop(1, "rgba(99, 102, 241, 0)");
  ctx.fillStyle = nebula1;
  ctx.fillRect(0, 0, w, h);

  const nebula2 = ctx.createRadialGradient(w * 0.75, h * 0.7, 0, w * 0.75, h * 0.7, w * 0.3);
  nebula2.addColorStop(0, "rgba(217, 70, 239, 0.07)");
  nebula2.addColorStop(1, "rgba(217, 70, 239, 0)");
  ctx.fillStyle = nebula2;
  ctx.fillRect(0, 0, w, h);

  // Twinkling stars
  const time = Date.now() / 1000;
  for (const star of SPACE_STARS) {
    const twinkle = 0.5 + 0.5 * Math.sin(time * 1.5 + star.phase);
    ctx.globalAlpha = 0.25 + twinkle * 0.55;
    ctx.fillStyle = star.size > 1.6 ? "#e0e7ff" : "#c7d2fe";
    ctx.beginPath();
    ctx.arc(star.x * w, star.y * h, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function renderSpaceNet(ctx: CanvasRenderingContext2D, w: number, h: number, colors: GameColors): void {
  const cx = w / 2;
  // Soft indigo beam
  ctx.strokeStyle = colors.net;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.5;
  ctx.shadowColor = colors.net;
  ctx.shadowBlur = 10;
  ctx.setLineDash([h * 0.03, h * 0.03]);
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, h);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function renderSpaceBallEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ballX: number,
  ballY: number,
  radius: number,
  colors: GameColors,
): boolean {
  const bx = ballX * w;
  const by = ballY * h;

  // Comet glow
  const glow = ctx.createRadialGradient(bx, by, 0, bx, by, radius * 4);
  glow.addColorStop(0, "rgba(255, 209, 102, 0.5)");
  glow.addColorStop(1, "rgba(255, 209, 102, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(bx, by, radius * 4, 0, Math.PI * 2);
  ctx.fill();

  // Core
  ctx.fillStyle = colors.ball;
  ctx.shadowColor = colors.ball;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(bx, by, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  return true;
}

/**
 * Draw theme-specific net. Returns true if it replaces the default net,
 * false if the default dashed net should still be drawn.
 */
export function renderThemeNet(
  ctx: CanvasRenderingContext2D,
  theme: MapTheme,
  w: number,
  h: number,
  colors: GameColors,
): boolean {
  switch (theme) {
    case "classic":
      renderClassicNet(ctx, w, h, colors);
      return true;
    case "tennis":
      renderTennisNet(ctx, w, h, colors);
      return true;
    case "table-tennis":
      renderTableTennisNet(ctx, w, h, colors);
      return true;
    case "hockey":
      // Hockey draws its own center line in background
      return true;
    case "playground":
      renderPlaygroundNet(ctx, w, h, colors);
      return true;
    case "party":
      renderPartyNet(ctx, w, h, colors);
      return true;
    case "space":
      renderSpaceNet(ctx, w, h, colors);
      return true;
    default:
      return false;
  }
}

/** Draw theme-specific ball effects (before or instead of default ball). Returns true if it replaces default ball rendering. */
export function renderThemeBallEffect(
  ctx: CanvasRenderingContext2D,
  theme: MapTheme,
  w: number,
  h: number,
  ballX: number,
  ballY: number,
  radius: number,
  colors: GameColors,
): boolean {
  switch (theme) {
    case "classic":
      renderClassicBallEffect(ctx, w, h, ballX, ballY, radius, colors);
      return true; // classic renders its own glowing ball
    case "tennis":
      renderTennisBallEffect(ctx, w, h, ballX, ballY, radius);
      return false; // still draw default ball on top
    case "playground":
      renderPlaygroundBallEffect(ctx, w, h, ballX, ballY, radius, colors);
      return false;
    case "party":
      renderPartyBallEffect(ctx, w, h, ballX, ballY, radius, colors);
      return true; // party renders its own glowing ball
    case "space":
      return renderSpaceBallEffect(ctx, w, h, ballX, ballY, radius, colors);
    default:
      return false;
  }
}

/** Draw theme-specific paddle overlay effect. Called after each paddle is drawn. */
export function renderThemePaddleEffect(
  ctx: CanvasRenderingContext2D,
  theme: MapTheme,
  px: number,
  py: number,
  pw: number,
  pH: number,
  colors: GameColors,
): void {
  if (theme === "party") {
    renderPartyPaddleEffect(ctx, px, py, pw, pH, colors);
  }
}
