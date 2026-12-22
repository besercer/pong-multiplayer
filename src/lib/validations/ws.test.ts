import { describe, it, expect } from "vitest";
import {
  roomCreateSchema,
  gameJoinSchema,
  gameInputSchema,
  chatSendSchema,
  wsMessageSchema,
  gameRematchVoteSchema,
  gameSwapSlotSchema,
  gamePaddleColorSchema,
} from "./ws";

describe("roomCreateSchema", () => {
  it("accepts valid room data", () => {
    const result = roomCreateSchema.safeParse({ name: "My Room", scoreLimit: 5 });
    expect(result.success).toBe(true);
  });

  it("accepts all valid score limits", () => {
    for (const limit of [5, 7, 11, 21]) {
      const result = roomCreateSchema.safeParse({ name: "Room", scoreLimit: limit });
      expect(result.success).toBe(true);
    }
  });

  it("rejects invalid score limit", () => {
    const result = roomCreateSchema.safeParse({ name: "Room", scoreLimit: 10 });
    expect(result.success).toBe(false);
  });

  it("accepts empty room name (optional, server generates random)", () => {
    const result = roomCreateSchema.safeParse({ name: "", scoreLimit: 5 });
    expect(result.success).toBe(true);
  });

  it("accepts missing room name (defaults to empty)", () => {
    const result = roomCreateSchema.safeParse({ scoreLimit: 5 });
    expect(result.success).toBe(true);
  });

  it("rejects room name with special characters", () => {
    const result = roomCreateSchema.safeParse({ name: "Room<script>", scoreLimit: 5 });
    expect(result.success).toBe(false);
  });

  it("accepts room name with spaces, hyphens, underscores", () => {
    const result = roomCreateSchema.safeParse({ name: "My Cool Room_1-2", scoreLimit: 11 });
    expect(result.success).toBe(true);
  });

  it("accepts polygon elimination thresholds 1, 3, 5 (#281)", () => {
    for (const limit of [1, 3, 5]) {
      const result = roomCreateSchema.safeParse({ gameMode: "polygon", scoreLimit: limit, maxPlayers: 5 });
      expect(result.success).toBe(true);
    }
  });

  it("rejects rect score limits for polygon mode (#281)", () => {
    for (const limit of [7, 11, 21]) {
      const result = roomCreateSchema.safeParse({ gameMode: "polygon", scoreLimit: limit, maxPlayers: 5 });
      expect(result.success).toBe(false);
    }
  });

  it("rejects polygon elimination thresholds for 1v1 mode (#281)", () => {
    for (const limit of [1, 3]) {
      const result = roomCreateSchema.safeParse({ gameMode: "1v1", scoreLimit: limit });
      expect(result.success).toBe(false);
    }
  });
});

describe("gameJoinSchema", () => {
  it("accepts valid UUID", () => {
    const result = gameJoinSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-UUID string", () => {
    const result = gameJoinSchema.safeParse({ roomId: "not-a-uuid" });
    expect(result.success).toBe(false);
  });
});

describe("gameInputSchema", () => {
  it("accepts valid input", () => {
    const result = gameInputSchema.safeParse({ direction: "up", tick: 42 });
    expect(result.success).toBe(true);
  });

  it("accepts 'none' direction", () => {
    const result = gameInputSchema.safeParse({ direction: "none", tick: 0 });
    expect(result.success).toBe(true);
  });

  it("rejects invalid direction", () => {
    const result = gameInputSchema.safeParse({ direction: "left", tick: 0 });
    expect(result.success).toBe(false);
  });

  it("rejects negative tick", () => {
    const result = gameInputSchema.safeParse({ direction: "up", tick: -1 });
    expect(result.success).toBe(false);
  });
});

describe("chatSendSchema", () => {
  it("accepts valid chat message", () => {
    const result = chatSendSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
      text: "Hello!",
    });
    expect(result.success).toBe(true);
  });

  it("trims whitespace from text", () => {
    const result = chatSendSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
      text: "  Hello!  ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.text).toBe("Hello!");
    }
  });

  it("rejects empty text", () => {
    const result = chatSendSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
      text: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejects text over 200 characters", () => {
    const result = chatSendSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
      text: "a".repeat(201),
    });
    expect(result.success).toBe(false);
  });
});

describe("roomCreateSchema — mapTheme", () => {
  it("accepts all valid map themes", () => {
    for (const theme of ["classic", "tennis", "hockey", "table-tennis", "playground", "party"]) {
      const result = roomCreateSchema.safeParse({ scoreLimit: 5, mapTheme: theme });
      expect(result.success).toBe(true);
    }
  });

  it("defaults mapTheme to classic when omitted", () => {
    const result = roomCreateSchema.safeParse({ scoreLimit: 5 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.mapTheme).toBe("classic");
    }
  });

  it("rejects invalid map theme", () => {
    const result = roomCreateSchema.safeParse({ scoreLimit: 5, mapTheme: "neon" });
    expect(result.success).toBe(false);
  });
});

describe("gameRematchVoteSchema", () => {
  it("accepts valid rematch vote (accept)", () => {
    const result = gameRematchVoteSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
      accept: true,
    });
    expect(result.success).toBe(true);
  });

  it("accepts valid rematch vote (decline)", () => {
    const result = gameRematchVoteSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
      accept: false,
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-UUID roomId", () => {
    const result = gameRematchVoteSchema.safeParse({
      roomId: "invalid",
      accept: true,
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing accept field", () => {
    const result = gameRematchVoteSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
    });
    expect(result.success).toBe(false);
  });
});

describe("gameSwapSlotSchema", () => {
  it("accepts all valid target slots", () => {
    for (const slot of ["leftBack", "leftFront", "rightFront", "rightBack"]) {
      const result = gameSwapSlotSchema.safeParse({
        roomId: "550e8400-e29b-41d4-a716-446655440000",
        targetSlot: slot,
      });
      expect(result.success).toBe(true);
    }
  });

  it("rejects invalid target slot", () => {
    const result = gameSwapSlotSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
      targetSlot: "center",
    });
    expect(result.success).toBe(false);
  });

  it("rejects non-UUID roomId", () => {
    const result = gameSwapSlotSchema.safeParse({
      roomId: "bad-id",
      targetSlot: "leftBack",
    });
    expect(result.success).toBe(false);
  });
});

describe("gamePaddleColorSchema", () => {
  it("accepts valid hex color", () => {
    const result = gamePaddleColorSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
      color: "#ff00aa",
    });
    expect(result.success).toBe(true);
  });

  it("rejects color without hash", () => {
    const result = gamePaddleColorSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
      color: "ff00aa",
    });
    expect(result.success).toBe(false);
  });

  it("rejects short hex color", () => {
    const result = gamePaddleColorSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
      color: "#fff",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid hex characters", () => {
    const result = gamePaddleColorSchema.safeParse({
      roomId: "550e8400-e29b-41d4-a716-446655440000",
      color: "#gggggg",
    });
    expect(result.success).toBe(false);
  });
});

describe("wsMessageSchema", () => {
  it("accepts valid wire format", () => {
    const result = wsMessageSchema.safeParse({
      type: "system:ping",
      payload: { timestamp: Date.now() },
      timestamp: Date.now(),
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing type", () => {
    const result = wsMessageSchema.safeParse({
      payload: {},
      timestamp: Date.now(),
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing timestamp", () => {
    const result = wsMessageSchema.safeParse({
      type: "test",
      payload: {},
    });
    expect(result.success).toBe(false);
  });
});
