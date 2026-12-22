// ─── Polygon AI Player ──────────────────────────────────────
// AI adapted for polygon mode: predicts ball arrival on assigned edge,
// moves paddle along the 1D edge parameter.

import type { AiDifficulty, PolygonGameState, PolygonPlayerState } from "../../../types/game";
import { getEdge, edgeInwardNormal, vec2Dot, vec2Distance, projectOntoEdge, distanceToEdge } from "./geometry";
import { POLY_PADDLE_SPEED, POLY_DELTA_TIME } from "./constants";

// ─── AI Configuration ───────────────────────────────────────

interface PolygonAiConfig {
  reactionDelayTicks: number;
  accuracy: number; // 0-1: how close to perfect targeting
  speedMultiplier: number;
  microPauseChance: number;
  idleDriftSpeed: number;
  predictionEnabled: boolean;
}

const AI_CONFIGS: Record<AiDifficulty, PolygonAiConfig> = {
  easy: {
    reactionDelayTicks: 18,
    accuracy: 0.6,
    speedMultiplier: 0.7,
    microPauseChance: 0.08,
    idleDriftSpeed: 0.005,
    predictionEnabled: false,
  },
  medium: {
    reactionDelayTicks: 9,
    accuracy: 0.85,
    speedMultiplier: 0.9,
    microPauseChance: 0.04,
    idleDriftSpeed: 0.003,
    predictionEnabled: false,
  },
  hard: {
    reactionDelayTicks: 3,
    accuracy: 0.97,
    speedMultiplier: 1.0,
    microPauseChance: 0.01,
    idleDriftSpeed: 0.001,
    predictionEnabled: true,
  },
};

// ─── Polygon AI Player Class ────────────────────────────────

export class PolygonAiPlayer {
  private config: PolygonAiConfig;
  private sideIndex: number;
  private reactionCounter = 0;
  private targetPos = 0.5;
  private offset = 0;
  private lastBallHeading = false; // was ball heading toward our edge?
  private tickCounter = 0;
  private phaseOffset: number;
  private idleDriftDirection = 1;
  private idleDriftTimer = 0;

  constructor(difficulty: AiDifficulty, sideIndex: number) {
    this.config = AI_CONFIGS[difficulty];
    this.sideIndex = sideIndex;
    this.phaseOffset = Math.random() * Math.PI * 2;
    this.regenerateOffset();
    this.resetIdleDrift();
  }

  /** Update the side index after polygon reshape. */
  updateSideIndex(newSideIndex: number): void {
    this.sideIndex = newSideIndex;
  }

  /** Get the direction the AI wants to move its paddle. */
  getInput(state: PolygonGameState): "up" | "down" | "none" {
    this.tickCounter++;

    const player = state.players.find((p) => p.sideIndex === this.sideIndex && !p.eliminated);
    if (!player) return "none";

    const edge = getEdge(state.polygon, this.sideIndex);
    const inNormal = edgeInwardNormal(edge, state.polygon.center);

    // Is ball heading toward our edge?
    const ballVel = { x: state.ball.vx, y: state.ball.vy };
    const ballToEdge = vec2Dot(ballVel, inNormal);
    const ballHeadingToward = ballToEdge < -0.1; // moving outward toward our edge

    // Detect direction change → add reaction delay
    if (ballHeadingToward !== this.lastBallHeading) {
      this.reactionCounter = this.config.reactionDelayTicks;
      this.regenerateOffset();
    }
    this.lastBallHeading = ballHeadingToward;

    // During reaction delay, drift toward center
    if (this.reactionCounter > 0) {
      this.reactionCounter--;
      return this.moveToward(player, 0.5);
    }

    // Ball not heading toward us — idle drift
    if (!ballHeadingToward) {
      return this.idleMovement(player);
    }

    // Ball heading toward our edge — calculate target
    if (this.config.predictionEnabled) {
      this.targetPos = this.predictBallArrival(state);
    } else {
      // Simple: project current ball position onto our edge
      this.targetPos = projectOntoEdge({ x: state.ball.x, y: state.ball.y }, edge);
    }

    // Apply inaccuracy offset
    const adjustedTarget = Math.max(0, Math.min(1, this.targetPos + this.offset));

    return this.moveToward(player, adjustedTarget);
  }

