// ─── Shared Application Constants ────────────────────────────
// Values used across client and server code.

/** Default paddle color (white) — used as fallback when no color is selected */
export const DEFAULT_PADDLE_COLOR = "#f0f0f0";

/** localStorage key for persisted paddle color */
export const PADDLE_COLOR_STORAGE_KEY = "pong-paddle-color";

/**
 * Colors auto-assigned to AI bots (by side index). Distinct from the white
 * human default so adjacent bot paddles never merge into one shape when they
 * meet at a polygon vertex (#274).
 */
export const AI_PADDLE_COLORS = [
  "#22d3ee", // cyan
  "#e879f9", // magenta
  "#84cc16", // lime
  "#f97316", // orange
  "#facc15", // yellow
  "#3b82f6", // blue
  "#ef4444", // red
  "#a855f7", // purple
];
