// ─── Polygon Game Room ──────────────────────────────────────
// Server-side game room for the polygon "Everyone vs Everyone" mode.
// Manages tick loop, player lifecycle, elimination, polygon reshaping.

import { v4 as uuid } from "uuid";
import { logger } from "../../../lib/logger";
import { AI_PADDLE_COLORS } from "../../../lib/constants";
import type {
  AiDifficulty,
  InputDirection,
  MapTheme,
  PolygonGameState,
  PolygonGeometry,
  PolygonPlayerState,
  Room,
  RoomStatus,
  ScoreLimit,
} from "../../../types/game";
import { createPolygon, shrinkPolygon } from "./geometry";
import { createInitialBall, resetBallTowardSide } from "./physics";
import {
  COUNTDOWN_SECONDS,
  POLY_ELIMINATION_PAUSE_MS,
  POLYGON_MIN_SIDES,
  SCORE_RESET_DELAY_MS,
  TICK_INTERVAL_MS,
} from "./constants";
import { PolygonAiPlayer } from "./polygon-ai";
import { RematchManager, REMATCH_TIMEOUT_MS } from "../rematch-manager";
import { notifyAchievementUnlocks } from "../achievements/notify";
import { saveMatchResult } from "../match-persistence";
import type { ConnectedPolygonPlayer, PolygonSpectator } from "./polygon-game-room-types";
import type { ForceStartResult } from "../game-room-types";
import { DEFAULT_AI_DIFFICULTY } from "../game-room-types";
export type { PolygonGameRoomEvent } from "./polygon-game-room-types";
import type { PolygonEventCallback } from "./polygon-game-room-types";
import {
  applyPolygonAiInputs,
  buildPolygonPlayerStates,
  createInitialPolygonState,
  processPolygonTick,
} from "./polygon-game-room-tick";
import {
  getAvailableSideIndex,
  buildPolygonFinishData,
  applyRedistribution,
  buildPolygonRoomDto,
  type EliminationEntry,
} from "./polygon-game-room-helpers";

// ─── PolygonGameRoom ─────────────────────────────────────────

export class PolygonGameRoom {
  readonly id: string;
  readonly name: string;
  readonly creatorId: string;
  readonly creatorName: string;
  readonly scoreLimit: ScoreLimit; // = elimination threshold
  readonly maxPlayers: number;
  readonly aiDifficulty?: AiDifficulty;
  readonly mapTheme: MapTheme;
  readonly advancedMode: boolean;
  readonly createdAt: number;

  // Always "polygon" for this room type
  readonly gameMode = "polygon" as const;

  private status: RoomStatus = "waiting";
  private players: Map<string, ConnectedPolygonPlayer> = new Map();
  private spectators: Map<string, PolygonSpectator> = new Map();
  private aiPlayers: Map<string, PolygonAiPlayer> = new Map();

  // Game state
  private polygon: PolygonGeometry;
  private gameState: PolygonGameState;
  private eliminationOrder: EliminationEntry[] = [];

  // Derived from player state — always in sync, no separate tracking needed
  private get wallSides(): Set<number> {
    return new Set(
      this.gameState.players
        .filter((p) => p.eliminated && p.sideIndex >= 0)
        .map((p) => p.sideIndex),
    );
  }

  // Timers
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private startedAt: Date | null = null;
  private onEvent: PolygonEventCallback;

  // Rally tracking
  private currentRoundRallies = 0;
  private totalRallies = 0;

