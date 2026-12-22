import { v4 as uuid } from "uuid";
import { prisma } from "../../lib/db";
import { logger } from "../../lib/logger";
import type { RoomManager } from "../game/room-manager";
import type { TournamentDto, TournamentStatus } from "../../types/tournament";
import {
  createBracket,
  recordResult,
  champion,
  readyMatches,
  isTournamentSize,
  type BracketMatch,
  type TournamentSize,
} from "./bracket";

// ─── Tournament Manager (PONG-33, ADR-0016) ──────────────────
// In-memory orchestration on top of RoomManager, DB write-through.
// No resume across restarts — stale DB rows are cancelled on boot.

const READINESS_TIMEOUT_MS = 60_000;
const TOURNAMENT_MATCH_SCORE_LIMIT = 5;
const MAX_OPEN_TOURNAMENTS = 10;

export interface TournamentPlayer {
  playerId: string;
  userId: string | null;
  displayName: string;
}

interface Participant extends TournamentPlayer {
  seed: number;
}



interface ActiveTournament {
  id: string;
  name: string;
  size: TournamentSize;
  status: TournamentStatus;
  createdById: string;
  winnerName: string | null;
  participants: Participant[];
  bracket: BracketMatch[];
  roomByMatch: Map<string, string>; // "round-slot" -> roomId
  readinessTimers: Map<string, ReturnType<typeof setTimeout>>;
}



export type TournamentNotifier = (
  playerIds: string[],
  event: string,
  payload: unknown,
) => void;

export class TournamentManager {
  private tournaments: Map<string, ActiveTournament> = new Map();
  // Players viewing tournament pages (list or bracket) — receive state pushes
  private subscribers: Set<string> = new Set();

  constructor(
    private readonly roomManager: RoomManager,
    private readonly notify: TournamentNotifier,
  ) {}

  /** Mark stale DB tournaments as cancelled (no resume across restarts). */
  static async cancelStale(): Promise<void> {
    try {
      const result = await prisma.tournament.updateMany({
        where: { status: { in: ["OPEN", "RUNNING"] } },
        data: { status: "CANCELLED", endedAt: new Date() },
      });
      if (result.count > 0) {
        logger.info({ count: result.count }, "Cancelled stale tournaments from previous run");
      }
    } catch (err) {
      logger.error({ err: (err as Error).message }, "Failed to cancel stale tournaments");
    }
  }

  // ─── Queries ────────────────────────────────────────────

  list(): TournamentDto[] {
    return Array.from(this.tournaments.values())
      .filter((t) => t.status === "open" || t.status === "running")
      .map((t) => this.toDto(t));
  }

  get(tournamentId: string): TournamentDto | null {
    const tournament = this.tournaments.get(tournamentId);
    return tournament ? this.toDto(tournament) : null;
  }

  subscribe(playerId: string): void {
    this.subscribers.add(playerId);
  }

  unsubscribe(playerId: string): void {
    this.subscribers.delete(playerId);
  }

  // ─── Lifecycle ──────────────────────────────────────────

  create(creator: TournamentPlayer, name: string, size: number): TournamentDto | { error: string } {
    if (!isTournamentSize(size)) return { error: "INVALID_SIZE" };
    const openCount = Array.from(this.tournaments.values()).filter((t) => t.status === "open").length;
    if (openCount >= MAX_OPEN_TOURNAMENTS) return { error: "TOO_MANY_TOURNAMENTS" };
    if (this.findPlayerTournament(creator.playerId)) return { error: "ALREADY_IN_TOURNAMENT" };

    const tournament: ActiveTournament = {
      id: uuid(),
      name: name.trim() || `${creator.displayName}'s Cup`,
      size,
      status: "open",
      createdById: creator.playerId,
      winnerName: null,
      participants: [{ ...creator, seed: 1 }],
      bracket: [],
      roomByMatch: new Map(),
      readinessTimers: new Map(),
    };
    this.tournaments.set(tournament.id, tournament);

    this.persist(async () => {
      await prisma.tournament.create({
        data: {
          id: tournament.id,
          name: tournament.name,
          size,
          createdById: creator.playerId,
          participants: {
            create: [{ playerId: creator.playerId, userId: creator.userId, displayName: creator.displayName, seed: 1 }],
          },
        },
      });
    });

    this.pushState(tournament);
    return this.toDto(tournament);
  }

  join(tournamentId: string, player: TournamentPlayer): TournamentDto | { error: string } {
    const tournament = this.tournaments.get(tournamentId);
    if (!tournament || tournament.status !== "open") return { error: "NOT_JOINABLE" };
    if (tournament.participants.some((p) => p.playerId === player.playerId)) {
      return this.toDto(tournament); // idempotent
    }
    if (this.findPlayerTournament(player.playerId)) return { error: "ALREADY_IN_TOURNAMENT" };
    if (tournament.participants.length >= tournament.size) return { error: "TOURNAMENT_FULL" };

    const seed = tournament.participants.length + 1;
    tournament.participants.push({ ...player, seed });

    this.persist(async () => {
      await prisma.tournamentParticipant.create({
        data: {
          tournamentId,
          playerId: player.playerId,
          userId: player.userId,
          displayName: player.displayName,
          seed,
        },
      });
    });

    this.pushState(tournament);
    return this.toDto(tournament);
  }

