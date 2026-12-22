"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import type { GameState, MapTheme, Paddles2v2, PlayerSide, PlayerSlot, TeamVariant } from "@/types/game";
import { BALL_MAX_SPEED } from "@/server/game/constants";
import type { ParticlePool } from "./particle-system";
import { createShakeSystem } from "./screen-shake";
import { getThemeCSSVars, type GameThemeColors as GameColors } from "@/lib/theme-colors";
import {
  getSpeedFraction,
  getSpeedColor,
  getGameColors,
  createTrailState,
  createScoringEffectState,
  type TrailState,
  type ScoringEffectState,
} from "./canvas-effects";
import { renderGameCanvas } from "./game-canvas-renderer";

// ─── Types ───────────────────────────────────────────────────

interface GameCanvasProps {
  gameState: GameState;
  width?: number;
  height?: number;
  localPaddleY?: number | null;
  localPaddleSide?: PlayerSide | null;
  localPaddleSlot?: PlayerSlot | null;
  mapTheme?: MapTheme;
  teamVariant?: TeamVariant;
  highlightSlot?: PlayerSlot | PlayerSide | null;
  paddleColors?: Record<string, string>;
  particlePool?: ParticlePool | null;
}

// ─── Component ───────────────────────────────────────────────

export function GameCanvas({
  gameState,
  width = 800,
  height = 500,
  localPaddleY = null,
  localPaddleSide = null,
  localPaddleSlot = null,
  mapTheme = "classic",
  teamVariant,
  highlightSlot,
  paddleColors,
  particlePool = null,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colorsRef = useRef<GameColors | null>(null);
  const lastThemeRef = useRef<MapTheme>(mapTheme);
  const stateRef = useRef(gameState);
  const highlightSlotRef = useRef(highlightSlot);
  const teamVariantRef = useRef(teamVariant);
  const paddleColorsRef = useRef(paddleColors);
  const localPaddleRef = useRef<{ y: number | null; side: PlayerSide | null; slot: PlayerSlot | null }>({
    y: localPaddleY,
    side: localPaddleSide,
    slot: localPaddleSlot,
  });
  const reducedMotionRef = useRef(false);
  const ballTrailRef = useRef<TrailState>(createTrailState());
  const extraBallTrailsRef = useRef<Map<number, TrailState>>(new Map());
  const particlePoolRef = useRef(particlePool);
  const scoringEffectsRef = useRef<ScoringEffectState>(createScoringEffectState());
  const shakeSystem = useMemo(() => createShakeSystem(), []);
  const prevRalliesRef = useRef(gameState.rallies ?? 0);
  const prevScoreRef = useRef({ left: gameState.score.left, right: gameState.score.right });
  const hitFreezeRef = useRef<{ framesLeft: number; ballX: number; ballY: number } | null>(null);
  const prevRalliesDrawRef = useRef(gameState.rallies ?? 0);
  const paddleFlashRef = useRef<{ side: string; framesLeft: number } | null>(null);
  const squashFramesRef = useRef(0);

  useEffect(() => {
    stateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    localPaddleRef.current = { y: localPaddleY, side: localPaddleSide, slot: localPaddleSlot };
  }, [localPaddleY, localPaddleSide, localPaddleSlot]);

  useEffect(() => {
    highlightSlotRef.current = highlightSlot;
  }, [highlightSlot]);

  useEffect(() => {
    teamVariantRef.current = teamVariant;
  }, [teamVariant]);

  useEffect(() => {
    paddleColorsRef.current = paddleColors;
  }, [paddleColors]);

  useEffect(() => {
    particlePoolRef.current = particlePool;
  }, [particlePool]);

  // Detect prefers-reduced-motion
  useEffect(() => {
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mql.matches;
    function onChange(e: MediaQueryListEvent) {
      reducedMotionRef.current = e.matches;
    }
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  // Screen shake: trigger on goal or fast paddle hit
  useEffect(() => {
    if (reducedMotionRef.current) return;

    const prevScore = prevScoreRef.current;
    const scored =
      gameState.score.left !== prevScore.left ||
      gameState.score.right !== prevScore.right;
    if (scored) {
      shakeSystem.trigger(0.8, 150);
      prevScoreRef.current = { left: gameState.score.left, right: gameState.score.right };
      return;
    }

    const currentRallies = gameState.rallies ?? 0;
    if (currentRallies > prevRalliesRef.current) {
      const speedFraction = gameState.ball.speed / BALL_MAX_SPEED;
      if (speedFraction > 0.7) {
        shakeSystem.trigger(speedFraction - 0.5, 80);
      }
    }
    prevRalliesRef.current = currentRallies;
  }, [gameState.score.left, gameState.score.right, gameState.rallies, gameState.ball.speed, shakeSystem]);

  // Invalidate color cache when theme changes
  useEffect(() => {
    if (mapTheme !== lastThemeRef.current) {
      colorsRef.current = null;
      lastThemeRef.current = mapTheme;
    }
  }, [mapTheme]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!colorsRef.current) {
      colorsRef.current = getGameColors(canvas);
    }

    // Apply local paddle prediction for mouse control
    let state = stateRef.current;
    const lp = localPaddleRef.current;
    if (lp.y !== null) {
      if (lp.slot && state.paddles2v2 && lp.slot in state.paddles2v2) {
        // 2v2 mode: update the specific slot paddle (with zone clamping for split-zone)
        const slot = lp.slot as keyof Paddles2v2;
        let clampedY = lp.y;
        if (teamVariantRef.current === "split-zone") {
          const isBack = slot === "leftBack" || slot === "rightBack";
          const zoneMin = isBack ? 0 : 0.5;
          const zoneMax = isBack ? 0.5 : 1;
          const halfH = state.paddles2v2[slot].height / 2;
          // Keep paddle edges within zone: center at [zoneMin+half, zoneMax-half]
          clampedY = Math.max(zoneMin + halfH, Math.min(zoneMax - halfH, lp.y));
        }
        const updatedPaddles: Paddles2v2 = {
          ...state.paddles2v2,
          [slot]: { ...state.paddles2v2[slot], y: clampedY },
        };
        state = { ...state, paddles2v2: updatedPaddles };
      } else if (lp.side) {
        // 1v1 mode: update by side
        state = {
          ...state,
          paddles: {
            ...state.paddles,
            [lp.side]: { ...state.paddles[lp.side], y: lp.y },
          },
        };
      }
    }

    // Hit-freeze + paddle flash + squash: detect new rally in draw loop
    const currentRallies = state.rallies ?? 0;
    if (currentRallies > prevRalliesDrawRef.current && !reducedMotionRef.current) {
      const speed = Math.sqrt(state.ball.vx ** 2 + state.ball.vy ** 2);
      const freezeFrames = speed > 0.7 * BALL_MAX_SPEED ? 3 : 2;
      hitFreezeRef.current = { framesLeft: freezeFrames, ballX: state.ball.x, ballY: state.ball.y };
      // Paddle flash: vx > 0 means ball moving right → left paddle was just hit
      paddleFlashRef.current = { side: state.ball.vx > 0 ? "left" : "right", framesLeft: 3 };
      squashFramesRef.current = freezeFrames;
    }
    prevRalliesDrawRef.current = currentRallies;

    // Decay squash frames
    if (squashFramesRef.current > 0) squashFramesRef.current -= 1;

    if (hitFreezeRef.current && hitFreezeRef.current.framesLeft > 0) {
      state = { ...state, ball: { ...state.ball, x: hitFreezeRef.current.ballX, y: hitFreezeRef.current.ballY } };
      hitFreezeRef.current.framesLeft -= 1;
      if (hitFreezeRef.current.framesLeft <= 0) hitFreezeRef.current = null;
    }

    // Screen shake: apply translation for this frame
    const shake = reducedMotionRef.current ? { x: 0, y: 0 } : shakeSystem.update();
    ctx.save();
    ctx.translate(shake.x, shake.y);

    // Paddle flash: decay and get current side
    const flashSide = paddleFlashRef.current && paddleFlashRef.current.framesLeft > 0
      ? paddleFlashRef.current.side
      : null;
    if (paddleFlashRef.current) {
      paddleFlashRef.current.framesLeft -= 1;
      if (paddleFlashRef.current.framesLeft <= 0) paddleFlashRef.current = null;
    }

    renderGameCanvas(ctx, state, canvas.width, canvas.height, colorsRef.current, highlightSlotRef.current, teamVariantRef.current, paddleColorsRef.current, lastThemeRef.current, reducedMotionRef.current, ballTrailRef.current, extraBallTrailsRef.current, scoringEffectsRef.current, squashFramesRef.current, flashSide);

    // Particle system: update + render (Story #81)
    const pool = particlePoolRef.current;
    if (pool && !reducedMotionRef.current) {
      pool.update(Date.now());
      pool.render(ctx, canvas.width, canvas.height);
    }

    ctx.restore();
  }, [shakeSystem]);

  useEffect(() => {
    let animId: number;

    function loop() {
      draw();
      animId = requestAnimationFrame(loop);
    }

    animId = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(animId);
  }, [draw]);

  const speedFraction = getSpeedFraction(gameState.ball.speed);
  const speedColor = getSpeedColor(speedFraction);
  const isActive = gameState.phase === "playing" || gameState.phase === "paused";
  const glowIntensity = isActive ? speedFraction : 0;

  const themeOverrides = getThemeCSSVars(mapTheme);

  return (
    <div className="relative flex w-full flex-col" style={themeOverrides as React.CSSProperties}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className="rounded-lg"
        style={{
          width: "100%",
          height: "auto",
          aspectRatio: `${width} / ${height}`,
          border: `2px solid ${isActive ? speedColor : "var(--border)"}`,
          boxShadow: glowIntensity > 0.1
            ? `0 0 ${Math.round(glowIntensity * 20)}px ${speedColor}40, inset 0 0 ${Math.round(glowIntensity * 10)}px ${speedColor}20`
            : "none",
          transition: "border-color 150ms, box-shadow 150ms",
          touchAction: "none",
        }}
      />
      {/* Speed Value (bottom-right corner of canvas) */}
      {isActive && (
        <span
          className="absolute bottom-2 right-3 font-mono text-xs tabular-nums opacity-70"
          style={{ color: speedColor, transition: "color 150ms" }}
        >
          {gameState.ball.speed.toFixed(1)} u/s
        </span>
      )}
    </div>
  );
}
