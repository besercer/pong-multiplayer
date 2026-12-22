// ─── Polygon Game Room Tick Logic ─────────────────────────────
// Pure tick computation for the polygon game mode.
// No class coupling — takes state + inputs, returns results.

import type {
  PolygonGameState,
  PolygonGeometry,
  PolygonPlayerState,
  ScoreLimit,
} from "../../../types/game";
import { DEFAULT_PADDLE_COLOR } from "../../../lib/constants";
import type { PolygonAiPlayer } from "./polygon-ai";
import { COUNTDOWN_SECONDS, POLY_PADDLE_LENGTH } from "./constants";
import {
  moveBall,
  checkPolygonCollision,
  movePolygonPaddle,
  movePolygonPaddleToTarget,
  isBallOutOfBounds,
  findClosestSide,
} from "./physics";
import type { ConnectedPolygonPlayer } from "./polygon-game-room-types";

// ─── Types ───────────────────────────────────────────────────

/** Result action from a single polygon tick */
export type PolygonTickAction =
  | { type: "continue" }
  | { type: "goal"; sideIndex: number };

/** Full result of a single polygon tick */
export interface PolygonTickResult {
  action: PolygonTickAction;
  currentRoundRallies: number;
}

// ─── AI Input ────────────────────────────────────────────────

/** Apply polygon AI decision-making — mutates player input fields */
export function applyPolygonAiInputs(
  aiPlayers: ReadonlyMap<string, PolygonAiPlayer>,
  players: Map<string, ConnectedPolygonPlayer>,
  gameState: PolygonGameState,
): void {
  for (const [aiId, aiPlayer] of aiPlayers) {
    const bot = players.get(aiId);
    if (!bot) continue;

    const targetPos = aiPlayer.getTargetPos(gameState);
    if (targetPos !== null) {
      bot.targetPos = targetPos;
      bot.input = "none";
    } else {
      bot.input = aiPlayer.getInput(gameState);
      bot.targetPos = null;
    }
  }
}

// ─── Tick Computation ────────────────────────────────────────

/**
 * Process one polygon game tick: paddle inputs, ball physics, collision.
 * Mutates gameState in place. Returns what action occurred.
 */
export function processPolygonTick(
  gameState: PolygonGameState,
  polygon: PolygonGeometry,
  players: ReadonlyMap<string, ConnectedPolygonPlayer>,
  wallSides: Set<number>,
  currentRoundRallies: number,
): PolygonTickResult {
  // 1. Apply paddle inputs
  for (const player of players.values()) {
    const gsPlayer = gameState.players.find(
      (p) => p.playerId === player.id && !p.eliminated,
    );
    if (!gsPlayer) continue;

    if (player.targetPos !== null) {
      const updated = movePolygonPaddleToTarget(gsPlayer, player.targetPos);
      gsPlayer.paddlePos = updated.paddlePos;
    } else {
      const updated = movePolygonPaddle(gsPlayer, player.input, player.sprint);
      gsPlayer.paddlePos = updated.paddlePos;
    }
  }

  // 2. Move ball
  let ball = moveBall(gameState.ball);

  // 3. Check polygon collision
  const collision = checkPolygonCollision(
    ball,
    polygon,
    gameState.players,
    wallSides,
  );

  switch (collision.type) {
    case "paddle":
      ball = collision.ball;
      currentRoundRallies++;
      break;

    case "wall":
      ball = collision.ball;
      break;

    case "goal":
      return { action: { type: "goal", sideIndex: collision.sideIndex }, currentRoundRallies };

    case "none":
      // Out-of-bounds failsafe
      if (isBallOutOfBounds(ball, polygon)) {
        const closestSide = findClosestSide(ball, polygon);
        return { action: { type: "goal", sideIndex: closestSide }, currentRoundRallies };
      }
      break;
  }

  // 4. Update state
  gameState.ball = ball;
  gameState.rallies = currentRoundRallies;

  return { action: { type: "continue" }, currentRoundRallies };
}

// ─── State Creation ──────────────────────────────────────────

/** Build player state array from connected players */
export function buildPolygonPlayerStates(
  players: ReadonlyMap<string, ConnectedPolygonPlayer>,
): PolygonPlayerState[] {
  return Array.from(players.values()).map((p) => ({
    playerId: p.id,
    displayName: p.displayName,
    sideIndex: p.sideIndex,
    paddlePos: 0.5,
    paddleLength: POLY_PADDLE_LENGTH,
    goalsConceded: 0,
    eliminated: false,
    paddleColor: p.paddleColor ?? DEFAULT_PADDLE_COLOR,
  }));
}

/** Create the initial polygon game state */
export function createInitialPolygonState(
  polygon: PolygonGeometry,
  players: ReadonlyMap<string, ConnectedPolygonPlayer>,
  scoreLimit: ScoreLimit,
): PolygonGameState {
  return {
    phase: "countdown",
    tick: 0,
    ball: { x: polygon.center.x, y: polygon.center.y, vx: 0, vy: 0, speed: 0 },
    polygon,
    players: buildPolygonPlayerStates(players),
    eliminationOrder: [],
    eliminationThreshold: scoreLimit,
    countdown: COUNTDOWN_SECONDS,
    rallies: 0,
  };
}
