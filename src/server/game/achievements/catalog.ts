// ─── Achievement Catalog (PONG-31) ───────────────────────────
// The catalog is code, not data: names/descriptions are i18n keys
// (achievements.<id>.name / .description), only unlocks live in the DB.

export type AchievementId =
  | "first-win"
  | "wins-10"
  | "wins-50"
  | "matches-100"
  | "flawless"
  | "marathon"
  | "streak-5"
  | "comeback"
  | "polygon-champ"
  | "polygon-crowd"
  | "team-player";

export interface AchievementDef {
  id: AchievementId;
  /** Emoji shown in HUD toast + profile grid */
  icon: string;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "first-win", icon: "🏆" },
  { id: "wins-10", icon: "🔥" },
  { id: "wins-50", icon: "👑" },
  { id: "matches-100", icon: "💯" },
  { id: "flawless", icon: "🧹" },
  { id: "marathon", icon: "🏃" },
  { id: "streak-5", icon: "⚡" },
  { id: "comeback", icon: "🔄" },
  { id: "polygon-champ", icon: "🔺" },
  { id: "polygon-crowd", icon: "🎪" },
  { id: "team-player", icon: "🤝" },
] as const;

export const ACHIEVEMENT_IDS: readonly AchievementId[] = ACHIEVEMENTS.map((a) => a.id);
