"use client";

import { useEffect, useRef } from "react";
import type { GameState, GamePhase, PlayerSide } from "@/types/game";
import type { ParticlePool } from "./particle-system";

interface UseGameParticlesOptions {
  gameState: GameState;
  mySide: PlayerSide | null;
  particlePool: ParticlePool;
}

// Neon palette colors for particles
const NEON_CYAN = "#22d3ee";
const NEON_PINK = "#e879f9";
const POWER_UP_COLORS: Record<string, string> = {
  "wide-paddle": "#22c55e",
  "shrink-opponent": "#ef4444",
  "speed-ball": "#f97316",
  "slow-ball": "#3b82f6",
  shield: "#a855f7",
  "multi-ball": "#06b6d4",
};

/** Emits particles on game events (paddle hit, goal, power-up collect) */
export function useGameParticles({ gameState, mySide, particlePool }: UseGameParticlesOptions): void {
  const prevRef = useRef<{
    phase: GamePhase;
    scoreLeft: number;
    scoreRight: number;
    rallies: number;
    powerUpCount: number;
  } | null>(null);

  useEffect(() => {
    const pool = particlePool;
    const prev = prevRef.current;

    const currentPowerUpCount = gameState.powerUps?.length ?? 0;

    if (!prev) {
      prevRef.current = {
        phase: gameState.phase,
        scoreLeft: gameState.score.left,
        scoreRight: gameState.score.right,
        rallies: gameState.rallies,
        powerUpCount: currentPowerUpCount,
      };
      return;
    }

    // Paddle hit → 5-10 particles in ball direction
    if (gameState.rallies > prev.rallies) {
      const ballAngle = Math.atan2(gameState.ball.vy, gameState.ball.vx);
      pool.emit(gameState.ball.x, gameState.ball.y, {
        count: 7,
        color: NEON_CYAN,
        angle: ballAngle,
        angleRange: Math.PI * 0.6,
        speed: 0.4,
        lifetime: 400,
      });
    }

    // Goal scored → 20-30 particles from scoring side
    if (gameState.score.left !== prev.scoreLeft || gameState.score.right !== prev.scoreRight) {
      const leftScored = gameState.score.left > prev.scoreLeft;
      const scoringSide = leftScored ? "left" : "right";
      const isMyScore = scoringSide === mySide;
      const color = isMyScore ? NEON_CYAN : NEON_PINK;
      // Emit from the goal side
      const goalX = leftScored ? 1.0 : 0.0;
      pool.emit(goalX, 0.5, {
        count: 25,
        color,
        angle: leftScored ? Math.PI : 0,
        angleRange: Math.PI * 0.8,
        speed: 0.6,
        lifetime: 600,
        sizeMin: 1,
        sizeMax: 3,
      });
    }

    // Power-up collected → 10 particles at ball position
    if (
      currentPowerUpCount < prev.powerUpCount &&
      gameState.score.left === prev.scoreLeft &&
      gameState.score.right === prev.scoreRight
    ) {
      // Try to detect power-up type from active effects (most recent)
      const latestEffect = gameState.activeEffects?.[gameState.activeEffects.length - 1];
      const color = latestEffect
        ? (POWER_UP_COLORS[latestEffect.type] ?? NEON_CYAN)
        : NEON_CYAN;
      pool.emit(gameState.ball.x, gameState.ball.y, {
        count: 10,
        color,
        speed: 0.3,
        lifetime: 500,
      });
    }

    prevRef.current = {
      phase: gameState.phase,
      scoreLeft: gameState.score.left,
      scoreRight: gameState.score.right,
      rallies: gameState.rallies,
      powerUpCount: currentPowerUpCount,
    };
  }, [gameState, mySide, particlePool]);
}
