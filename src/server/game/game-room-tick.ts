// ─── Game Room Tick Logic ─────────────────────────────────────
// Pure tick computation for the rectangular pong game.
// No class coupling — takes state + inputs, returns results.

import type {
  GameMode,
  GameState,
  InputDirection,
  Paddles2v2,
  PlayerSide,
  PlayerSlot,
  ScoreLimit,
  TeamVariant,
} from "../../types/game";
import type { AiPlayer } from "./ai-player";
import {
  COUNTDOWN_SECONDS,
  DEFAULT_PADDLE_Y,
  PADDLE_HEIGHT,
  SPLIT_ZONE_BACK_Y,
  SPLIT_ZONE_FRONT_Y,
} from "./constants";
import {
  checkPaddleCollision,
  checkPaddleCollision2v2,
  checkScoring,
  checkWallCollision,
  moveBall,
  movePaddle,
  movePaddleInZone,
  movePaddleToTarget,
} from "./physics";
import {
  trySpawnPowerUp,
  checkPowerUpCollision,
  getCollectorSide,
  applyPowerUp,
  tickEffects,
  checkShieldBlock,
  cleanupOnScore,
  isControlInverted,
  applyCurveBall,
} from "./powerups";

// ─── Types ───────────────────────────────────────────────────

function invertDirection(input: InputDirection): InputDirection {
  if (input === "up") return "down";
  if (input === "down") return "up";
  return input;
}

/** Minimal player input data needed for tick computation */
export interface PlayerTickInput {
  side: PlayerSide;
  slot: PlayerSlot;
  input: InputDirection;
  sprint: boolean;
  targetY: number | null;
}

/** Result action from a single game tick */
export type TickAction =
  | { type: "continue" }
  | { type: "scored"; scorer: PlayerSide }
  | { type: "shieldBlocked" };

/** Full result of a single game tick */
export interface TickResult {
  /** Updated game state (may be a new object if power-ups replaced it) */
  state: GameState;
  /** What happened during this tick */
  action: TickAction;
  /** Updated power-up spawn time */
  nextPowerUpSpawnTime: number;
  /** Updated rally count for current round */
  currentRoundRallies: number;
}

// ─── AI Input ────────────────────────────────────────────────

/** Apply AI decision-making — mutates player input fields */
export function applyAiInputs(
  aiPlayers: ReadonlyMap<string, AiPlayer>,
  players: Map<string, { input: InputDirection }>,
  gameState: GameState,
): void {
  for (const [aiId, aiPlayer] of aiPlayers) {
    const bot = players.get(aiId);
    if (bot) {
      bot.input = aiPlayer.getInput(gameState);
    }
  }
}

// ─── Paddle Input ────────────────────────────────────────────

/** Apply paddle movement for 2v2 mode — mutates paddles2v2 */
export function apply2v2PaddleInputs(
  paddles2v2: Paddles2v2,
  playerInputs: Iterable<PlayerTickInput>,
  teamVariant?: TeamVariant,
): void {
  const isSplitZone = teamVariant === "split-zone";
  const validSlots = new Set<string>(["leftBack", "leftFront", "rightFront", "rightBack"]);

  for (const player of playerInputs) {
    const slot = player.slot;
    if (!validSlots.has(slot)) continue;

    const slotKey = slot as keyof Paddles2v2;
    const paddle = paddles2v2[slotKey];

    let zoneMin = 0;
    let zoneMax = 1;
    if (isSplitZone) {
      if (slot === "leftBack" || slot === "rightBack") {
        zoneMin = 0;
        zoneMax = 0.5;
      } else {
        zoneMin = 0.5;
        zoneMax = 1;
      }
    }

    if (player.targetY !== null) {
      paddles2v2[slotKey] = movePaddleToTarget(paddle, player.targetY, zoneMin, zoneMax);
    } else if (isSplitZone) {
      paddles2v2[slotKey] = movePaddleInZone(paddle, player.input, player.sprint, zoneMin, zoneMax);
    } else {
      paddles2v2[slotKey] = movePaddle(paddle, player.input, player.sprint);
    }
  }
}

