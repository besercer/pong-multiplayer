// ─── Power-Up Logic (Server-Authoritative) ──────────────────
// Pure functions that return new state objects (immutable).

import type { Ball, GameState, PlayerSide, PowerUp, PowerUpType, ActiveEffect, Shield } from "@/types/game";
import {
  BALL_RADIUS,
  PADDLE_HEIGHT,
  POWERUP_SPAWN_INTERVAL_MS,
  POWERUP_SPAWN_JITTER_MS,
  POWERUP_DURATION_MS,
  POWERUP_COLLISION_RADIUS,
  POWERUP_MAX_ON_FIELD,
  WIDE_PADDLE_MULTIPLIER,
  SHRINK_OPPONENT_MULTIPLIER,
  SPEED_BALL_MULTIPLIER,
  SLOW_BALL_MULTIPLIER,
  CURVE_BALL_ROTATION_PER_TICK,
} from "./constants";

// ─── Types ──────────────────────────────────────────────────

const POWERUP_TYPES: PowerUpType[] = [
  "wide-paddle",
  "shrink-opponent",
  "speed-ball",
  "slow-ball",
  "shield",
  "multi-ball",
  "invert-controls",
  "curve-ball",
];

// ─── Spawning ───────────────────────────────────────────────

export function resetSpawnTimer(now: number): number {
  const jitter = (Math.random() * 2 - 1) * POWERUP_SPAWN_JITTER_MS;
  return now + POWERUP_SPAWN_INTERVAL_MS + jitter;
}

