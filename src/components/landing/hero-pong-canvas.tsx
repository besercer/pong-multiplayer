"use client";

import { useEffect, useRef } from "react";

const BALL_RADIUS = 6;
const PADDLE_WIDTH = 8;
const PADDLE_HEIGHT = 72;
const PADDLE_MARGIN = 24;
const BASE_BALL_SPEED = 3;
const FPS_CAP = 30;
const FRAME_INTERVAL = 1000 / FPS_CAP;
const TRAIL_LENGTH = 14;

// Canvas color constants (matching neon arcade design tokens)
const COLOR_CENTER_LINE = "rgba(255, 255, 255, 0.08)";
const COLOR_PADDLE_LEFT = "rgba(66, 220, 244, 0.95)"; // neon cyan
const COLOR_PADDLE_LEFT_GLOW = "rgba(66, 220, 244, 0.55)";
const COLOR_PADDLE_RIGHT = "rgba(240, 120, 245, 0.95)"; // neon pink
const COLOR_PADDLE_RIGHT_GLOW = "rgba(240, 120, 245, 0.55)";
const COLOR_BALL = "rgba(245, 250, 255, 0.98)";
const COLOR_BALL_GLOW = "rgba(66, 220, 244, 0.7)";
const COLOR_TRAIL = "66, 220, 244"; // rgb triplet, alpha applied per segment

export interface GameState {
  ballX: number;
  ballY: number;
  ballDx: number;
  ballDy: number;
  leftY: number;
  rightY: number;
}

/** Ball speed scales with field width so large heroes don't feel sluggish. */
function ballSpeedFor(w: number): number {
  return Math.max(BASE_BALL_SPEED, w / 240);
}

export function initState(w: number, h: number): GameState {
  const angle = (Math.random() - 0.5) * Math.PI * 0.5;
  const dir = Math.random() > 0.5 ? 1 : -1;
  const speed = ballSpeedFor(w);
  return {
    ballX: w / 2,
    ballY: h / 2,
    ballDx: Math.cos(angle) * speed * dir,
    ballDy: Math.sin(angle) * speed,
    leftY: h / 2,
    rightY: h / 2,
  };
}

/**
 * Advance the attract-mode simulation by one frame.
 * Returns the side that scored when the ball left the field, else null.
 */
export function tick(s: GameState, w: number, h: number): "left" | "right" | null {
  // Move ball
  s.ballX += s.ballDx;
  s.ballY += s.ballDy;

  // Bounce top/bottom
  if (s.ballY - BALL_RADIUS <= 0 || s.ballY + BALL_RADIUS >= h) {
    s.ballDy *= -1;
    s.ballY = Math.max(BALL_RADIUS, Math.min(h - BALL_RADIUS, s.ballY));
  }

  // AI paddles track ball with slight delay
  const aiSpeed = ballSpeedFor(w) * 0.85;
  const leftTarget = s.ballDx < 0 ? s.ballY : h / 2;
  const rightTarget = s.ballDx > 0 ? s.ballY : h / 2;
  s.leftY += Math.sign(leftTarget - s.leftY) * Math.min(aiSpeed, Math.abs(leftTarget - s.leftY));
  s.rightY += Math.sign(rightTarget - s.rightY) * Math.min(aiSpeed, Math.abs(rightTarget - s.rightY));

  // Clamp paddles
  const halfPaddle = PADDLE_HEIGHT / 2;
  s.leftY = Math.max(halfPaddle, Math.min(h - halfPaddle, s.leftY));
  s.rightY = Math.max(halfPaddle, Math.min(h - halfPaddle, s.rightY));

  // Left paddle collision
  if (
    s.ballX - BALL_RADIUS <= PADDLE_MARGIN + PADDLE_WIDTH &&
    s.ballX - BALL_RADIUS >= PADDLE_MARGIN &&
    s.ballY >= s.leftY - halfPaddle &&
    s.ballY <= s.leftY + halfPaddle
  ) {
    s.ballDx = Math.abs(s.ballDx);
    s.ballDy += (s.ballY - s.leftY) * 0.05;
  }

  // Right paddle collision
  if (
    s.ballX + BALL_RADIUS >= w - PADDLE_MARGIN - PADDLE_WIDTH &&
    s.ballX + BALL_RADIUS <= w - PADDLE_MARGIN &&
    s.ballY >= s.rightY - halfPaddle &&
    s.ballY <= s.rightY + halfPaddle
  ) {
    s.ballDx = -Math.abs(s.ballDx);
    s.ballDy += (s.ballY - s.rightY) * 0.05;
  }

  // Reset if ball goes offscreen — report who scored
  if (s.ballX < -20 || s.ballX > w + 20) {
    const scorer: "left" | "right" = s.ballX < -20 ? "right" : "left";
    const reset = initState(w, h);
    s.ballX = reset.ballX;
    s.ballY = reset.ballY;
    s.ballDx = reset.ballDx;
    s.ballDy = reset.ballDy;
    return scorer;
  }

  return null;
}

