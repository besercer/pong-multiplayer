import type { AiDifficulty, Ball, GameState, InputDirection, Paddle, Paddles2v2, PlayerSlot } from "../../types/game";
import {
  BALL_RADIUS,
  DELTA_TIME,
  LEFT_PADDLE_X,
  LEFT_BACK_X,
  LEFT_FRONT_X,
  RIGHT_FRONT_X,
  RIGHT_BACK_X,
  PADDLE_HEIGHT,
  PADDLE_SPEED,
  RIGHT_PADDLE_X,
} from "./constants";

// ─── AI Configuration per Difficulty ─────────────────────────

interface AiConfig {
  reactionDelayTicks: number; // Ticks before AI reacts to ball direction change
  accuracy: number; // 0-1: how close to perfect targeting (1 = perfect)
  predictionEnabled: boolean; // Whether AI predicts ball trajectory
  idleThreshold: number; // Distance from center before AI moves back to center
  speedMultiplier: number; // Fraction of paddle speed the AI uses
  // Humanization parameters
  microPauseChance: number; // Chance per tick to skip movement (0-1)
  overshootRange: number; // Max overshoot distance past target
  speedVariance: number; // Speed fluctuation range (0-1, e.g. 0.3 = ±30%)
  idleDriftSpeed: number; // Drift speed when ball moving away (units/sec)
}

const AI_CONFIGS: Record<AiDifficulty, AiConfig> = {
  easy: {
    reactionDelayTicks: 18, // ~300ms at 60Hz
    accuracy: 0.6,
    predictionEnabled: false,
    idleThreshold: 0.15,
    speedMultiplier: 0.7,
    microPauseChance: 0.08,
    overshootRange: 0.04,
    speedVariance: 0.3,
    idleDriftSpeed: 0.02,
  },
  medium: {
    reactionDelayTicks: 9, // ~150ms at 60Hz
    accuracy: 0.85,
    predictionEnabled: false,
    idleThreshold: 0.1,
    speedMultiplier: 0.9,
    microPauseChance: 0.04,
    overshootRange: 0.02,
    speedVariance: 0.15,
    idleDriftSpeed: 0.01,
  },
  hard: {
    reactionDelayTicks: 3, // ~50ms at 60Hz
    accuracy: 0.97,
    predictionEnabled: true,
    idleThreshold: 0.05,
    speedMultiplier: 1.0,
    microPauseChance: 0.01,
    overshootRange: 0.005,
    speedVariance: 0.05,
    idleDriftSpeed: 0.003,
  },
};

// ─── AI Player ───────────────────────────────────────────────

const SLOT_PADDLE_X: Record<string, number> = {
  left: LEFT_PADDLE_X,
  right: RIGHT_PADDLE_X,
  leftBack: LEFT_BACK_X,
  leftFront: LEFT_FRONT_X,
  rightFront: RIGHT_FRONT_X,
  rightBack: RIGHT_BACK_X,
};

export class AiPlayer {
  private config: AiConfig;
  private side: "left" | "right";
  private slot: PlayerSlot;
  private reactionCounter = 0;
  private targetY = 0.5;
  private lastBallVx = 0;
  private offset = 0; // Inaccuracy offset

  // Humanization state
  private tickCounter = 0; // Monotonic tick counter for sine-based variation
  private overshootActive = false;
  private overshootTarget = 0; // Where the paddle overshoots to
  private overshootTicksLeft = 0; // How long overshoot lasts
  private idleDriftDirection = 1; // +1 or -1 for idle drift
  private idleDriftTimer = 0; // Ticks until drift direction changes
  private phaseOffset: number; // Random phase offset so multiple AIs don't sync

  constructor(difficulty: AiDifficulty, side: "left" | "right" = "right", slot: PlayerSlot = "right") {
    this.config = AI_CONFIGS[difficulty];
    this.side = side;
    this.slot = slot;
    this.phaseOffset = Math.random() * Math.PI * 2;
    this.regenerateOffset();
    this.resetIdleDrift();
  }

  /** Called every server tick. Returns the direction the AI wants to move. */
  getInput(state: GameState): InputDirection {
    this.tickCounter++;
    const ball = state.ball;
    const paddle = this.getPaddle(state);

    // Detect ball direction change — add reaction delay
    if (Math.sign(ball.vx) !== Math.sign(this.lastBallVx)) {
      this.reactionCounter = this.config.reactionDelayTicks;
      this.regenerateOffset();
      this.overshootActive = false;
    }
    this.lastBallVx = ball.vx;

    // During reaction delay, drift toward center (with idle drift)
    if (this.reactionCounter > 0) {
      this.reactionCounter--;
      return this.moveTowardHumanized(paddle, 0.5);
    }

    // Ball moving away from AI — idle drift instead of rigid center return
    const ballMovingTowardAi = this.side === "right" ? ball.vx > 0 : ball.vx < 0;
    if (!ballMovingTowardAi) {
      return this.idleMovement(paddle);
    }

    // Calculate target Y position
    if (this.config.predictionEnabled) {
      this.targetY = this.predictBallY(ball);
    } else {
      this.targetY = ball.y;
    }

    // Apply inaccuracy offset
    const adjustedTarget = this.targetY + this.offset;

    // Handle overshoot: when close to target, sometimes overshoot past it
    if (!this.overshootActive && this.config.overshootRange > 0) {
      const distToTarget = Math.abs(adjustedTarget - paddle.y);
      const speed = PADDLE_SPEED * this.config.speedMultiplier * DELTA_TIME;
      if (distToTarget < speed * 3 && Math.random() < 0.15) {
        this.overshootActive = true;
        const overshootAmount = (Math.random() * 0.5 + 0.5) * this.config.overshootRange;
        const overshootDir = adjustedTarget > paddle.y ? 1 : -1;
        this.overshootTarget = adjustedTarget + overshootDir * overshootAmount;
        this.overshootTicksLeft = Math.floor(6 + Math.random() * 8); // 6-14 ticks (~100-230ms)
      }
    }

    if (this.overshootActive) {
      this.overshootTicksLeft--;
      if (this.overshootTicksLeft <= 0) {
        this.overshootActive = false;
      }
      return this.moveTowardHumanized(paddle, this.overshootTarget);
    }

    return this.moveTowardHumanized(paddle, adjustedTarget);
  }