export function trySpawnPowerUp(
  state: GameState,
  now: number,
  nextSpawnTime: number,
): { state: GameState; nextSpawnTime: number } {
  const powerUps = state.powerUps ?? [];

  // Max limit reached
  if (powerUps.length >= POWERUP_MAX_ON_FIELD) return { state, nextSpawnTime };

  // Not time yet
  if (now < nextSpawnTime) return { state, nextSpawnTime };

  // Schedule next spawn
  const newNextSpawnTime = resetSpawnTimer(now);

  // Random position in center 60% of field (avoid edges and paddles)
  const x = 0.2 + Math.random() * 0.6;
  const y = 0.15 + Math.random() * 0.7;

  // Random type
  const type = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];

  const newPowerUp: PowerUp = {
    id: `pu-${now}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    x,
    y,
    spawnedAt: now,
  };

  return {
    state: {
      ...state,
      powerUps: [...powerUps, newPowerUp],
    },
    nextSpawnTime: newNextSpawnTime,
  };
}

// ─── Collision Detection ────────────────────────────────────

export function checkPowerUpCollision(
  ball: Ball,
  powerUps: PowerUp[],
): PowerUp | null {
  const collisionDist = BALL_RADIUS + POWERUP_COLLISION_RADIUS;

  for (const pu of powerUps) {
    const dx = ball.x - pu.x;
    const dy = ball.y - pu.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < collisionDist) {
      return pu;
    }
  }
  return null;
}

/** Determine which side "collected" the power-up based on ball direction */
export function getCollectorSide(ball: Ball): PlayerSide {
  // Ball moving right → left player hit it last → left collects
  return ball.vx > 0 ? "left" : "right";
}

function getOpponentSide(side: PlayerSide): PlayerSide {
  return side === "left" ? "right" : "left";
}

// ─── Apply Effects ──────────────────────────────────────────

export function applyPowerUp(
  state: GameState,
  collected: PowerUp,
  collectorSide: PlayerSide,
  now: number,
): GameState {
  // Remove from field
  const powerUps = (state.powerUps ?? []).filter((p) => p.id !== collected.id);

  // Remove existing effect of same type to prevent stacking
  const prevEffects = (state.activeEffects ?? []);
  const activeEffects = prevEffects.filter((e) => e.type !== collected.type);
  let { paddles, ball } = state;

  // Revert the old effect before applying the new one (if same type existed)
  const replaced = prevEffects.find((e) => e.type === collected.type);
  if (replaced) {
    switch (replaced.type) {
      case "wide-paddle":
      case "shrink-opponent":
        paddles = {
          ...paddles,
          [replaced.side]: { ...paddles[replaced.side], height: PADDLE_HEIGHT },
        };
        break;
      case "speed-ball":
        ball = {
          ...ball,
          speed: ball.speed / SPEED_BALL_MULTIPLIER,
          vx: ball.vx / SPEED_BALL_MULTIPLIER,
          vy: ball.vy / SPEED_BALL_MULTIPLIER,
        };
        break;
      case "slow-ball":
        ball = {
          ...ball,
          speed: ball.speed / SLOW_BALL_MULTIPLIER,
          vx: ball.vx / SLOW_BALL_MULTIPLIER,
          vy: ball.vy / SLOW_BALL_MULTIPLIER,
        };
        break;
    }
  }
  const extraBalls = [...(state.extraBalls ?? [])];
  const shields = [...(state.shields ?? [])];

  const effect: ActiveEffect = {
    type: collected.type,
    playerId: "", // filled by game loop if needed
    side: collectorSide,
    expiresAt: now + POWERUP_DURATION_MS,
  };

  switch (collected.type) {
    case "wide-paddle": {
      const newHeight = Math.min(0.4, PADDLE_HEIGHT * WIDE_PADDLE_MULTIPLIER);
      paddles = {
        ...paddles,
        [collectorSide]: { ...paddles[collectorSide], height: newHeight },
      };
      activeEffects.push(effect);
      break;
    }
    case "shrink-opponent": {
      const opponent = getOpponentSide(collectorSide);
      const newHeight = Math.max(0.05, PADDLE_HEIGHT * SHRINK_OPPONENT_MULTIPLIER);
      paddles = {
        ...paddles,
        [opponent]: { ...paddles[opponent], height: newHeight },
      };
      activeEffects.push({ ...effect, side: opponent });
      break;
    }
    case "speed-ball": {
      ball = {
        ...ball,
        speed: ball.speed * SPEED_BALL_MULTIPLIER,
        vx: ball.vx * SPEED_BALL_MULTIPLIER,
        vy: ball.vy * SPEED_BALL_MULTIPLIER,
      };
      activeEffects.push(effect);
      break;
    }
    case "slow-ball": {
      ball = {
        ...ball,
        speed: ball.speed * SLOW_BALL_MULTIPLIER,
        vx: ball.vx * SLOW_BALL_MULTIPLIER,
        vy: ball.vy * SLOW_BALL_MULTIPLIER,
      };
      activeEffects.push(effect);
      break;
    }
    case "shield": {
      // Add shield on collector's side (or refresh if already active)
      const existingIdx = shields.findIndex((s) => s.side === collectorSide);
      if (existingIdx >= 0) {
        shields[existingIdx] = { side: collectorSide, active: true };
      } else {
        shields.push({ side: collectorSide, active: true });
      }
      // Shield doesn't expire by time — consumed on goal block
      break;
    }
    case "multi-ball": {
      // Spawn extra ball from current ball position with slightly different angle
      if (extraBalls.length < 2) {
        const angle = Math.atan2(ball.vy, ball.vx) + (Math.random() > 0.5 ? 0.5 : -0.5);
        extraBalls.push({
          x: ball.x,
          y: ball.y,
          vx: Math.cos(angle) * ball.speed,
          vy: Math.sin(angle) * ball.speed,
          speed: ball.speed,
        });
      }
      break;
    }
    case "invert-controls": {
      // Afflicts the opponent — inversion is applied at input time, no
      // state to revert on expiry
      const opponent = getOpponentSide(collectorSide);
      activeEffects.push({ ...effect, side: opponent });
      break;
    }
    case "curve-ball": {
      // Curve is applied per tick while active; side stores the collector
      // to determine curve direction
      activeEffects.push(effect);
      break;
    }
  }

  return {
    ...state,
    powerUps,
    activeEffects,
    paddles,
    ball,
    extraBalls: extraBalls.length > 0 ? extraBalls : undefined,
    shields: shields.length > 0 ? shields : undefined,
  };
}

// ─── Per-Tick Effect Queries (PONG-32) ──────────────────────

/** True while an invert-controls effect afflicts the given side. */
export function isControlInverted(state: GameState, side: PlayerSide): boolean {
  return (state.activeEffects ?? []).some(
    (e) => e.type === "invert-controls" && e.side === side,
  );
}

/**
 * Rotate the ball's velocity slightly while a curve-ball effect is active.
 * Speed magnitude is preserved — the ball curves instead of accelerating.
 */
export function applyCurveBall(ball: Ball, state: GameState): Ball {
  const effect = (state.activeEffects ?? []).find((e) => e.type === "curve-ball");
  if (!effect) return ball;

  const direction = effect.side === "left" ? 1 : -1;
  const angle = CURVE_BALL_ROTATION_PER_TICK * direction;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    ...ball,
    vx: ball.vx * cos - ball.vy * sin,
    vy: ball.vx * sin + ball.vy * cos,
  };
}

// ─── Effect Expiration ──────────────────────────────────────

export function tickEffects(state: GameState, now: number): GameState {
  const activeEffects = state.activeEffects ?? [];
  if (activeEffects.length === 0) return state;

  const expired = activeEffects.filter((e) => e.expiresAt <= now);
  const remaining = activeEffects.filter((e) => e.expiresAt > now);

  if (expired.length === 0) return state;

  let { paddles, ball } = state;

  for (const effect of expired) {
    switch (effect.type) {
      case "wide-paddle":
        // Revert to default height
        paddles = {
          ...paddles,
          [effect.side]: { ...paddles[effect.side], height: PADDLE_HEIGHT },
        };
        break;
      case "shrink-opponent":
        // Revert opponent's paddle to default
        paddles = {
          ...paddles,
          [effect.side]: { ...paddles[effect.side], height: PADDLE_HEIGHT },
        };
        break;
      case "speed-ball":
        // Revert ball speed
        ball = {
          ...ball,
          speed: ball.speed / SPEED_BALL_MULTIPLIER,
          vx: ball.vx / SPEED_BALL_MULTIPLIER,
          vy: ball.vy / SPEED_BALL_MULTIPLIER,
        };
        break;
      case "slow-ball":
        ball = {
          ...ball,
          speed: ball.speed / SLOW_BALL_MULTIPLIER,
          vx: ball.vx / SLOW_BALL_MULTIPLIER,
          vy: ball.vy / SLOW_BALL_MULTIPLIER,
        };
        break;
    }
  }

  return {
    ...state,
    activeEffects: remaining.length > 0 ? remaining : undefined,
    paddles,
    ball,
  };
}

// ─── Score Cleanup ──────────────────────────────────────────

/** Check if a shield blocks scoring on a side. Returns updated shields if consumed. */
export function checkShieldBlock(
  shields: Shield[] | undefined,
  scoringSide: PlayerSide,
): { blocked: boolean; shields: Shield[] | undefined } {
  if (!shields || shields.length === 0) {
    return { blocked: false, shields };
  }

  // Shield is on the defending side (opposite of who scored)
  const defendingSide = getOpponentSide(scoringSide);
  const shieldIdx = shields.findIndex((s) => s.side === defendingSide && s.active);

  if (shieldIdx < 0) {
    return { blocked: false, shields };
  }

  // Consume shield
  const updated = shields.filter((_, i) => i !== shieldIdx);
  return {
    blocked: true,
    shields: updated.length > 0 ? updated : undefined,
  };
}

/** Remove all power-ups and effects on score (clean slate for next round) */
export function cleanupOnScore(state: GameState): GameState {
  let { paddles } = state;

  // Revert all active effects
  for (const effect of state.activeEffects ?? []) {
    switch (effect.type) {
      case "wide-paddle":
      case "shrink-opponent":
        paddles = {
          ...paddles,
          [effect.side]: { ...paddles[effect.side], height: PADDLE_HEIGHT },
        };
        break;
    }
  }

  return {
    ...state,
    powerUps: undefined,
    activeEffects: undefined,
    extraBalls: undefined,
    // Keep shields — they persist across rounds
    paddles,
    ball: {
      ...state.ball,
      // Ball speed will be reset by normal score reset logic
    },
  };
}
