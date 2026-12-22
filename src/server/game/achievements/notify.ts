import { ACHIEVEMENTS } from "./catalog";
import type { AchievementUnlocks } from "../match-persistence";

// Shared by GameRoom and PolygonGameRoom: sends achievement:unlocked
// to exactly the player who unlocked (PONG-31).

const ICON_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a.icon]));

interface SendablePlayer {
  send: (event: string, payload: unknown) => void;
}

export function notifyAchievementUnlocks(
  players: ReadonlyMap<string, SendablePlayer>,
  unlocks: AchievementUnlocks[],
): void {
  for (const unlock of unlocks) {
    const player = players.get(unlock.playerId);
    if (!player) continue;
    player.send("achievement:unlocked", {
      achievements: unlock.ids.map((id) => ({ id, icon: ICON_BY_ID.get(id) ?? "🏅" })),
    });
  }
}
