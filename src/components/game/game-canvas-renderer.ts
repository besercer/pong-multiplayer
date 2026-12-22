// ─── Game Canvas Renderer ────────────────────────────────────
// Pure render function for the rectangular pong canvas.
// No React dependencies — operates on CanvasRenderingContext2D.

import type { GameState, MapTheme, PlayerSide, PlayerSlot, TeamVariant } from "@/types/game";
import type { GameThemeColors as GameColors } from "@/lib/theme-colors";
import {
  BALL_RADIUS,
  BALL_INITIAL_SPEED,
  BALL_MAX_SPEED,
  PADDLE_WIDTH,
  LEFT_PADDLE_X,
  RIGHT_PADDLE_X,
  LEFT_BACK_X,
  LEFT_FRONT_X,
  RIGHT_FRONT_X,
  RIGHT_BACK_X,
} from "@/server/game/constants";
import {
  renderThemeBackground,
  renderThemeNet,
  renderThemeBallEffect,
  renderThemePaddleEffect,
} from "./theme-renderers";
import {
  renderPowerUps,
  renderShields,
} from "./powerup-renderer";
import type { TrailState, ScoringEffectState } from "./canvas-effects";
import { updateTrail, renderTrail, createTrailState } from "./canvas-effects";

export function renderGameCanvas(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  w: number,
  h: number,
  colors: GameColors,
  highlightSlot?: PlayerSlot | PlayerSide | null,
  teamVariant?: TeamVariant,
  paddleColors?: Record<string, string>,
  mapTheme: MapTheme = "classic",
  reducedMotion = false,
  ballTrail?: TrailState,
  extraBallTrails?: Map<number, TrailState>,
  scoringEffects?: ScoringEffectState,
  squashFrames = 0,
  paddleFlashSide?: string | null,
): void {
  const now = Date.now();

  // Clear
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, w, h);

  // Theme-specific background details (court lines, rink markings, grid)
  renderThemeBackground(ctx, mapTheme, w, h, colors);

  // Net: use theme-specific net or fall back to default dashed line
  const themeHandledNet = renderThemeNet(ctx, mapTheme, w, h, colors);
  if (!themeHandledNet) {
    ctx.strokeStyle = colors.net;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Scoring effects: detect score change (Story #83)
  if (scoringEffects) {
    if (
      state.score.left !== scoringEffects.prevScoreLeft ||
      state.score.right !== scoringEffects.prevScoreRight
    ) {
      scoringEffects.flashStartTime = now;
      scoringEffects.scoredSide =
        state.score.left !== scoringEffects.prevScoreLeft ? "left" : "right";
      scoringEffects.prevScoreLeft = state.score.left;
      scoringEffects.prevScoreRight = state.score.right;
    }
  }

  // Score with scale animation
  const scoreBaseFontSize = Math.round(h * 0.1);
  const scoreAnimElapsed = scoringEffects ? now - scoringEffects.flashStartTime : 999;
  const scoreAnimDuration = 300;
  const scoreAnimActive = scoreAnimElapsed < scoreAnimDuration && !reducedMotion;

  // Left score
  {
    const isScaled = scoreAnimActive && scoringEffects?.scoredSide === "left";
    const t = isScaled ? scoreAnimElapsed / scoreAnimDuration : 1;
    const scale = isScaled ? 1.5 - 0.5 * t : 1.0;
    const alpha = isScaled ? 0.3 + 0.4 * (1 - t) : 0.3;
    ctx.save();
    ctx.translate(w * 0.25, h * 0.05 + scoreBaseFontSize / 2);
    ctx.scale(scale, scale);
    ctx.fillStyle = colors.score;
    ctx.font = `bold ${scoreBaseFontSize}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.globalAlpha = alpha;
    if (isScaled) {
      ctx.shadowColor = colors.score;
      ctx.shadowBlur = 12;
    }
    ctx.fillText(String(state.score.left), 0, 0);
    ctx.restore();
  }

  // Right score
  {
    const isScaled = scoreAnimActive && scoringEffects?.scoredSide === "right";
    const t = isScaled ? scoreAnimElapsed / scoreAnimDuration : 1;
    const scale = isScaled ? 1.5 - 0.5 * t : 1.0;
    const alpha = isScaled ? 0.3 + 0.4 * (1 - t) : 0.3;
    ctx.save();
    ctx.translate(w * 0.75, h * 0.05 + scoreBaseFontSize / 2);
    ctx.scale(scale, scale);
    ctx.fillStyle = colors.score;
    ctx.font = `bold ${scoreBaseFontSize}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.globalAlpha = alpha;
    if (isScaled) {
      ctx.shadowColor = colors.score;
      ctx.shadowBlur = 12;
    }
    ctx.fillText(String(state.score.right), 0, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // Paddles
  ctx.fillStyle = colors.paddle;
  const paddleW = PADDLE_WIDTH * w;

  // Pulsing glow for highlighted paddle (intro)
  const glowAlpha = highlightSlot ? 0.4 + 0.6 * Math.abs(Math.sin(Date.now() / 300)) : 0;

  // Neon glow pulse (~2s cycle, ±20% intensity)
  const glowPulse = reducedMotion ? 1.0 : 0.8 + 0.2 * Math.sin(Date.now() / 1000 * Math.PI);

  function drawPaddle(px: number, py: number, pw: number, pH: number, isHighlighted: boolean, color?: string, slotOrSide?: string): void {
    if (isHighlighted) {
      ctx.save();
      ctx.shadowColor = colors.score;
      ctx.shadowBlur = 20;
      ctx.globalAlpha = glowAlpha;
      ctx.fillStyle = colors.score;
      ctx.fillRect(px, py, pw, pH);
      ctx.restore();
    }

    // Neon glow outline in paddle color (Story #85)
    const paddleColor = color ?? colors.paddle;
    ctx.save();
    ctx.shadowColor = paddleColor;
    ctx.shadowBlur = 10 * glowPulse;
    ctx.fillStyle = paddleColor;
    ctx.fillRect(px, py, pw, pH);
    ctx.restore();

    renderThemePaddleEffect(ctx, mapTheme, px, py, pw, pH, colors);

    // Paddle flash: white overlay on hit
    if (paddleFlashSide && slotOrSide && (paddleFlashSide === slotOrSide || paddleFlashSide === (slotOrSide.startsWith("left") ? "left" : "right"))) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(px, py, pw, pH);
      ctx.restore();
    }
  }

  if (state.paddles2v2) {
    // 2v2 mode: render 4 paddles
    const p = state.paddles2v2;
    const isSplitZone = teamVariant === "split-zone";
    const slotEntries: Array<{ x: number; paddle: { y: number; height: number }; slotName: string }> = isSplitZone
      ? [
          // Split-zone: both paddles at same X, stacked vertically
          { x: LEFT_PADDLE_X, paddle: p.leftBack, slotName: "leftBack" },
          { x: LEFT_PADDLE_X, paddle: p.leftFront, slotName: "leftFront" },
          { x: RIGHT_PADDLE_X, paddle: p.rightFront, slotName: "rightFront" },
          { x: RIGHT_PADDLE_X, paddle: p.rightBack, slotName: "rightBack" },
        ]
      : [
          // Full-range: separate X positions
          { x: LEFT_BACK_X, paddle: p.leftBack, slotName: "leftBack" },
          { x: LEFT_FRONT_X, paddle: p.leftFront, slotName: "leftFront" },
          { x: RIGHT_FRONT_X, paddle: p.rightFront, slotName: "rightFront" },
          { x: RIGHT_BACK_X, paddle: p.rightBack, slotName: "rightBack" },
        ];
    for (const { x, paddle, slotName } of slotEntries) {
      const pH = paddle.height * h;
      const isHL = highlightSlot === slotName || (highlightSlot === "left" && slotName.startsWith("left")) || (highlightSlot === "right" && slotName.startsWith("right"));
      drawPaddle(x * w - paddleW / 2, paddle.y * h - pH / 2, paddleW, pH, isHL, paddleColors?.[slotName], slotName);
    }
  } else {
    // 1v1 / AI mode: render 2 paddles
    const leftPaddleH = state.paddles.left.height * h;
    const rightPaddleH = state.paddles.right.height * h;

    drawPaddle(
      LEFT_PADDLE_X * w - paddleW / 2,
      state.paddles.left.y * h - leftPaddleH / 2,
      paddleW,
      leftPaddleH,
      highlightSlot === "left",
      paddleColors?.["left"],
      "left",
    );

    drawPaddle(
      RIGHT_PADDLE_X * w - paddleW / 2,
      state.paddles.right.y * h - rightPaddleH / 2,
      paddleW,
      rightPaddleH,
      highlightSlot === "right",
      paddleColors?.["right"],
      "right",
    );
  }

  // Power-ups on field
  if (state.powerUps && state.powerUps.length > 0) {
    renderPowerUps(ctx, state.powerUps, w, h, now);
  }

  // Shield indicators
  if (state.shields && state.shields.length > 0) {
    renderShields(ctx, state.shields, w, h, now);
  }

  // Ball trail (ghost positions) — update + render before main ball
  if (ballTrail && !reducedMotion) {
    updateTrail(ballTrail, state.ball.x, state.ball.y);
    renderTrail(ctx, ballTrail, w, h, BALL_RADIUS, colors.ball, state.ball.speed);
  }

  // Ball: squash/stretch + theme effects + default ball
  const bSpeedFrac = Math.min(1, Math.max(0, (state.ball.speed - BALL_INITIAL_SPEED) / (BALL_MAX_SPEED - BALL_INITIAL_SPEED)));
  const bx = state.ball.x * w;
  const by = state.ball.y * h;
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

  const ballReplaced = renderThemeBallEffect(
    ctx, mapTheme, w, h,
    state.ball.x, state.ball.y, BALL_RADIUS,
    colors,
  );
  if (!ballReplaced) {
    ctx.fillStyle = colors.ball;
    ctx.beginPath();
    ctx.arc(bx, by, BALL_RADIUS * w, 0, Math.PI * 2);
    ctx.fill();
  }

  if (applyTransform) {
    ctx.restore();
  }

  // Extra balls (multi-ball power-up)
  if (state.extraBalls) {
    for (let ebIdx = 0; ebIdx < state.extraBalls.length; ebIdx++) {
      const eb = state.extraBalls[ebIdx];

      // Extra ball trail
      if (extraBallTrails && !reducedMotion) {
        let ebTrail = extraBallTrails.get(ebIdx);
        if (!ebTrail) {
          ebTrail = createTrailState();
          extraBallTrails.set(ebIdx, ebTrail);
        }
        updateTrail(ebTrail, eb.x, eb.y);
        renderTrail(ctx, ebTrail, w, h, BALL_RADIUS, colors.ball, eb.speed ?? state.ball.speed);
      }

      ctx.save();
      ctx.globalAlpha = 0.8;
      const ebReplaced = renderThemeBallEffect(
        ctx, mapTheme, w, h,
        eb.x, eb.y, BALL_RADIUS,
        colors,
      );
      if (!ebReplaced) {
        ctx.fillStyle = colors.ball;
        ctx.beginPath();
        ctx.arc(eb.x * w, eb.y * h, BALL_RADIUS * w, 0, Math.PI * 2);
        ctx.fill();
      }
      // Distinguishing ring for extra balls
      ctx.strokeStyle = "#06b6d4";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(eb.x * w, eb.y * h, BALL_RADIUS * w + 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Side-specific goal flash (AC2, Story #146): red edge flash on scored side, 200ms
  if (scoringEffects && !reducedMotion) {
    const flashElapsed = now - scoringEffects.flashStartTime;
    const flashDuration = 200;
    if (flashElapsed < flashDuration) {
      const flashT = flashElapsed / flashDuration;
      const flashAlpha = 0.35 * (1 - flashT);
      const flashW = w * 0.15; // edge band width
      ctx.save();
      ctx.globalAlpha = flashAlpha;
      ctx.fillStyle = "#ff2222";
      if (scoringEffects.scoredSide === "left") {
        ctx.fillRect(0, 0, flashW, h);
      } else {
        ctx.fillRect(w - flashW, 0, flashW, h);
      }
      ctx.restore();
    }
  }

  // Countdown overlay with zoom-in + glow animation (Story #84)
  if (state.phase === "countdown" && state.countdown > 0) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    ctx.fillRect(0, 0, w, h);

    const animPhase = (now % 1000) / 1000;
    const scale = reducedMotion ? 1.0 : 1.0 + 1.0 * Math.pow(1 - animPhase, 3);
    const glowSize = reducedMotion ? 6 : 6 + 14 * Math.pow(1 - animPhase, 2);
    const alpha = Math.min(1.0, 0.5 + animPhase * 0.5);

    const text = state.countdown > 0 ? String(state.countdown) : "GO!";
    const isGo = state.countdown <= 0;
    const textColor = isGo ? "#22c55e" : colors.score;
    const baseFontSize = Math.round(h * 0.25);

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.shadowColor = textColor;
    ctx.shadowBlur = glowSize;
    ctx.fillStyle = textColor;
    ctx.font = `bold ${baseFontSize}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  // Game over overlay
  if (state.phase === "finished") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = colors.score;
    ctx.font = `bold ${Math.round(h * 0.08)}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("GAME OVER", w / 2, h / 2);
  }

  // Paused overlay
  if (state.phase === "paused") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.fillRect(0, 0, w, h);
  }
}
