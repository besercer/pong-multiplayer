import { z } from "zod";

// ─── WebSocket Message Validation Schemas ────────────────────

export const roomCreateSchema = z.object({
  name: z
    .string()
    .max(50, "Room name must be at most 50 characters")
    .regex(
      /^[a-zA-Z0-9\s_-]*$/,
      "Room name can only contain letters, numbers, spaces, hyphens, and underscores",
    )
    .optional()
    .default(""),
  scoreLimit: z.union([z.literal(1), z.literal(3), z.literal(5), z.literal(7), z.literal(11), z.literal(21)]),
  fieldSize: z.enum(["standard", "wide"]).optional().default("standard"),
  gameMode: z.enum(["1v1", "2v2", "polygon"]).optional().default("1v1"),
  aiDifficulty: z.enum(["easy", "medium", "hard"]).optional().default("medium"),
  teamVariant: z.enum(["full-range", "split-zone"]).optional(),
  mapTheme: z.enum(["classic", "tennis", "hockey", "table-tennis", "playground", "party", "space"]).optional().default("classic"),
  advancedMode: z.boolean().optional().default(false),
  maxPlayers: z.number().int().min(3).max(8).optional(),
}).superRefine((data, ctx) => {
  // scoreLimit doubles as the polygon elimination threshold — different range per mode
  const allowed: number[] = data.gameMode === "polygon" ? [1, 3, 5] : [5, 7, 11, 21];
  if (!allowed.includes(data.scoreLimit)) {
    ctx.addIssue({
      code: "custom",
      path: ["scoreLimit"],
      message:
        data.gameMode === "polygon"
          ? "Polygon elimination threshold must be 1, 3, or 5"
          : "Score limit must be 5, 7, 11, or 21",
    });
  }
});

export const roomForceStartSchema = z.object({
  roomId: z.string().uuid("Invalid room ID"),
  desiredPlayers: z.number().int().min(3).max(8).optional(),
});

export const gameJoinSchema = z.object({
  roomId: z.string().uuid("Invalid room ID"),
});

export const gameLeaveSchema = z.object({
  roomId: z.string().uuid("Invalid room ID"),
});

export const gameSpectateSchema = z.object({
  roomId: z.string().uuid("Invalid room ID"),
});

export const gameInputSchema = z.object({
  direction: z.enum(["up", "down", "none"]),
  tick: z.number().int().nonnegative(),
  sprint: z.boolean().optional(),
  targetY: z.number().min(0).max(1).optional(),
  targetPos: z.number().min(0).max(1).optional(), // polygon: position along edge
});

export const chatSendSchema = z.object({
  roomId: z.string().uuid("Invalid room ID"),
  text: z
    .string()
    .min(1, "Message cannot be empty")
    .max(200, "Message must be at most 200 characters")
    .transform((v) => v.trim()),
});

export const gamePaddleColorSchema = z.object({
  roomId: z.string().uuid("Invalid room ID"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid hex color"),
});

export const gameRematchVoteSchema = z.object({
  roomId: z.string().uuid("Invalid room ID"),
  accept: z.boolean(),
});

export const gameSwapSlotSchema = z.object({
  roomId: z.string().uuid("Invalid room ID"),
  targetSlot: z.enum(["leftBack", "leftFront", "rightFront", "rightBack"]),
});

export const systemPingSchema = z.object({
  timestamp: z.number(),
});

export const matchmakingQuickMatchSchema = z.object({
  gameMode: z.enum(["1v1", "ai", "2v2", "polygon"]),
});

export const matchmakingCancelSchema = z.object({});

export const tournamentCreateSchema = z.object({
  name: z.string().max(40).optional().default(""),
  size: z.number().int().min(2).max(16),
});

export const tournamentIdSchema = z.object({
  tournamentId: z.string().uuid(),
});

export const wsMessageSchema = z.object({
  type: z.string(),
  payload: z.unknown(),
  timestamp: z.number(),
});
