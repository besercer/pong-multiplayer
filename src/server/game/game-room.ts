import { v4 as uuid } from "uuid";
import { logger } from "../../lib/logger";
import type {
  AiDifficulty,
  FieldSize,
  GameMode,
  MapTheme,
  GameState,
  InputDirection,
  PlayerSide,
  PlayerSlot,
  Room,
  RoomStatus,
  ScoreLimit,
  TeamVariant,
} from "../../types/game";
import {
  BALL_INITIAL_SPEED,
  COUNTDOWN_SECONDS,
  SCORE_RESET_DELAY_MS,
  TICK_INTERVAL_MS,
} from "./constants";
import { AiPlayer } from "./ai-player";
import { RematchManager, REMATCH_TIMEOUT_MS } from "./rematch-manager";
import { ReplayRecorder, saveReplay } from "./replay-recorder";
import { notifyAchievementUnlocks } from "./achievements/notify";
import { saveMatchResult } from "./match-persistence";
import { createInitialBall, resetBall } from "./physics";
import { resetSpawnTimer } from "./powerups";
import type { ConnectedPlayer, ForceStartResult, Spectator } from "./game-room-types";
export type { GameRoomEvent } from "./game-room-types";
import type { EventCallback } from "./game-room-types";
import { DEFAULT_AI_DIFFICULTY } from "./game-room-types";
import {
  applyAiInputs,
  applyScore,
  createInitialGameState,
  processGameTick,
  type RoundStat,
} from "./game-room-tick";
import {
  getAvailableSlot,
  findPlayerBySlot,
  buildGameFinishData,
  buildRoomDto,
} from "./game-room-helpers";

// ─── GameRoom ────────────────────────────────────────────────

export class GameRoom {
  readonly id: string;
  readonly name: string;
  readonly creatorId: string;
  readonly creatorName: string;
  readonly scoreLimit: ScoreLimit;
  readonly fieldSize: FieldSize;
  readonly gameMode: GameMode;
  readonly aiDifficulty?: AiDifficulty;
  readonly teamVariant?: TeamVariant;
  readonly mapTheme: MapTheme;
  readonly advancedMode: boolean;
  /** Tournament rooms: the bracket decides the next match, no rematch voting */
  readonly suppressRematch: boolean;
  readonly createdAt: number;

  private status: RoomStatus = "waiting";
  private players: Map<string, ConnectedPlayer> = new Map();
  private gameState: GameState;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private countdownTimer: ReturnType<typeof setTimeout> | null = null;
  private startedAt: Date | null = null;
  private onEvent: EventCallback;
  private aiPlayers: Map<string, AiPlayer> = new Map();
  private readonly aiPlayerId: string = "ai-bot";

  // Spectators (read-only viewers)
  private spectators: Map<string, Spectator> = new Map();

  // Power-up spawn timer (per-room)
  private nextPowerUpSpawnTime = 0;

  // Rally & round tracking
  private currentRoundRallies = 0;
  private currentRoundStartedAt = 0;
  private roundStats: RoundStat[] = [];

  // Rematch voting (shared state machine, see rematch-manager.ts)
  private rematch: RematchManager;
  private scoreResetTimer: ReturnType<typeof setTimeout> | null = null;

  // Replay recording (PONG-34, ADR-0017)
  private replay = new ReplayRecorder();

  constructor(
    options: {
      name: string;
      creatorId: string;
      creatorName: string;
      scoreLimit: ScoreLimit;
      fieldSize?: FieldSize;
      gameMode?: GameMode;
      aiDifficulty?: AiDifficulty;
      teamVariant?: TeamVariant;
      mapTheme?: MapTheme;
      advancedMode?: boolean;
      suppressRematch?: boolean;
    },
    onEvent: EventCallback,
  ) {
    this.id = uuid();
    this.name = options.name;
    this.creatorId = options.creatorId;
    this.creatorName = options.creatorName;
    this.scoreLimit = options.scoreLimit;
    this.fieldSize = options.fieldSize ?? "standard";
    this.gameMode = options.gameMode ?? "1v1";
    this.aiDifficulty = options.aiDifficulty;
    this.teamVariant = options.teamVariant;
    this.mapTheme = options.mapTheme ?? "classic";
    this.advancedMode = options.advancedMode ?? false;
    this.suppressRematch = options.suppressRematch ?? false;
    this.createdAt = Date.now();
    this.onEvent = onEvent;

    this.gameState = createInitialGameState(this.gameMode, this.teamVariant, this.scoreLimit);

    this.rematch = new RematchManager(REMATCH_TIMEOUT_MS, {
      roomId: this.id,
      label: "Rematch",
      getVoterIds: () =>
        Array.from(this.players.values())
          .filter((p) => !this.aiPlayers.has(p.id))
          .map((p) => p.id),
      onStatus: (status) => this.broadcast("game:rematchStatus", status),
      onAllAccepted: () => this.startRematch(),
    });

    // AI bots are added on-demand via forceStart() to fill empty slots
  }

