import type { MapTheme } from "@/types/game";

// ─── Types ───────────────────────────────────────────────────

/** Colors used by the 1v1/2v2 game canvas (game-canvas.tsx). */
export interface GameThemeColors {
  bg: string;
  ball: string;
  paddle: string;
  score: string;
  net: string;
}

/** Colors used by the polygon canvas (polygon-canvas.tsx). */
export interface PolygonThemeColors {
  bg: string;
  polygon: string;
  polygonStroke: string;
  ball: string;
  ballGlow: string;
  wallStroke: string;
  paddleDefault: string;
  myPaddleGlow: string;
  eliminatedText: string;
  scoreText: string;
  scoreSubtext: string;
  centerDot: string;
  countdown: string;
  accent: string;
}

// ─── Game Canvas Theme Colors ────────────────────────────────

export const GAME_THEME_COLORS: Record<MapTheme, GameThemeColors> = {
  classic: {
    bg: "#0a0a14",
    ball: "#f0f0f0",
    paddle: "#f0f0f0",
    score: "#22d3ee",
    net: "#22d3ee",
  },
  tennis: {
    bg: "#1e4d2b",
    ball: "#c8e632",
    paddle: "#f5f5f0",
    score: "#f5f5f0",
    net: "rgba(255, 255, 255, 0.5)",
  },
  hockey: {
    bg: "#d6e8f0",
    ball: "#1a1a1a",
    paddle: "#2c3e50",
    score: "#1a4a7a",
    net: "#e74c3c",
  },
  "table-tennis": {
    bg: "#1a5276",
    ball: "#e67e22",
    paddle: "#1a1a1a",
    score: "#f5f5f0",
    net: "#f5f5f0",
  },
  playground: {
    bg: "#f5e6d3",
    ball: "#e74c3c",
    paddle: "#2c3e50",
    score: "#8e44ad",
    net: "#27ae60",
  },
  party: {
    bg: "#1a0a2e",
    ball: "#ff6ec7",
    paddle: "#00ffff",
    score: "#ffff00",
    net: "#ff6ec7",
  },
  space: {
    bg: "#05060f",
    ball: "#ffd166",
    paddle: "#a5b4fc",
    score: "#818cf8",
    net: "#6366f1",
  },
};

// ─── Polygon Canvas Theme Colors ─────────────────────────────

export const POLYGON_THEME_COLORS: Record<MapTheme, PolygonThemeColors> = {
  classic: {
    bg: "#0a0a12",
    polygon: "#1a1a2e",
    polygonStroke: "#22d3ee33",
    ball: "#f0f0f0",
    ballGlow: "#22d3ee",
    wallStroke: "#333344",
    paddleDefault: "#f0f0f0",
    myPaddleGlow: "#22d3ee",
    eliminatedText: "#ef4444",
    scoreText: "#ffffff",
    scoreSubtext: "#888888",
    centerDot: "#22d3ee22",
    countdown: "#22d3ee",
    accent: "#22d3ee",
  },
  tennis: {
    bg: "#1e4d2b",
    polygon: "#256e3a",
    polygonStroke: "rgba(255, 255, 255, 0.3)",
    ball: "#c8e632",
    ballGlow: "#c8e632",
    wallStroke: "#f5f5f088",
    paddleDefault: "#f5f5f0",
    myPaddleGlow: "#f5f5f0",
    eliminatedText: "#ef4444",
    scoreText: "#f5f5f0",
    scoreSubtext: "rgba(255,255,255,0.6)",
    centerDot: "rgba(255,255,255,0.15)",
    countdown: "#f5f5f0",
    accent: "#f5f5f0",
  },
  hockey: {
    bg: "#d6e8f0",
    polygon: "#e8f4fa",
    polygonStroke: "rgba(44, 62, 80, 0.4)",
    ball: "#1a1a1a",
    ballGlow: "#1a4a7a",
    wallStroke: "#e74c3c88",
    paddleDefault: "#2c3e50",
    myPaddleGlow: "#1a4a7a",
    eliminatedText: "#e74c3c",
    scoreText: "#1a1a1a",
    scoreSubtext: "rgba(0,0,0,0.5)",
    centerDot: "rgba(26, 74, 122, 0.15)",
    countdown: "#1a4a7a",
    accent: "#1a4a7a",
  },
  "table-tennis": {
    bg: "#1a5276",
    polygon: "#1f6590",
    polygonStroke: "rgba(255, 255, 255, 0.3)",
    ball: "#e67e22",
    ballGlow: "#e67e22",
    wallStroke: "#f5f5f055",
    paddleDefault: "#f5f5f0",
    myPaddleGlow: "#e67e22",
    eliminatedText: "#ef4444",
    scoreText: "#f5f5f0",
    scoreSubtext: "rgba(255,255,255,0.6)",
    centerDot: "rgba(255,255,255,0.1)",
    countdown: "#e67e22",
    accent: "#e67e22",
  },
  playground: {
    bg: "#f5e6d3",
    polygon: "#fdf3e7",
    polygonStroke: "rgba(44, 62, 80, 0.3)",
    ball: "#e74c3c",
    ballGlow: "#e74c3c",
    wallStroke: "#27ae6088",
    paddleDefault: "#2c3e50",
    myPaddleGlow: "#8e44ad",
    eliminatedText: "#e74c3c",
    scoreText: "#2c3e50",
    scoreSubtext: "rgba(0,0,0,0.5)",
    centerDot: "rgba(142, 68, 173, 0.15)",
    countdown: "#8e44ad",
    accent: "#8e44ad",
  },
  party: {
    bg: "#1a0a2e",
    polygon: "#250f42",
    polygonStroke: "rgba(255, 110, 199, 0.4)",
    ball: "#ff6ec7",
    ballGlow: "#ff6ec7",
    wallStroke: "#00ffff55",
    paddleDefault: "#00ffff",
    myPaddleGlow: "#ffff00",
    eliminatedText: "#ff6ec7",
    scoreText: "#ffffff",
    scoreSubtext: "rgba(255,255,255,0.6)",
    centerDot: "rgba(255, 110, 199, 0.15)",
    countdown: "#ffff00",
    accent: "#ff6ec7",
  },
  space: {
    bg: "#05060f",
    polygon: "#0b0d1f",
    polygonStroke: "rgba(129, 140, 248, 0.4)",
    ball: "#ffd166",
    ballGlow: "#ffd166",
    wallStroke: "#6366f155",
    paddleDefault: "#a5b4fc",
    myPaddleGlow: "#818cf8",
    eliminatedText: "#f87171",
    scoreText: "#e0e7ff",
    scoreSubtext: "rgba(224,231,255,0.6)",
    centerDot: "rgba(129, 140, 248, 0.15)",
    countdown: "#ffd166",
    accent: "#818cf8",
  },
};

// ─── CSS Custom Property Map (for game-canvas style attribute) ──

export function getThemeCSSVars(theme: MapTheme): Record<string, string> {
  const colors = GAME_THEME_COLORS[theme];
  return {
    "--game-bg": colors.bg,
    "--game-ball": colors.ball,
    "--game-paddle": colors.paddle,
    "--game-score": colors.score,
    "--game-net": colors.net,
  };
}