// ─── Tick Computation ────────────────────────────────────────

/**
 * Process one game tick: paddle inputs, ball physics, power-ups, scoring.
 * Returns updated state and what action occurred.
 */
export function processGameTick(
  state: GameState,
  playerInputs: PlayerTickInput[],
  gameMode: GameMode,
  advancedMode: boolean,
  teamVariant: TeamVariant | undefined,
  nextPowerUpSpawnTime: number,
  currentRoundRallies: number,
): TickResult {
  // 1. Apply paddle inputs — an invert-controls effect flips the afflicted
  // side's direction and mirrors its pointer target (PONG-32)
  const effectiveInputs = playerInputs.map((player) =>
    isControlInverted(state, player.side)
      ? {
          ...player,
          input: invertDirection(player.input),
          targetY: player.targetY !== null ? 1 - player.targetY : null,
        }
      : player,
  );

  if (gameMode === "2v2" && state.paddles2v2) {
    apply2v2PaddleInputs(state.paddles2v2, effectiveInputs, teamVariant);
  } else {
    for (const player of effectiveInputs) {
      const paddle = state.paddles[player.side];
      if (player.targetY !== null) {
        state.paddles[player.side] = movePaddleToTarget(paddle, player.targetY);
      } else {
        state.paddles[player.side] = movePaddle(paddle, player.input, player.sprint);
      }
    }
  }

  // 2. Move ball (curve-ball rotates velocity while active)
  let ball = moveBall(advancedMode ? applyCurveBall(state.ball, state) : state.ball);

  // 3. Wall collision
  ball = checkWallCollision(ball);

  // 4. Paddle collision (track rallies via vx direction change)
  const prevVx = ball.vx;
  if (gameMode === "2v2" && state.paddles2v2) {
    ball = checkPaddleCollision2v2(ball, state.paddles2v2, teamVariant === "split-zone");
  } else {
    ball = checkPaddleCollision(ball, state.paddles);
  }
  if (Math.sign(ball.vx) !== Math.sign(prevVx) && prevVx !== 0) {
    currentRoundRallies++;
  }

  // 5. Power-up logic (advanced mode only)
  if (advancedMode) {
    const now = Date.now();

    // Spawn power-ups
    const spawnResult = trySpawnPowerUp(state, now, nextPowerUpSpawnTime);
    state = spawnResult.state;
    nextPowerUpSpawnTime = spawnResult.nextSpawnTime;

    // Check ball collision with power-ups (main ball)
    if (state.powerUps && state.powerUps.length > 0) {
      const collected = checkPowerUpCollision(ball, state.powerUps);
      if (collected) {
        const collectorSide = getCollectorSide(ball);
        state = applyPowerUp(state, collected, collectorSide, now);
        ball = state.ball;
      }
    }

    // Check extra balls collision with power-ups
    if (state.extraBalls && state.powerUps) {
      for (const extraBall of state.extraBalls) {
        const collected = checkPowerUpCollision(extraBall, state.powerUps ?? []);
        if (collected) {
          const collectorSide = getCollectorSide(extraBall);
          state = applyPowerUp(state, collected, collectorSide, now);
        }
      }
    }

    // Tick effect expirations
    state = tickEffects(state, now);
  }

  // 6. Check scoring (main ball)
  const scorer = checkScoring(ball);
  if (scorer) {
    if (advancedMode) {
      const shieldResult = checkShieldBlock(state.shields, scorer);
      if (shieldResult.blocked) {
        state.shields = shieldResult.shields;
        ball = { ...ball, vx: -ball.vx, x: ball.x + (scorer === "left" ? 0.02 : -0.02) };
        state.ball = ball;
        return { state, action: { type: "shieldBlocked" }, nextPowerUpSpawnTime, currentRoundRallies };
      }
    }
    state.ball = ball;
    return { state, action: { type: "scored", scorer }, nextPowerUpSpawnTime, currentRoundRallies };
  }

  // 7. Check scoring for extra balls
  if (advancedMode && state.extraBalls) {
    const remainingBalls = [];
    for (const eb of state.extraBalls) {
      let ebMoved = moveBall(eb);
      ebMoved = checkWallCollision(ebMoved);
      if (gameMode === "2v2" && state.paddles2v2) {
        ebMoved = checkPaddleCollision2v2(ebMoved, state.paddles2v2, teamVariant === "split-zone");
      } else {
        ebMoved = checkPaddleCollision(ebMoved, state.paddles);
      }
      const ebScorer = checkScoring(ebMoved);
      if (ebScorer) {
        const shieldResult = checkShieldBlock(state.shields, ebScorer);
        if (shieldResult.blocked) {
          state.shields = shieldResult.shields;
          remainingBalls.push({ ...ebMoved, vx: -ebMoved.vx });
          continue;
        }
        state.extraBalls = remainingBalls.length > 0 ? remainingBalls : undefined;
        state.ball = ball;
        return { state, action: { type: "scored", scorer: ebScorer }, nextPowerUpSpawnTime, currentRoundRallies };
      }
      remainingBalls.push(ebMoved);
    }
    state.extraBalls = remainingBalls.length > 0 ? remainingBalls : undefined;
  }

  // 8. Update ball + rallies
  state.ball = ball;
  state.rallies = currentRoundRallies;

  return { state, action: { type: "continue" }, nextPowerUpSpawnTime, currentRoundRallies };
}