  // Rematch voting (shared state machine, see ../rematch-manager.ts)
  private rematch: RematchManager;
  // Elimination pause / ball-reset pause — only one active at a time
  private pauseTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    options: {
      name: string;
      creatorId: string;
      creatorName: string;
      scoreLimit: ScoreLimit;
      maxPlayers: number;
      aiDifficulty?: AiDifficulty;
      mapTheme?: MapTheme;
      advancedMode?: boolean;
    },
    onEvent: PolygonEventCallback,
  ) {
    this.id = uuid();
    this.name = options.name;
    this.creatorId = options.creatorId;
    this.creatorName = options.creatorName;
    this.scoreLimit = options.scoreLimit;
    this.maxPlayers = Math.max(3, Math.min(8, options.maxPlayers));
    this.aiDifficulty = options.aiDifficulty;
    this.mapTheme = options.mapTheme ?? "classic";
    this.advancedMode = options.advancedMode ?? false;
    this.createdAt = Date.now();
    this.onEvent = onEvent;

    // Initial polygon matches maxPlayers
    this.polygon = createPolygon(this.maxPlayers);
    this.gameState = createInitialPolygonState(this.polygon, this.players, this.scoreLimit);

    this.rematch = new RematchManager(REMATCH_TIMEOUT_MS, {
      roomId: this.id,
      label: "Polygon rematch",
      getVoterIds: () =>
        Array.from(this.players.values())
          .filter((p) => !this.aiPlayers.has(p.id))
          .map((p) => p.id),
      onStatus: (status) => this.broadcast("game:rematchStatus", status),
      onAllAccepted: () => this.startRematch(),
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
  ): { sideIndex: number } | null {
    // Handle reconnection
    const existing = this.players.get(id);
    if (existing) {
      existing.send = send;
      return { sideIndex: existing.sideIndex };
    }

    if (this.status !== "waiting") return null;

    // Check capacity
    const humanCount = Array.from(this.players.values()).filter((p) => !this.aiPlayers.has(p.id)).length;
    if (humanCount >= this.maxPlayers) return null;

    // Find next available side
    const sideIndex = this.getAvailableSideIndex();
    if (sideIndex === null) return null;

    this.players.set(id, {
      id,
      userId,
      displayName,
      sideIndex,
      isAnonymous,
      paddleColor,
      input: "none",
      sprint: false,
      targetPos: null,
      send,
    });

    // Update game state players list
    this.syncPlayers();

    this.onEvent({ type: "updated", room: this.toRoom() });
    this.broadcast("game:roomUpdated", this.toRoom());

    return { sideIndex };
  }

  removePlayer(id: string): void {
    const player = this.players.get(id);
    if (!player) return;

    this.players.delete(id);
    this.aiPlayers.delete(id);

    if (this.status === "playing") {
      // During gameplay: if only AI remain, stop the game
      const humanCount = Array.from(this.players.values()).filter((p) => !this.aiPlayers.has(p.id)).length;
      if (humanCount === 0) {
        this.stopGameLoop();
        this.status = "finished";
        this.gameState.phase = "finished";
        this.onEvent({ type: "finished", roomId: this.id });
      }
      // Otherwise, game continues (disconnected player's side becomes a wall)
    } else if (this.status === "waiting") {
      const humanCount = Array.from(this.players.values()).filter((p) => !this.aiPlayers.has(p.id)).length;
      if (humanCount === 0) {
        this.onEvent({ type: "deleted", roomId: this.id });
      } else {
        this.syncPlayers();
        this.onEvent({ type: "updated", room: this.toRoom() });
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
    for (const spec of this.spectators.values()) {
      spec.send("game:spectatorCount", { count });
    }
  }

  // ─── Paddle Color ───────────────────────────────────────

  setPaddleColor(playerId: string, color: string): void {
    const player = this.players.get(playerId);
    if (!player) return;
    player.paddleColor = color;
    this.syncPlayers();
    this.broadcast("game:roomUpdated", this.toRoom());
    this.onEvent({ type: "updated", room: this.toRoom() });
  }

  // ─── Input Handling ─────────────────────────────────────

  handleInput(playerId: string, direction: InputDirection, sprint?: boolean, targetPos?: number): void {
    const player = this.players.get(playerId);
    if (!player) return;

    player.input = direction;
    player.sprint = sprint ?? false;
    player.targetPos = targetPos ?? null;
  }

  // ─── Rematch ───────────────────────────────────────────

  voteRematch(playerId: string, accept: boolean): void {
    if (this.status !== "finished") return;
    if (!this.players.has(playerId)) return;
    if (this.aiPlayers.has(playerId)) return;

    this.rematch.vote(playerId, accept);
  }

  private startRematch(): void {
    logger.info({ roomId: this.id }, "Polygon rematch accepted — resetting");

    // Reset all state
    this.polygon = createPolygon(this.maxPlayers);
    this.wallSides.clear();
    this.eliminationOrder = [];
    this.totalRallies = 0;
    this.currentRoundRallies = 0;
    this.startedAt = null;

    // Reassign side indices
    let sideIdx = 0;
    for (const player of this.players.values()) {
      player.sideIndex = sideIdx++;
      player.input = "none";
      player.sprint = false;
      player.targetPos = null;
    }

    // Update AI side indices
    for (const [aiId, aiPlayer] of this.aiPlayers) {
      const cp = this.players.get(aiId);
      if (cp) {
        aiPlayer.updateSideIndex(cp.sideIndex);
      }
    }

    this.gameState = createInitialPolygonState(this.polygon, this.players, this.scoreLimit);
    this.status = "playing";

    this.broadcast("game:rematchStart", {});
    this.startCountdown();

    // Cancel the pending finished-room cleanup — without this the fresh
    // rematch game is destroyed 5s after the previous game ended (#249)
    this.onEvent({ type: "restarted", roomId: this.id });
    this.onEvent({ type: "updated", room: this.toRoom() });
  }

  // ─── Force Start (fill empty sides with AI) ────────────

  forceStart(requesterId: string, desiredPlayers?: number): ForceStartResult {
    if (this.status !== "waiting") return { ok: false, reason: "not_waiting" };
    if (requesterId !== this.creatorId) return { ok: false, reason: "not_creator" };

    const humanCount = Array.from(this.players.values()).filter((p) => !this.aiPlayers.has(p.id)).length;
    if (humanCount === 0) return { ok: false, reason: "no_players" };

    // Clamp desiredPlayers to valid range [max(3, humanCount), maxPlayers]
    const targetCount = Math.max(
      3,
      Math.min(this.maxPlayers, desiredPlayers ?? this.maxPlayers),
    );

    // Fill empty sides with AI up to targetCount
    const usedSides = new Set(Array.from(this.players.values()).map((p) => p.sideIndex));
    let aiCount = 0;
    for (let i = 0; i < this.maxPlayers && this.players.size < targetCount; i++) {
      if (!usedSides.has(i)) {
        const aiId = `ai-poly-${aiCount++}`;
        this.addAiBot(aiId, i);
        usedSides.add(i);
      }
    }

    // Safety net: a polygon needs at least 3 sides
    if (this.players.size < 3) return { ok: false, reason: "no_players" };

    // Reshape polygon to actual player count (may differ from maxPlayers)
    const actualCount = this.players.size;
    if (actualCount !== this.maxPlayers) {
      this.polygon = createPolygon(actualCount);
      const playerArray = Array.from(this.players.values());
      playerArray.forEach((p, idx) => { p.sideIndex = idx; });
    }

    this.syncPlayers();
    this.onEvent({ type: "updated", room: this.toRoom() });
    this.startCountdown();
    return { ok: true };
  }

  private addAiBot(id: string, sideIndex: number): void {
    const difficulty = this.aiDifficulty ?? DEFAULT_AI_DIFFICULTY;
    const diffLabel = difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
    const ai = new PolygonAiPlayer(difficulty, sideIndex);
    this.aiPlayers.set(id, ai);
    this.players.set(id, {
      id,
      userId: null,
      displayName: `Bot ${sideIndex + 1} (${diffLabel})`,
      sideIndex,
      isAnonymous: true,
      paddleColor: AI_PADDLE_COLORS[sideIndex % AI_PADDLE_COLORS.length],
      input: "none",
      sprint: false,
      targetPos: null,
      send: () => {}, // No-op
    });
  }

  // ─── Game Lifecycle ─────────────────────────────────────

  private startCountdown(): void {
    this.gameState.phase = "countdown";
    this.gameState.countdown = COUNTDOWN_SECONDS;

    this.broadcast("game:polygonState", this.gameState);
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
    // Notify all room clients that the game has started — closes the waiting room overlay
    this.broadcast("game:roomUpdated", this.toRoom());
    this.gameState.ball = createInitialBall(this.polygon.center);
    this.startedAt = new Date();
    this.currentRoundRallies = 0;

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

  // ─── Game Loop ─────────────────────────────────────────

  private tick(): void {
    if (this.gameState.phase !== "playing") return;

    // Apply AI inputs
    applyPolygonAiInputs(this.aiPlayers, this.players, this.gameState);

    // Process game tick (paddle movement, ball physics, collision detection)
    const result = processPolygonTick(
      this.gameState,
      this.polygon,
      this.players,
      this.wallSides,
      this.currentRoundRallies,
    );

    this.currentRoundRallies = result.currentRoundRallies;

    if (result.action.type === "goal") {
      this.handleGoal(result.action.sideIndex);
      return;
    }

    // Normal tick: update counter + broadcast
    this.gameState.tick++;
    this.broadcast("game:polygonState", this.gameState);
  }

  // ─── Scoring & Elimination ────────────────────────────────

  private handleGoal(sideIndex: number): void {
    // Find the player on this side
    const gsPlayer = this.gameState.players.find(
      (p) => p.sideIndex === sideIndex && !p.eliminated,
    );

    if (!gsPlayer) {
      // No active player on this side (wall) — shouldn't happen but reset ball
      this.resetBallAfterGoal();
      return;
    }

    gsPlayer.goalsConceded++;
    this.totalRallies += this.currentRoundRallies;
    this.currentRoundRallies = 0;

    logger.info(
      { roomId: this.id, player: gsPlayer.playerId, goals: gsPlayer.goalsConceded },
      "Polygon goal conceded",
    );

    // Check elimination
    if (gsPlayer.goalsConceded >= this.scoreLimit) {
      this.eliminatePlayer(gsPlayer);
    } else {
      // Reset ball aimed at the player who conceded
      this.resetBallAfterGoal(sideIndex);
    }
  }

  private eliminatePlayer(gsPlayer: PolygonPlayerState): void {
    gsPlayer.eliminated = true;
    this.eliminationOrder.push({
      playerId: gsPlayer.playerId,
      displayName: gsPlayer.displayName,
    });

    logger.info(
      { roomId: this.id, player: gsPlayer.playerId },
      "Polygon player eliminated",
    );

    // Count remaining active players
    const activePlayers = this.gameState.players.filter((p) => !p.eliminated);

    if (activePlayers.length <= 1) {
      // Game over — last player standing wins
      const winner = activePlayers[0];
      this.finishGame(winner?.playerId ?? gsPlayer.playerId, winner?.displayName ?? gsPlayer.displayName);
      return;
    }

    // Pause for polygon reshape
    this.gameState.phase = "paused";
    this.broadcast("game:polygonElimination", {
      playerId: gsPlayer.playerId,
      displayName: gsPlayer.displayName,
      newSides: Math.max(activePlayers.length, POLYGON_MIN_SIDES),
    });
    this.broadcast("game:polygonState", this.gameState);

    // After pause, reshape polygon
    this.pauseTimer = setTimeout(() => {
      this.pauseTimer = null;
      if (this.status !== "playing") return;
      this.reshapePolygon(activePlayers);
    }, POLY_ELIMINATION_PAUSE_MS);
  }

  private reshapePolygon(activePlayers: PolygonPlayerState[]): void {
    // Below the geometric minimum the polygon keeps its current shape — the
    // eliminated side stays a wall (derived via wallSides), matching the
    // mid-game disconnect behavior. Shrinking further would throw (#257).
    if (activePlayers.length >= POLYGON_MIN_SIDES) {
      this.polygon = shrinkPolygon(this.polygon, activePlayers.length);

      applyRedistribution(
        activePlayers, activePlayers.length,
        this.gameState, this.players, this.aiPlayers,
      );

      this.gameState.polygon = this.polygon;
    }

    this.gameState.eliminationOrder = this.eliminationOrder.map((e) => e.playerId);
    this.gameState.ball = createInitialBall(this.polygon.center);
    this.gameState.phase = "playing";

    this.broadcast("game:polygonState", this.gameState);
  }

  private resetBallAfterGoal(aimAtSide?: number): void {
    this.gameState.phase = "paused";
    this.broadcast("game:polygonState", this.gameState);

    this.pauseTimer = setTimeout(() => {
      this.pauseTimer = null;
      if (this.status !== "playing") return;

      if (aimAtSide !== undefined) {
        this.gameState.ball = resetBallTowardSide(this.polygon, aimAtSide);
      } else {
        this.gameState.ball = createInitialBall(this.polygon.center);
      }
      this.gameState.phase = "playing";
      this.gameState.tick++;
      this.broadcast("game:polygonState", this.gameState);
    }, SCORE_RESET_DELAY_MS);
  }

  private finishGame(winnerId: string, winnerName: string): void {
    this.stopGameLoop();
    this.status = "finished";
    this.gameState.phase = "finished";
    this.totalRallies += this.currentRoundRallies;

    const finishData = buildPolygonFinishData(
      this.id, winnerId, winnerName,
      this.eliminationOrder, this.totalRallies, this.startedAt, this.players,
    );

    this.broadcast("game:polygonOver", finishData.payload);
    this.onEvent({ type: "finished", roomId: this.id });

    const endedAt = new Date();
    saveMatchResult({
      scoreLimit: this.scoreLimit,
      gameMode: "polygon",
      winner: "left",
      finalScore: { left: 0, right: 0 },
      players: finishData.matchPlayers,
      startedAt: this.startedAt ?? endedAt,
      endedAt,
      rounds: [],
      totalRallies: this.totalRallies,
      durationMs: finishData.durationMs,
    }).then((outcome) => {
      if (outcome) {
        this.broadcast("game:matchSaved", { matchId: outcome.matchId });
        notifyAchievementUnlocks(this.players, outcome.achievements);
      }
    }).catch((err: unknown) => {
      logger.error(
        { roomId: this.id, err: err instanceof Error ? err.message : String(err) },
        "Failed to persist polygon match result",
      );
    });

    this.rematch.init();
  }

  // ─── Broadcasting ───────────────────────────────────────

  private broadcast(event: string, payload: unknown): void {
    for (const player of this.players.values()) {
      player.send(event, payload);
    }
    for (const spec of this.spectators.values()) {
      spec.send(event, payload);
    }
  }

  // ─── Serialization ─────────────────────────────────────

  toRoom(): Room {
    return buildPolygonRoomDto({
      id: this.id,
      name: this.name,
      creatorId: this.creatorId,
      creatorName: this.creatorName,
      scoreLimit: this.scoreLimit,
      mapTheme: this.mapTheme,
      advancedMode: this.advancedMode,
      aiDifficulty: this.aiDifficulty,
      status: this.status,
      createdAt: this.createdAt,
      maxPlayers: this.maxPlayers,
      players: this.players,
      spectatorCount: this.spectators.size,
    });
  }

  // ─── Cleanup ────────────────────────────────────────────

  destroy(): void {
    this.stopGameLoop();
    this.rematch.destroy();
    if (this.pauseTimer) {
      clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }
    this.players.clear();
  }

  // ─── Helpers ────────────────────────────────────────────

  private syncPlayers(): void {
    if (this.status === "waiting") {
      this.gameState.players = buildPolygonPlayerStates(this.players);
      this.gameState.polygon = this.polygon;
    }
  }

  private getAvailableSideIndex(): number | null {
    return getAvailableSideIndex(this.players, this.maxPlayers);
  }
}
