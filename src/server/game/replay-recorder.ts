import { gzipSync } from "node:zlib";
import { prisma } from "../../lib/db";
import { logger } from "../../lib/logger";
import type { GameState } from "../../types/game";

// ─── Replay Recorder (PONG-34, ADR-0017) ─────────────────────
// Buffers 10Hz GameState snapshots during a rect-mode game and persists
// them gzip-compressed when the match is saved. 30-day retention is
// enforced on write — no cron needed.

export const REPLAY_VERSION = 1;
export const SNAPSHOT_EVERY_NTH_TICK = 6; // 60Hz ticks → 10Hz snapshots
export const MAX_SNAPSHOTS = 5_000; // ~8:20 min at 10Hz
const RETENTION_DAYS = 30;

export interface ReplayMeta {
  mapTheme: string;
  gameMode: string;
  scoreLimit: number;
  players: Array<{ side: string; displayName: string }>;
}

export interface ReplayPayload {
  version: number;
  meta: ReplayMeta;
  snapshots: GameState[];
}

export class ReplayRecorder {
  private snapshots: GameState[] = [];
  private tickCounter = 0;
  private capReached = false;

  /** Call once per game tick — records every Nth tick until the cap. */
  record(state: GameState): void {
    this.tickCounter++;
    if (this.tickCounter % SNAPSHOT_EVERY_NTH_TICK !== 0) return;
    if (this.snapshots.length >= MAX_SNAPSHOTS) {
      if (!this.capReached) {
        this.capReached = true;
        logger.warn({ cap: MAX_SNAPSHOTS }, "Replay snapshot cap reached — recording stopped");
      }
      return;
    }
    // Deep copy — the room mutates parts of its state between ticks
    this.snapshots.push(JSON.parse(JSON.stringify(state)) as GameState);
  }

  get length(): number {
    return this.snapshots.length;
  }

  reset(): void {
    this.snapshots = [];
    this.tickCounter = 0;
    this.capReached = false;
  }

  /**
   * Take ownership of the recorded snapshots and reset the buffer.
   * Called synchronously at game end so a following rematch can't clear
   * the buffer before the async persistence runs.
   */
  detach(): GameState[] {
    const snapshots = this.snapshots;
    this.reset();
    return snapshots;
  }
}

/** Serialize + persist detached snapshots for the given match. */
export async function saveReplay(
  snapshots: GameState[],
  matchId: string,
  meta: ReplayMeta,
): Promise<void> {
  if (snapshots.length === 0) return;

  try {
    const payload: ReplayPayload = { version: REPLAY_VERSION, meta, snapshots };
    const data = gzipSync(JSON.stringify(payload));

    // Retention on write (ADR-0017): drop replays older than 30 days
    const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
    await prisma.replay.deleteMany({ where: { createdAt: { lt: cutoff } } });

    await prisma.replay.create({
      data: { matchId, version: REPLAY_VERSION, sizeBytes: data.length, data },
    });
    logger.info({ matchId, sizeBytes: data.length, snapshots: snapshots.length }, "Replay saved");
  } catch (err) {
    // Never fatal — the match itself is already persisted
    logger.error({ matchId, err: (err as Error).message }, "Failed to save replay");
  }
}