  /** Get the paddle this AI controls from game state. */
  private getPaddle(state: GameState): Paddle {
    if (state.paddles2v2) {
      const key = this.slot as keyof Paddles2v2;
      if (key in state.paddles2v2) {
        return state.paddles2v2[key];
      }
    }
    return state.paddles[this.side];
  }

  /** Get direct target Y for mouse-style AI movement. */
  getTargetY(state: GameState): number | null {
    this.tickCounter++;
    const ball = state.ball;

    // Detect ball direction change — add reaction delay
    if (Math.sign(ball.vx) !== Math.sign(this.lastBallVx)) {
      this.reactionCounter = this.config.reactionDelayTicks;
      this.regenerateOffset();
    }
    this.lastBallVx = ball.vx;

    // During reaction delay, stay put
    if (this.reactionCounter > 0) {
      this.reactionCounter--;
      return null;
    }

    // Ball moving away — drift to center
    const ballMovingTowardAi = this.side === "right" ? ball.vx > 0 : ball.vx < 0;
    if (!ballMovingTowardAi) {
      return 0.5;
    }

    if (this.config.predictionEnabled) {
      this.targetY = this.predictBallY(ball);
    } else {
      this.targetY = ball.y;
    }

    return this.targetY + this.offset;
  }

  // ─── Helpers ──────────────────────────────────────────────

  /** Movement with human-like imperfections: micro-pauses and speed variation. */
  private moveTowardHumanized(paddle: Paddle, targetY: number): InputDirection {
    // Micro-pause: random chance to skip this tick
    if (Math.random() < this.config.microPauseChance) {
      return "none";
    }

    // Speed variation: sinusoidal modulation + small random noise
    const sineVariation = Math.sin(this.tickCounter * 0.07 + this.phaseOffset);
    const speedMod = 1 + sineVariation * this.config.speedVariance;
    const speed = PADDLE_SPEED * this.config.speedMultiplier * speedMod * DELTA_TIME;

    const diff = targetY - paddle.y;
    if (Math.abs(diff) < speed) return "none";
    return diff < 0 ? "up" : "down";
  }

  /** Idle movement when ball is heading away — gentle drift instead of rigid center return. */
  private idleMovement(paddle: Paddle): InputDirection {
    // Update drift direction periodically
    this.idleDriftTimer--;
    if (this.idleDriftTimer <= 0) {
      this.resetIdleDrift();
    }

    // Drift toward center with small random perturbation
    const centerPull = 0.5 - paddle.y;
    const driftTarget = paddle.y + centerPull * 0.3 + this.idleDriftDirection * this.config.idleDriftSpeed;

    // Clamp to reasonable range
    const clampedTarget = Math.max(0.15, Math.min(0.85, driftTarget));

    return this.moveTowardHumanized(paddle, clampedTarget);
  }

  /** Predict where the ball will arrive at the AI's paddle X position. */
  private predictBallY(ball: Ball): number {
    const paddleX = SLOT_PADDLE_X[this.slot] ?? (this.side === "right" ? RIGHT_PADDLE_X : LEFT_PADDLE_X);
    const dx = paddleX - ball.x;

    // Ball not heading toward us
    if ((this.side === "right" && ball.vx <= 0) || (this.side === "left" && ball.vx >= 0)) {
      return ball.y;
    }

    // Time to reach paddle X
    const timeToReach = dx / (ball.vx * ball.speed);
    if (timeToReach <= 0) return ball.y;

    // Simulate ball Y position with wall bounces
    let simY = ball.y + ball.vy * ball.speed * timeToReach;

    // Handle wall bounces by "folding" the Y coordinate (max 100 iterations as safety guard)
    let bounces = 0;
    while ((simY < BALL_RADIUS || simY > 1 - BALL_RADIUS) && bounces < 100) {
      if (simY < BALL_RADIUS) {
        simY = BALL_RADIUS + (BALL_RADIUS - simY);
      }
      if (simY > 1 - BALL_RADIUS) {
        simY = (1 - BALL_RADIUS) - (simY - (1 - BALL_RADIUS));
      }
      bounces++;
    }

    return simY;
  }

  private regenerateOffset(): void {
    const maxOffset = (1 - this.config.accuracy) * (PADDLE_HEIGHT / 2);
    this.offset = (Math.random() - 0.5) * 2 * maxOffset;
  }

  private resetIdleDrift(): void {
    this.idleDriftDirection = Math.random() > 0.5 ? 1 : -1;
    this.idleDriftTimer = Math.floor(30 + Math.random() * 90); // 0.5-2s at 60Hz
  }
}