  private addAiBot(id: string, side: PlayerSide, slot: PlayerSlot): void {
    const difficulty = this.aiDifficulty ?? DEFAULT_AI_DIFFICULTY;
    const diffLabel = difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
    const ai = new AiPlayer(difficulty, side, slot);
    this.aiPlayers.set(id, ai);
    this.players.set(id, {
      id,
      userId: null,
      displayName: `Bot (${diffLabel})`,
      side,
      slot,
      isAnonymous: true,
      paddleColor: null,
      input: "none",
      sprint: false,
      targetY: null,
      send: () => {}, // No-op: bot doesn't receive messages
    });
  }

  // ─── Player Management ──────────────────────────────────

  addPlayer(
    id: string,
    displayName: string,
    isAnonymous: boolean,
    send: (event: string, payload: unknown) => void,
    userId: string | null = null,
    paddleColor: string | null = null,
  ): { side: PlayerSide; slot: PlayerSlot } | null {
    // Handle reconnection: player is already in this room (e.g., after page navigation)
    const existing = this.players.get(id);
    if (existing) {
      existing.send = send; // Update send function to use new WebSocket
      return { side: existing.side, slot: existing.slot };
    }

    if (this.status !== "waiting") return null;

    // Check capacity
    const maxHumans = this.gameMode === "2v2" ? 4 : 2;
    const humanCount = Array.from(this.players.values()).filter((p) => !this.aiPlayers.has(p.id)).length;
    if (humanCount >= maxHumans) return null;

    const slot = getAvailableSlot(this.gameMode, this.players);
    if (!slot) return null;

    const side: PlayerSide = slot === "left" || slot === "leftFront" || slot === "leftBack" ? "left" : "right";

    this.players.set(id, {
      id,
      userId,
      displayName,
      side,
      slot,
      isAnonymous,
      paddleColor,
      input: "none",
      sprint: false,
      targetY: null,
      send,
    });

    this.onEvent({ type: "updated", room: this.toRoom() });

    // Notify all players in room about roster change
    this.broadcast("game:roomUpdated", this.toRoom());

    // Auto-start when room is full (all human slots filled)
    if (this.gameMode === "2v2") {
      if (this.players.size === 4) {
        this.startCountdown();
      }
    } else {
      // 1v1: start when both players join
      if (this.players.size === 2) {
        this.startCountdown();
      }
    }

    return { side, slot };
  }

  removePlayer(id: string): void {
    const player = this.players.get(id);
    if (!player) return;

    this.players.delete(id);

    if (this.status === "playing") {
      // AI rooms: just stop the game and clean up (no win for bot)
      if (this.aiPlayers.size > 0) {
        this.stopGameLoop();
        this.status = "finished";
        this.gameState.phase = "finished";
        this.onEvent({ type: "finished", roomId: this.id });
      } else {
        // Opponent wins by forfeit
        this.stopGameLoop();
        const winner = player.side === "left" ? "right" : "left";
        this.finishGame(winner);
      }
    } else if (this.status === "waiting") {
      const humanCount = Array.from(this.players.values()).filter((p) => !this.aiPlayers.has(p.id)).length;
      if (humanCount === 0) {
        // No humans left: delete the room
        this.onEvent({ type: "deleted", roomId: this.id });
      } else {
        this.onEvent({ type: "updated", room: this.toRoom() });
        // Notify remaining players about roster change
        this.broadcast("game:roomUpdated", this.toRoom());
      }
    }
  }

  hasPlayer(id: string): boolean {
    return this.players.has(id);
  }

  hasSpectator(id: string): boolean {
    return this.spectators.has(id);
  }

  isEmpty(): boolean {
    if (this.aiPlayers.size > 0) {
      return Array.from(this.players.values()).every((p) => this.aiPlayers.has(p.id));
    }
    return this.players.size === 0;
  }

  getStatus(): RoomStatus {
    return this.status;
  }

