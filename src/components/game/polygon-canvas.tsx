"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import type { MapTheme, PolygonGameState } from "@/types/game";
import { POLY_BALL_MAX_SPEED } from "@/server/game/polygon/constants";
import { createShakeSystem } from "./screen-shake";
import { POLYGON_THEME_COLORS } from "@/lib/theme-colors";
import { renderPolygonField, type GoalFlash, type EliminationBlink } from "./polygon-canvas-renderer";

// ─── Types ───────────────────────────────────────────────────

interface PolygonCanvasProps {
  gameState: PolygonGameState;
  size?: number; // Canvas width/height (square)
  mySideIndex: number | null;
  localPaddlePos?: number | null;
  mapTheme?: MapTheme;
}

// ─── Component ───────────────────────────────────────────────

const BALL_TRAIL_MAX = 5;
const GOAL_FLASH_DURATION = 300;
const ELIM_BLINK_DURATION = 800;

export function PolygonCanvas({
  gameState,
  size = 600,
  mySideIndex,
  localPaddlePos,
  mapTheme = "classic",
}: PolygonCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(gameState);
  const mySideRef = useRef(mySideIndex);
  const localPosRef = useRef<number | null>(localPaddlePos ?? null);
  const themeRef = useRef(mapTheme);

  // Visual effect state
  const ballTrailRef = useRef<Array<{ x: number; y: number }>>([]);
  const goalFlashRef = useRef<GoalFlash | null>(null);
  const eliminationBlinksRef = useRef<EliminationBlink[]>([]);
  const prevGoalsConcededRef = useRef<Map<string, number>>(new Map());
  const prevEliminatedRef = useRef<Set<string>>(new Set());
  const shakeSystem = useMemo(() => createShakeSystem(), []);
  const reducedMotionRef = useRef(
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const prevTotalGoalsRef = useRef(0);
  const hitFreezeRef = useRef<{ framesLeft: number; ballX: number; ballY: number } | null>(null);
  const prevRalliesDrawRef = useRef(0);
  const squashFramesRef = useRef(0);

  useEffect(() => { stateRef.current = gameState; }, [gameState]);
  useEffect(() => { mySideRef.current = mySideIndex; }, [mySideIndex]);
  useEffect(() => { localPosRef.current = localPaddlePos ?? null; }, [localPaddlePos]);
  useEffect(() => { themeRef.current = mapTheme; }, [mapTheme]);

  // Detect goals and eliminations to trigger effects
  useEffect(() => {
    const state = gameState;
    const now = Date.now();

    const totalGoals = state.players.reduce((sum, p) => sum + p.goalsConceded, 0);
    if (!reducedMotionRef.current && totalGoals > prevTotalGoalsRef.current) {
      shakeSystem.trigger(0.8, 150);
    }
    prevTotalGoalsRef.current = totalGoals;

    for (const player of state.players) {
      const prevGoals = prevGoalsConcededRef.current.get(player.playerId) ?? 0;
      if (player.goalsConceded > prevGoals && player.sideIndex >= 0) {
        // New goal: trigger edge flash
        goalFlashRef.current = { sideIndex: player.sideIndex, startTime: now };
      }
      prevGoalsConcededRef.current.set(player.playerId, player.goalsConceded);

      // Detect new elimination
      const wasEliminated = prevEliminatedRef.current.has(player.playerId);
      if (player.eliminated && !wasEliminated && player.sideIndex >= 0) {
        // Start elimination blink
        eliminationBlinksRef.current = [
          ...eliminationBlinksRef.current.filter((b) => b.sideIndex !== player.sideIndex),
          { sideIndex: player.sideIndex, startTime: now },
        ];
        prevEliminatedRef.current.add(player.playerId);
      }
    }
  }, [gameState, shakeSystem]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const state = stateRef.current;
    const theme = themeRef.current;
    const colors = POLYGON_THEME_COLORS[theme];
    const now = Date.now();

    // Update ball trail
    if (state.phase === "playing") {
      const trail = ballTrailRef.current;
      trail.push({ x: state.ball.x, y: state.ball.y });
      if (trail.length > BALL_TRAIL_MAX) trail.shift();
    } else {
      ballTrailRef.current = [];
    }

    // Expire old goal flash
    if (goalFlashRef.current && now - goalFlashRef.current.startTime > GOAL_FLASH_DURATION) {
      goalFlashRef.current = null;
    }

    // Expire old elimination blinks
    eliminationBlinksRef.current = eliminationBlinksRef.current.filter(
      (b) => now - b.startTime < ELIM_BLINK_DURATION,
    );

    // Hit-freeze: detect new rally in draw loop to capture exact ball position
    const currentRallies = state.rallies ?? 0;
    if (currentRallies > prevRalliesDrawRef.current && !reducedMotionRef.current) {
      const speed = Math.sqrt(state.ball.vx ** 2 + state.ball.vy ** 2);
      const freezeFrames = speed > 0.7 * POLY_BALL_MAX_SPEED ? 3 : 2;
      hitFreezeRef.current = { framesLeft: freezeFrames, ballX: state.ball.x, ballY: state.ball.y };
      squashFramesRef.current = freezeFrames;
    }
    prevRalliesDrawRef.current = currentRallies;
    if (squashFramesRef.current > 0) squashFramesRef.current -= 1;

    let renderState = state;
    if (hitFreezeRef.current && hitFreezeRef.current.framesLeft > 0) {
      renderState = { ...state, ball: { ...state.ball, x: hitFreezeRef.current.ballX, y: hitFreezeRef.current.ballY } };
      hitFreezeRef.current.framesLeft -= 1;
      if (hitFreezeRef.current.framesLeft <= 0) hitFreezeRef.current = null;
    }

    // Screen shake
    const shake = reducedMotionRef.current ? { x: 0, y: 0 } : shakeSystem.update();
    ctx.save();
    ctx.translate(shake.x, shake.y);

    renderPolygonField(
      ctx,
      renderState,
      canvas.width,
      mySideRef.current,
      localPosRef.current,
      colors,
      theme,
      ballTrailRef.current,
      goalFlashRef.current,
      eliminationBlinksRef.current,
      hitFreezeRef.current ? 0 : squashFramesRef.current,
      reducedMotionRef.current,
    );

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

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className="rounded-lg"
      style={{ width: "100%", height: "auto", aspectRatio: "1 / 1", touchAction: "none" }}
    />
  );
}