interface TrailPoint {
  x: number;
  y: number;
}

function draw(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  w: number,
  h: number,
  trail: TrailPoint[],
): void {
  // Clear
  ctx.clearRect(0, 0, w, h);

  // Center line
  ctx.setLineDash([8, 10]);
  ctx.strokeStyle = COLOR_CENTER_LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w / 2, h);
  ctx.stroke();
  ctx.setLineDash([]);

  // Center circle
  ctx.strokeStyle = COLOR_CENTER_LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.12, 0, Math.PI * 2);
  ctx.stroke();

  // Ball trail (oldest → newest, fading in)
  for (let i = 0; i < trail.length; i++) {
    const alpha = ((i + 1) / trail.length) * 0.3;
    const radius = BALL_RADIUS * (0.4 + (0.6 * (i + 1)) / trail.length);
    ctx.fillStyle = `rgba(${COLOR_TRAIL}, ${alpha})`;
    ctx.beginPath();
    ctx.arc(trail[i].x, trail[i].y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Paddles — left cyan, right pink (the game's player colors)
  ctx.fillStyle = COLOR_PADDLE_LEFT;
  ctx.shadowColor = COLOR_PADDLE_LEFT_GLOW;
  ctx.shadowBlur = 14;
  ctx.fillRect(PADDLE_MARGIN, s.leftY - PADDLE_HEIGHT / 2, PADDLE_WIDTH, PADDLE_HEIGHT);

  ctx.fillStyle = COLOR_PADDLE_RIGHT;
  ctx.shadowColor = COLOR_PADDLE_RIGHT_GLOW;
  ctx.fillRect(w - PADDLE_MARGIN - PADDLE_WIDTH, s.rightY - PADDLE_HEIGHT / 2, PADDLE_WIDTH, PADDLE_HEIGHT);

  // Ball (white-hot core, cyan glow)
  ctx.shadowColor = COLOR_BALL_GLOW;
  ctx.shadowBlur = 18;
  ctx.fillStyle = COLOR_BALL;
  ctx.beginPath();
  ctx.arc(s.ballX, s.ballY, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();

  // Reset shadow
  ctx.shadowBlur = 0;
}

function drawStaticFrame(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const s = {
    ballX: w / 2,
    ballY: h / 2,
    ballDx: 0,
    ballDy: 0,
    leftY: h / 2,
    rightY: h / 2,
  };
  draw(ctx, s, w, h, []);
}

interface HeroPongCanvasProps {
  /** Extra classes on the canvas element (positioning comes from the parent). */
  className?: string;
  /** Fired when the attract-mode rally ends — side is who scored. */
  onScore?: (side: "left" | "right") => void;
}

export function HeroPongCanvas({ className, onScore }: HeroPongCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onScoreRef = useRef(onScore);
  useEffect(() => {
    onScoreRef.current = onScore;
  }, [onScore]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio, 2);

    function resize() {
      if (!canvas || !ctx) return;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
    }

    resize();
    const rect = canvas.getBoundingClientRect();

    // Respect reduced motion: show static frame, skip animation
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      drawStaticFrame(ctx, rect.width, rect.height);
      return;
    }

    let animId = 0;
    let lastTime = 0;
    let visible = true;

    const state = initState(rect.width, rect.height);
    const trail: TrailPoint[] = [];

    function onVisibility() {
      visible = document.visibilityState === "visible";
      if (visible) lastTime = 0;
    }
    document.addEventListener("visibilitychange", onVisibility);

    function loop(time: number) {
      animId = requestAnimationFrame(loop);
      if (!visible) return;

      if (lastTime === 0) {
        lastTime = time;
        return;
      }

      const delta = time - lastTime;
      if (delta < FRAME_INTERVAL) return;
      lastTime = time - (delta % FRAME_INTERVAL);

      if (!canvas || !ctx) return;
      const loopRect = canvas.getBoundingClientRect();

      const scorer = tick(state, loopRect.width, loopRect.height);
      if (scorer) {
        trail.length = 0; // ball teleported to center — cut the trail
        onScoreRef.current?.(scorer);
      } else {
        trail.push({ x: state.ballX, y: state.ballY });
        if (trail.length > TRAIL_LENGTH) trail.shift();
      }

      draw(ctx, state, loopRect.width, loopRect.height, trail);
    }

    animId = requestAnimationFrame(loop);

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    return () => {
      cancelAnimationFrame(animId);
      document.removeEventListener("visibilitychange", onVisibility);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`block h-full w-full ${className ?? ""}`}
      aria-hidden="true"
    />
  );
}