  leave(tournamentId: string, playerId: string): void {
    const tournament = this.tournaments.get(tournamentId);
    if (!tournament || tournament.status !== "open") return;

    if (tournament.createdById === playerId) {
      this.cancel(tournament);
      return;
    }

    const before = tournament.participants.length;
    tournament.participants = tournament.participants.filter((p) => p.playerId !== playerId);
    if (tournament.participants.length === before) return;

    // Re-seed by join order
    tournament.participants.forEach((p, i) => {
      p.seed = i + 1;
    });

    this.persist(async () => {
      await prisma.tournamentParticipant.deleteMany({ where: { tournamentId, playerId } });
      for (const p of tournament.participants) {
        await prisma.tournamentParticipant.updateMany({
          where: { tournamentId, playerId: p.playerId },
          data: { seed: p.seed },
        });
      }
    });

    this.pushState(tournament);
  }

  start(tournamentId: string, requesterId: string): TournamentDto | { error: string } {
    const tournament = this.tournaments.get(tournamentId);
    if (!tournament || tournament.status !== "open") return { error: "NOT_STARTABLE" };
    if (tournament.createdById !== requesterId) return { error: "NOT_CREATOR" };
    if (tournament.participants.length !== tournament.size) return { error: "NOT_FULL" };

    tournament.status = "running";
    tournament.bracket = createBracket(tournament.participants, tournament.size);

    this.persist(async () => {
      await prisma.tournament.update({
        where: { id: tournamentId },
        data: {
          status: "RUNNING",
          startedAt: new Date(),
          matches: {
            create: tournament.bracket.map((m) => ({
              round: m.round,
              slot: m.slot,
              p1PlayerId: m.p1,
              p2PlayerId: m.p2,
              status: m.status === "ready" ? "READY" : "PENDING",
            })),
          },
        },
      });
    });

    for (const match of readyMatches(tournament.bracket)) {
      this.startMatch(tournament, match);
    }

    this.pushState(tournament);
    return this.toDto(tournament);
  }

  /** Called on player disconnect (after grace period). */
  removePlayerEverywhere(playerId: string): void {
    this.unsubscribe(playerId);
    for (const tournament of this.tournaments.values()) {
      if (tournament.status === "open" && tournament.participants.some((p) => p.playerId === playerId)) {
        this.leave(tournament.id, playerId);
      }
      // Running tournaments: in-game disconnects are handled by room forfeit,
      // no-shows by the readiness timer.
    }
  }

  destroy(): void {
    for (const tournament of this.tournaments.values()) {
      for (const timer of tournament.readinessTimers.values()) {
        clearTimeout(timer);
      }
    }
    this.tournaments.clear();
  }

  // ─── Match Orchestration ────────────────────────────────

  private startMatch(tournament: ActiveTournament, match: BracketMatch): void {
    if (!match.p1 || !match.p2) return;
    const key = `${match.round}-${match.slot}`;
    const p1 = tournament.participants.find((p) => p.playerId === match.p1);

    const room = this.roomManager.createRoom({
      name: `${tournament.name} — R${match.round}`,
      creatorId: match.p1,
      creatorName: p1?.displayName ?? "Player",
      scoreLimit: TOURNAMENT_MATCH_SCORE_LIMIT,
      gameMode: "1v1",
      suppressRematch: true,
    });

    match.status = "playing";
    tournament.roomByMatch.set(key, room.id);

    this.roomManager.onRoomFinished(room.id, (winnerPlayerId) => {
      this.handleMatchResult(tournament.id, match.round, match.slot, winnerPlayerId);
    });

    // No-show handling: if the room never starts, decide by walkover
    const timer = setTimeout(() => {
      tournament.readinessTimers.delete(key);
      if (room.getStatus() !== "waiting") return; // game started normally

      const p1Joined = room.hasPlayer(match.p1!);
      const p2Joined = room.hasPlayer(match.p2!);
      // Lone attendee advances; double no-show → lower seed advances
      const winner = p1Joined && !p2Joined ? match.p1! : !p1Joined && p2Joined ? match.p2! : match.p1!;
      logger.info(
        { tournamentId: tournament.id, round: match.round, slot: match.slot, winner },
        "Tournament walkover (no-show)",
      );
      this.roomManager.removeRoom(room.id);
      this.handleWalkover(tournament.id, match.round, match.slot, winner);
    }, READINESS_TIMEOUT_MS);
    tournament.readinessTimers.set(key, timer);

    this.notify([match.p1, match.p2], "tournament:matchReady", {
      tournamentId: tournament.id,
      roomId: room.id,
      round: match.round,
    });

    this.persistMatchUpdate(tournament.id, match, room.id);
  }