  get spectatorCount(): number {
    return this.spectators.size;
  }

  // ─── Spectator Management ─────────────────────────────────

  addSpectator(
    id: string,
    displayName: string,
    send: (event: string, payload: unknown) => void,
  ): boolean {
    if (this.spectators.has(id)) {
      this.spectators.get(id)!.send = send;
      return true;
    }

    this.spectators.set(id, { id, displayName, send });
    this.broadcastSpectatorCount();
    return true;
  }

  removeSpectator(id: string): void {
    this.spectators.delete(id);
    this.broadcastSpectatorCount();
  }

  private broadcastSpectatorCount(): void {
    const count = this.spectators.size;
    this.broadcast("game:spectatorCount", { count });
    // Also notify spectators themselves
    for (const spec of this.spectators.values()) {
      spec.send("game:spectatorCount", { count });
    }
  }

  // ─── Paddle Color ───────────────────────────────────────

  setPaddleColor(playerId: string, color: string): void {
    const player = this.players.get(playerId);
    if (!player) return;
    player.paddleColor = color;
    // Notify all players about the updated roster
    this.broadcast("game:roomUpdated", this.toRoom());
    this.onEvent({ type: "updated", room: this.toRoom() });
  }

  // ─── Slot Swap (2v2) ───────────────────────────────────

  swapSlot(playerId: string, targetSlot: PlayerSlot): { side: PlayerSide; slot: PlayerSlot } | null {
    if (this.status !== "waiting") return null;
    if (this.gameMode !== "2v2") return null;

    const player = this.players.get(playerId);
    if (!player) return null;

    // Can't swap to own slot
    if (player.slot === targetSlot) return null;

    // Check if target slot is occupied
    const occupant = findPlayerBySlot(this.players,targetSlot);
    if (occupant) return null; // Slot taken

    // Move player to new slot
    const newSide: PlayerSide = targetSlot === "leftBack" || targetSlot === "leftFront" ? "left" : "right";
    player.slot = targetSlot;
    player.side = newSide;

    // Notify player of their new slot
    player.send("game:slotChanged", { side: newSide, slot: targetSlot });

    // Broadcast updated roster
    this.broadcast("game:roomUpdated", this.toRoom());
    this.onEvent({ type: "updated", room: this.toRoom() });

    return { side: newSide, slot: targetSlot };
  }

  // ─── Rematch ───────────────────────────────────────────

  voteRematch(playerId: string, accept: boolean): void {
    if (this.suppressRematch) return;
    if (this.status !== "finished") return;
    if (!this.players.has(playerId)) return;
    if (this.aiPlayers.has(playerId)) return; // AI doesn't vote

    this.rematch.vote(playerId, accept);
  }

  private startRematch(): void {
    logger.info({ roomId: this.id }, "Rematch accepted — resetting game");

    // Reset game state
    this.replay.reset();
    this.status = "waiting";
    this.gameState = createInitialGameState(this.gameMode, this.teamVariant, this.scoreLimit);
    this.roundStats = [];
    this.currentRoundRallies = 0;
    this.currentRoundStartedAt = 0;
    this.startedAt = null;

    // Reset all player inputs
    for (const player of this.players.values()) {
      player.input = "none";
      player.sprint = false;
      player.targetY = null;
    }

    // Cancel any pending room cleanup (race condition: cleanup fires during rematch countdown)
    this.onEvent({ type: "restarted", roomId: this.id });

    // Notify clients
    this.broadcast("game:rematchStart", {});

    // Start countdown immediately (all players are already connected)
    this.status = "playing"; // prevent addPlayer auto-start logic
    this.startCountdown();

    this.onEvent({ type: "updated", room: this.toRoom() });
  }

  // ─── Input Handling ─────────────────────────────────────

  handleInput(playerId: string, direction: InputDirection, sprint?: boolean, targetY?: number): void {
    const player = this.players.get(playerId);
    if (!player) return;

    player.input = direction;
    player.sprint = sprint ?? false;
    player.targetY = targetY ?? null;
  }

  // ─── Force Start (fill empty slots with AI) ────────────

