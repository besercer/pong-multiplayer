"use client";

import { useEffect, useRef } from "react";
import type { GameState, GamePhase, MapTheme, PlayerSide } from "@/types/game";
import { useAudio } from "./use-audio";
import { registerAllSounds, createPaddleHitFn, createWallBounceFn } from "./sfx";
import { startMusic, stopMusic } from "./music";

interface UseGameSfxOptions {
  gameState: GameState;
  mySide: PlayerSide | null;
  mapTheme?: MapTheme;
}

/** Detects game state changes and triggers appropriate SFX + music */
// Approximate max ball speed in normalized units/s for scaling
const BALL_SPEED_MAX = 1.5;

export function useGameSfx({ gameState, mySide, mapTheme = "classic" }: UseGameSfxOptions): void {
  const { playSound, playFn } = useAudio();
  const prevRef = useRef<{
    phase: GamePhase;
    scoreLeft: number;
    scoreRight: number;
    ballVx: number;
    ballVy: number;
    rallies: number;
    powerUpCount: number;
    shieldCount: number;
  } | null>(null);
  const registeredRef = useRef(false);

  // Register sounds once + cleanup music on unmount
  useEffect(() => {
    if (!registeredRef.current) {
      registerAllSounds();
      registeredRef.current = true;
    }
    return () => {
      stopMusic();
    };
  }, []);

  useEffect(() => {
    const prev = prevRef.current;

    const currentPowerUpCount = gameState.powerUps?.length ?? 0;
    const currentShieldCount = gameState.shields?.length ?? 0;

    if (!prev) {
      // First frame — just store state
      prevRef.current = {
        phase: gameState.phase,
        scoreLeft: gameState.score.left,
        scoreRight: gameState.score.right,
        ballVx: gameState.ball.vx,
        ballVy: gameState.ball.vy,
        rallies: gameState.rallies,
        powerUpCount: currentPowerUpCount,
        shieldCount: currentShieldCount,
      };
      return;
    }

    // Phase transitions
    if (prev.phase !== gameState.phase) {
      if (gameState.phase === "playing" && prev.phase === "countdown") {
        playSound("matchStart");
        startMusic(mapTheme);
      }
      if (gameState.phase === "finished") {
        playSound("matchEnd");
        stopMusic();
      }
      if (gameState.phase === "paused") {
        stopMusic();
      }
      // Resume music when unpausing
      if (gameState.phase === "playing" && prev.phase === "paused") {
        startMusic(mapTheme);
      }
    }

    // Score changes
    if (gameState.score.left !== prev.scoreLeft || gameState.score.right !== prev.scoreRight) {
      const myScored = mySide === "left"
        ? gameState.score.left > prev.scoreLeft
        : gameState.score.right > prev.scoreRight;
      playSound(myScored ? "score" : "scoredOn");
    }

    // Rally increase = paddle hit — speed-dependent pitch (AC5)
    if (gameState.rallies > prev.rallies) {
      const speed = Math.sqrt(gameState.ball.vx ** 2 + gameState.ball.vy ** 2);
      const speedFrac = Math.min(1, speed / BALL_SPEED_MAX);
      playFn(createPaddleHitFn(speedFrac));
    }

    // Wall bounce: ball Y velocity sign flip — volume proportional to speed (AC8)
    if (
      gameState.rallies === prev.rallies &&
      gameState.score.left === prev.scoreLeft &&
      gameState.score.right === prev.scoreRight &&
      prev.ballVy !== 0 &&
      Math.sign(gameState.ball.vy) !== Math.sign(prev.ballVy)
    ) {
      const speed = Math.sqrt(gameState.ball.vx ** 2 + gameState.ball.vy ** 2);
      const speedFrac = Math.min(1, speed / BALL_SPEED_MAX);
      playFn(createWallBounceFn(speedFrac));
    }

    // Power-up sounds
    if (currentPowerUpCount > prev.powerUpCount) {
      playSound("powerUpSpawn");
    }
    if (currentPowerUpCount < prev.powerUpCount && gameState.score.left === prev.scoreLeft && gameState.score.right === prev.scoreRight) {
      // Power-up collected (not cleared by score)
      playSound("powerUpCollect");
    }

    // Shield block sound
    if (currentShieldCount < prev.shieldCount) {
      playSound("shieldBlock");
    }

    // Update prev
    prevRef.current = {
      phase: gameState.phase,
      scoreLeft: gameState.score.left,
      scoreRight: gameState.score.right,
      ballVx: gameState.ball.vx,
      ballVy: gameState.ball.vy,
      rallies: gameState.rallies,
      powerUpCount: currentPowerUpCount,
      shieldCount: currentShieldCount,
    };
  }, [gameState, mySide, mapTheme, playSound, playFn]);
}
