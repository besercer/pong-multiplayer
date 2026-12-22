import { logger } from "../../lib/logger";

// ─── RematchManager ──────────────────────────────────────────
// Shared rematch-voting state machine for GameRoom and PolygonGameRoom.
// The rooms own eligibility checks (status, membership, AI) and the
// room-specific reset; this class owns votes, the timeout window, and
// status broadcasting. Extracted after #249, where the two independent
// copies diverged and the polygon room lost the cleanup-cancel event.

/** Voting window after a game finishes. Single source of truth — the
 * finished-room cleanup delay in RoomManager derives from this (#267). */
export const REMATCH_TIMEOUT_MS = 15_000;

export interface RematchHooks {
  roomId: string;
  /** Log label, e.g. "Rematch" or "Polygon rematch" */
  label: string;
  /** IDs of players eligible to vote (humans) — evaluated on every transition */
  getVoterIds(): string[];
  /** Broadcast progress or result to the room */
  onStatus(status: { accepted: number; total: number; countdown: number; declined: boolean }): void;
  /** All eligible voters accepted — perform the room-specific reset */
  onAllAccepted(): void;
}

export class RematchManager {
  private votes: Map<string, boolean> = new Map();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly timeoutMs: number,
    private readonly hooks: RematchHooks,
  ) {}

  /** Open the voting window (called when a game finishes). */
  init(): void {
    this.votes.clear();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.cancel(true);
    }, this.timeoutMs);
    this.hooks.onStatus({
      accepted: 0,
      total: this.hooks.getVoterIds().length,
      countdown: this.countdownSeconds(),
      declined: false,
    });
  }

  /** Record a vote. Eligibility must already be checked by the room. */
  vote(playerId: string, accept: boolean): void {
    this.votes.set(playerId, accept);

    if (!accept) {
      this.cancel(false);
      return;
    }

    const voters = this.hooks.getVoterIds();
    const accepted = this.countAccepted(voters);
    this.hooks.onStatus({
      accepted,
      total: voters.length,
      countdown: this.countdownSeconds(),
      declined: false,
    });

    if (accepted === voters.length) {
      this.clearTimer();
      this.hooks.onAllAccepted();
      this.votes.clear();
    }
  }

  /** Close the window as declined (vote) or timed out. */
  cancel(timeout: boolean): void {
    this.clearTimer();
    const voters = this.hooks.getVoterIds();
    this.hooks.onStatus({
      accepted: this.countAccepted(voters),
      total: voters.length,
      countdown: 0,
      declined: true,
    });
    logger.info(
      { roomId: this.hooks.roomId },
      timeout ? `${this.hooks.label} timed out` : `${this.hooks.label} declined`,
    );
  }

  destroy(): void {
    this.clearTimer();
    this.votes.clear();
  }

  private countAccepted(voters: string[]): number {
    return voters.filter((id) => this.votes.get(id) === true).length;
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private countdownSeconds(): number {
    return Math.ceil(this.timeoutMs / 1000);
  }
}