  /** Get direct target position for mouse-style control. */
  getTargetPos(state: PolygonGameState): number | null {
    this.tickCounter++;

    const player = state.players.find((p) => p.sideIndex === this.sideIndex && !p.eliminated);
    if (!player) return null;

    const edge = getEdge(state.polygon, this.sideIndex);
    const inNormal = edgeInwardNormal(edge, state.polygon.center);

    const ballVel = { x: state.ball.vx, y: state.ball.vy };
    const ballToEdge = vec2Dot(ballVel, inNormal);
    const ballHeadingToward = ballToEdge < -0.1;

    if (ballHeadingToward !== this.lastBallHeading) {
      this.reactionCounter = this.config.reactionDelayTicks;
      this.regenerateOffset();
    }
    this.lastBallHeading = ballHeadingToward;

    if (this.reactionCounter > 0) {
      this.reactionCounter--;
      return null;
    }

    if (!ballHeadingToward) {
      return 0.5;
    }

    if (this.config.predictionEnabled) {
      this.targetPos = this.predictBallArrival(state);
    } else {
      this.targetPos = projectOntoEdge({ x: state.ball.x, y: state.ball.y }, edge);
    }

    return Math.max(0, Math.min(1, this.targetPos + this.offset));
  }

  // ─── Helpers ──────────────────────────────────────────────

  private moveToward(player: PolygonPlayerState, target: number): "up" | "down" | "none" {
    // Micro-pause
    if (Math.random() < this.config.microPauseChance) {
      return "none";
    }

    // Speed variation
    const sineVariation = Math.sin(this.tickCounter * 0.07 + this.phaseOffset);
    const speedMod = 1 + sineVariation * 0.15;
    const speed = POLY_PADDLE_SPEED * this.config.speedMultiplier * speedMod * POLY_DELTA_TIME;

    const diff = target - player.paddlePos;
    if (Math.abs(diff) < speed) return "none";
    return diff < 0 ? "up" : "down";
  }

  private idleMovement(player: PolygonPlayerState): "up" | "down" | "none" {
    this.idleDriftTimer--;
    if (this.idleDriftTimer <= 0) {
      this.resetIdleDrift();
    }

    const centerPull = 0.5 - player.paddlePos;
    const driftTarget = player.paddlePos + centerPull * 0.3 + this.idleDriftDirection * this.config.idleDriftSpeed;
    const clampedTarget = Math.max(0.15, Math.min(0.85, driftTarget));

    return this.moveToward(player, clampedTarget);
  }

  /**
   * Predict where the ball will arrive on our edge by simulating
   * its trajectory with wall/polygon bounces.
   */
  private predictBallArrival(state: PolygonGameState): number {
    const edge = getEdge(state.polygon, this.sideIndex);

    // Simple prediction: project ball position + velocity forward
    // and find where it would intersect our edge
    let simX = state.ball.x;
    let simY = state.ball.y;
    let simVx = state.ball.vx;
    let simVy = state.ball.vy;

    // Simulate up to 120 steps (2 seconds at 60Hz)
    for (let step = 0; step < 120; step++) {
      simX += simVx * state.ball.speed * POLY_DELTA_TIME;
      simY += simVy * state.ball.speed * POLY_DELTA_TIME;

      // Check if close to our edge
      const dist = distanceToEdge({ x: simX, y: simY }, edge);
      if (dist.distance < 0.03) {
        return dist.t;
      }

      // Check if leaving the polygon (bounce off other edges)
      const centerDist = vec2Distance({ x: simX, y: simY }, state.polygon.center);
      if (centerDist > state.polygon.radius * 0.95) {
        // Rough bounce: reflect toward center
        const toCenterX = state.polygon.center.x - simX;
        const toCenterY = state.polygon.center.y - simY;
        const len = Math.sqrt(toCenterX * toCenterX + toCenterY * toCenterY);
        simVx = toCenterX / len;
        simVy = toCenterY / len;
      }
    }

    // Fallback: project current position
    return projectOntoEdge({ x: state.ball.x, y: state.ball.y }, edge);
  }

  private regenerateOffset(): void {
    const maxOffset = (1 - this.config.accuracy) * 0.15;
    this.offset = (Math.random() - 0.5) * 2 * maxOffset;
  }

  private resetIdleDrift(): void {
    this.idleDriftDirection = Math.random() > 0.5 ? 1 : -1;
    this.idleDriftTimer = Math.floor(30 + Math.random() * 90);
  }
}