// ─── Score Handling ──────────────────────────────────────────

export interface RoundStat {
  roundNumber: number;
  rallies: number;
  durationMs: number;
  scorerSide: PlayerSide;
}

/** Record round stats and apply score cleanup. Returns updated state. */
export function applyScore(
  state: GameState,
  scorer: PlayerSide,
  advancedMode: boolean,
  roundStats: RoundStat[],
  currentRoundRallies: number,
  currentRoundStartedAt: number,
): { state: GameState; roundStat: RoundStat } {
  const roundDuration = Date.now() - currentRoundStartedAt;
  const roundStat: RoundStat = {
    roundNumber: roundStats.length + 1,
    rallies: currentRoundRallies,
    durationMs: roundDuration,
    scorerSide: scorer,
  };

  if (advancedMode) {
    state = cleanupOnScore(state);
  }

  state.score[scorer]++;
  return { state, roundStat };
}

// ─── Initial State ───────────────────────────────────────────

/** Create the initial game state for a room */
export function createInitialGameState(
  gameMode: GameMode,
  teamVariant: TeamVariant | undefined,
  scoreLimit: ScoreLimit,
): GameState {
  const state: GameState = {
    phase: "countdown",
    tick: 0,
    ball: { x: 0.5, y: 0.5, vx: 0, vy: 0, speed: 0 },
    paddles: {
      left: { y: 0.5, height: PADDLE_HEIGHT },
      right: { y: 0.5, height: PADDLE_HEIGHT },
    },
    score: { left: 0, right: 0, limit: scoreLimit },
    countdown: COUNTDOWN_SECONDS,
    rallies: 0,
  };

  if (gameMode === "2v2") {
    const isSplit = teamVariant === "split-zone";
    state.paddles2v2 = {
      leftBack: { y: isSplit ? SPLIT_ZONE_BACK_Y : DEFAULT_PADDLE_Y, height: PADDLE_HEIGHT },
      leftFront: { y: isSplit ? SPLIT_ZONE_FRONT_Y : DEFAULT_PADDLE_Y, height: PADDLE_HEIGHT },
      rightFront: { y: isSplit ? SPLIT_ZONE_FRONT_Y : DEFAULT_PADDLE_Y, height: PADDLE_HEIGHT },
      rightBack: { y: isSplit ? SPLIT_ZONE_BACK_Y : DEFAULT_PADDLE_Y, height: PADDLE_HEIGHT },
    };
  }

  return state;
}