  forceStart(requesterId: string): ForceStartResult {
    if (this.status !== "waiting") return { ok: false, reason: "not_waiting" };
    if (requesterId !== this.creatorId) return { ok: false, reason: "not_creator" };

    // Must have at least 1 human player
    const humanCount = Array.from(this.players.values()).filter((p) => !this.aiPlayers.has(p.id)).length;
    if (humanCount === 0) return { ok: false, reason: "no_players" };

    // Fill empty slots with AI bots
    if (this.gameMode === "2v2") {
      const slots: Array<{ id: string; side: PlayerSide; slot: PlayerSlot }> = [
        { id: "ai-bot-lb", side: "left", slot: "leftBack" },
        { id: "ai-bot-rb", side: "right", slot: "rightBack" },
        { id: "ai-bot-lf", side: "left", slot: "leftFront" },
        { id: "ai-bot-rf", side: "right", slot: "rightFront" },
      ];
      for (const { id, side, slot } of slots) {
        if (!findPlayerBySlot(this.players,slot)) {
          this.addAiBot(id, side, slot);
        }
      }
    } else if (this.gameMode === "1v1") {
      // Fill empty side with AI bot
      if (!findPlayerBySlot(this.players,"left")) {
        this.addAiBot("ai-bot", "left", "left");
      } else if (!findPlayerBySlot(this.players,"right")) {
        this.addAiBot("ai-bot", "right", "right");
      }
    }

    this.onEvent({ type: "updated", room: this.toRoom() });
    this.startCountdown();
    return { ok: true };
  }

  // ─── Game Lifecycle ─────────────────────────────────────

  private startCountdown(): void {
    this.gameState.phase = "countdown";
    this.gameState.countdown = COUNTDOWN_SECONDS;

    // Broadcast initial game state so clients get paddles2v2 positions
    // before the first tick (fixes 2v2 paddle rendering during countdown)
    this.broadcast("game:state", this.gameState);
    this.broadcast("game:countdown", { seconds: COUNTDOWN_SECONDS });

    let remaining = COUNTDOWN_SECONDS;
    this.countdownTimer = setInterval(() => {
      remaining--;
      this.gameState.countdown = remaining;

      if (remaining <= 0) {
        if (this.countdownTimer) clearInterval(this.countdownTimer);
        this.countdownTimer = null;
        this.startPlaying();
      } else {
        this.broadcast("game:countdown", { seconds: remaining });
      }
    }, 1000);
  }

  private startPlaying(): void {
    this.broadcast("game:countdown", { seconds: 0 });
    this.status = "playing";
    this.gameState.phase = "playing";
    this.gameState.ball = createInitialBall();
    this.gameState.ball.speed = BALL_INITIAL_SPEED;
    this.startedAt = new Date();
    this.currentRoundStartedAt = Date.now();
    this.currentRoundRallies = 0;

    // Initialize power-up spawn timer
    if (this.advancedMode) {
      this.nextPowerUpSpawnTime = resetSpawnTimer(Date.now());
    }

    this.onEvent({ type: "started", roomId: this.id });
    this.startGameLoop();
  }

  private startGameLoop(): void {
    this.tickTimer = setInterval(() => this.tick(), TICK_INTERVAL_MS);
  }