  private handleMatchResult(
    tournamentId: string,
    round: number,
    slot: number,
    winnerPlayerId: string | undefined,
  ): void {
    const tournament = this.tournaments.get(tournamentId);
    if (!tournament || tournament.status !== "running") return;

    const match = tournament.bracket.find((m) => m.round === round && m.slot === slot);
    if (!match || match.winnerId) return;

    // Abandoned game (no winner): lower seed advances deterministically
    const winner = winnerPlayerId ?? match.p1!;
    this.applyResult(tournament, round, slot, winner, "done");
  }

  private handleWalkover(tournamentId: string, round: number, slot: number, winner: string): void {
    const tournament = this.tournaments.get(tournamentId);
    if (!tournament || tournament.status !== "running") return;
    this.applyResult(tournament, round, slot, winner, "walkover");
  }

  private applyResult(
    tournament: ActiveTournament,
    round: number,
    slot: number,
    winner: string,
    status: "done" | "walkover",
  ): void {
    const key = `${round}-${slot}`;
    const timer = tournament.readinessTimers.get(key);
    if (timer) {
      clearTimeout(timer);
      tournament.readinessTimers.delete(key);
    }

    const match = recordResult(tournament.bracket, round, slot, winner, status);
    this.persistMatchUpdate(tournament.id, match, tournament.roomByMatch.get(key) ?? null);

    const championId = champion(tournament.bracket, tournament.size);
    if (championId) {
      this.finish(tournament, championId);
      return;
    }

    // Start any newly ready matches
    for (const ready of readyMatches(tournament.bracket)) {
      this.startMatch(tournament, ready);
    }

    this.pushState(tournament);
  }

  private finish(tournament: ActiveTournament, championId: string): void {
    const winner = tournament.participants.find((p) => p.playerId === championId);
    tournament.status = "finished";
    tournament.winnerName = winner?.displayName ?? "Unknown";

    this.persist(async () => {
      await prisma.tournament.update({
        where: { id: tournament.id },
        data: { status: "FINISHED", winnerName: tournament.winnerName, endedAt: new Date() },
      });
    });

    this.notify(
      tournament.participants.map((p) => p.playerId),
      "tournament:finished",
      { tournamentId: tournament.id, winnerName: tournament.winnerName },
    );
    this.pushState(tournament);
    logger.info({ tournamentId: tournament.id, winner: tournament.winnerName }, "Tournament finished");
  }

  private cancel(tournament: ActiveTournament): void {
    tournament.status = "cancelled";
    for (const timer of tournament.readinessTimers.values()) {
      clearTimeout(timer);
    }
    tournament.readinessTimers.clear();

    this.persist(async () => {
      await prisma.tournament.update({
        where: { id: tournament.id },
        data: { status: "CANCELLED", endedAt: new Date() },
      });
    });

    this.pushState(tournament);
    this.tournaments.delete(tournament.id);
  }

  // ─── Helpers ────────────────────────────────────────────

  private findPlayerTournament(playerId: string): ActiveTournament | undefined {
    return Array.from(this.tournaments.values()).find(
      (t) =>
        (t.status === "open" || t.status === "running") &&
        t.participants.some((p) => p.playerId === playerId),
    );
  }

  private toDto(tournament: ActiveTournament): TournamentDto {
    return {
      id: tournament.id,
      name: tournament.name,
      size: tournament.size,
      status: tournament.status,
      createdById: tournament.createdById,
      winnerName: tournament.winnerName,
      participants: tournament.participants.map(({ playerId, displayName, seed }) => ({
        playerId,
        displayName,
        seed,
      })),
      matches: tournament.bracket.map((m) => ({
        round: m.round,
        slot: m.slot,
        p1: m.p1,
        p2: m.p2,
        winnerId: m.winnerId,
        status: m.status,
        roomId: tournament.roomByMatch.get(`${m.round}-${m.slot}`) ?? null,
      })),
    };
  }

  /** Push the tournament state to participants + page subscribers. */
  private pushState(tournament: ActiveTournament): void {
    const targets = new Set<string>(tournament.participants.map((p) => p.playerId));
    for (const sub of this.subscribers) targets.add(sub);
    this.notify(Array.from(targets), "tournament:state", { tournament: this.toDto(tournament) });
  }

  /** Fire-and-forget DB write-through with error logging. */
  private persist(write: () => Promise<unknown>): void {
    write().catch((err: unknown) => {
      logger.error(
        { err: err instanceof Error ? err.message : String(err) },
        "Tournament persistence failed",
      );
    });
  }

  private persistMatchUpdate(tournamentId: string, match: BracketMatch, roomId: string | null): void {
    const statusMap = {
      pending: "PENDING",
      ready: "READY",
      playing: "PLAYING",
      done: "DONE",
      walkover: "WALKOVER",
    } as const;
    this.persist(async () => {
      await prisma.tournamentMatch.updateMany({
        where: { tournamentId, round: match.round, slot: match.slot },
        data: {
          p1PlayerId: match.p1,
          p2PlayerId: match.p2,
          winnerId: match.winnerId,
          roomId,
          status: statusMap[match.status],
        },
      });
    });
  }
}