  private stopGameLoop(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private tick(): void {
    if (this.gameState.phase !== "playing") return;

    // Apply AI inputs
    applyAiInputs(this.aiPlayers, this.players, this.gameState);

    // Collect player inputs for tick computation
    const playerInputs = Array.from(this.players.values()).map((p) => ({
      side: p.side,
      slot: p.slot,
      input: p.input,
      sprint: p.sprint,
      targetY: p.targetY,
    }));

    // Process game tick (physics, collisions, power-ups, scoring detection)
    const result = processGameTick(
      this.gameState,
      playerInputs,
      this.gameMode,
      this.advancedMode,
      this.teamVariant,
      this.nextPowerUpSpawnTime,
      this.currentRoundRallies,
    );

    this.gameState = result.state;
    this.nextPowerUpSpawnTime = result.nextPowerUpSpawnTime;
    this.currentRoundRallies = result.currentRoundRallies;

    if (result.action.type === "scored") {
      this.handleScore(result.action.scorer);
      return;
    }

    // Shield blocked or normal continue: broadcast current state
    this.gameState.tick++;
    this.broadcast("game:state", this.gameState);
    this.replay.record(this.gameState);
  }

  private handleScore(scorer: PlayerSide): void {
    const scoreResult = applyScore(
      this.gameState,
      scorer,
      this.advancedMode,
      this.roundStats,
      this.currentRoundRallies,
      this.currentRoundStartedAt,
    );
    this.gameState = scoreResult.state;
    this.roundStats.push(scoreResult.roundStat);

    const { left, right } = this.gameState.score;

    this.broadcast("game:score", { left, right, scorer });

    // Check for game over
    if (left >= this.scoreLimit || right >= this.scoreLimit) {
      const winner: PlayerSide = left >= this.scoreLimit ? "left" : "right";
      this.stopGameLoop();
      this.finishGame(winner);
      return;
    }

    // Reset ball after delay — aim at the player who was scored on
    this.gameState.phase = "paused";
    this.scoreResetTimer = setTimeout(() => {
      this.scoreResetTimer = null;
      if (this.status !== "playing") return;
      const aimAt: PlayerSide = scorer === "left" ? "right" : "left";
      this.gameState.ball = resetBall(aimAt);
      this.gameState.ball.speed = BALL_INITIAL_SPEED;
      this.gameState.phase = "playing";
      this.currentRoundRallies = 0;
      this.currentRoundStartedAt = Date.now();
      this.gameState.tick++;
      this.broadcast("game:state", this.gameState);
    }, SCORE_RESET_DELAY_MS);
  }

  private finishGame(winner: PlayerSide): void {
    this.status = "finished";
    this.gameState.phase = "finished";

    const finishData = buildGameFinishData(
      this.id, winner, this.gameState.score,
      this.roundStats, this.startedAt, this.players,
    );

    const winnerPlayer = Array.from(this.players.values()).find((p) => p.side === winner);

    this.broadcast("game:over", finishData.payload);
    this.onEvent({ type: "finished", roomId: this.id, winnerPlayerId: winnerPlayer?.id });

    const endedAt = new Date();
    // Detach synchronously — a rematch may reset the recorder before the
    // async persistence below resolves (ADR-0017)
    const replaySnapshots = this.replay.detach();
    saveMatchResult({
      scoreLimit: this.scoreLimit,
      gameMode: this.gameMode,
      winner,
      finalScore: { left: this.gameState.score.left, right: this.gameState.score.right },
      players: finishData.matchPlayers,
      startedAt: this.startedAt ?? endedAt,
      endedAt,
      rounds: this.roundStats,
      totalRallies: finishData.totalRallies,
      durationMs: finishData.durationMs,
    }).then((outcome) => {
      if (outcome) {
        void saveReplay(replaySnapshots, outcome.matchId, {
          mapTheme: this.mapTheme,
          gameMode: this.gameMode,
          scoreLimit: this.scoreLimit,
          players: finishData.matchPlayers.map((p) => ({
            side: p.side,
            displayName: p.displayName,
          })),
        });
        this.broadcast("game:matchSaved", {
          matchId: outcome.matchId,
          ...(outcome.ratings
            ? {
                ratings: outcome.ratings.map(({ playerId, displayName, before, after }) => ({
                  playerId,
                  displayName,
                  before,
                  after,
                })),
              }
            : {}),
        });
        notifyAchievementUnlocks(this.players, outcome.achievements);
      }
    }).catch((err: unknown) => {
      logger.error(
        { roomId: this.id, err: err instanceof Error ? err.message : String(err) },
        "Failed to persist match result",
      );
    });

    if (!this.suppressRematch) {
      this.rematch.init();
    }
  }

  // ─── Broadcasting ───────────────────────────────────────

  private broadcast(event: string, payload: unknown): void {
    for (const player of this.players.values()) {
      player.send(event, payload);
    }
    // Also broadcast to spectators
    for (const spec of this.spectators.values()) {
      spec.send(event, payload);
    }
  }

  // ─── Serialization ─────────────────────────────────────

  toRoom(): Room {
    return buildRoomDto({
      id: this.id,
      name: this.name,
      creatorId: this.creatorId,
      creatorName: this.creatorName,
      scoreLimit: this.scoreLimit,
      fieldSize: this.fieldSize,
      gameMode: this.gameMode,
      aiDifficulty: this.aiDifficulty,
      teamVariant: this.teamVariant,
      mapTheme: this.mapTheme,
      advancedMode: this.advancedMode,
      status: this.status,
      createdAt: this.createdAt,
      players: this.players,
      spectatorCount: this.spectators.size,
    });
  }

  // ─── Cleanup ────────────────────────────────────────────

  destroy(): void {
    this.stopGameLoop();
    this.rematch.destroy();
    this.replay.reset();
    if (this.scoreResetTimer) {
      clearTimeout(this.scoreResetTimer);
      this.scoreResetTimer = null;
    }
    this.players.clear();
  }

}
