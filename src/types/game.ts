// ─── Game State (Server-Authoritative) ───────────────────────
// All positions are normalized 0-1 (percentage of canvas)

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
}

export interface Paddle {
  y: number;
  height: number;
}

export interface Score {
  left: number;
  right: number;
  limit: ScoreLimit;
}

export type ScoreLimit = 1 | 3 | 5 | 7 | 11 | 21;

export type FieldSize = "standard" | "wide";

export type GameMode = "1v1" | "2v2" | "polygon";

export type TeamVariant = "full-range" | "split-zone";

export type AiDifficulty = "easy" | "medium" | "hard";

export type MapTheme = "classic" | "tennis" | "hockey" | "table-tennis" | "playground" | "party" | "space";

export type GamePhase = "countdown" | "playing" | "paused" | "finished";

export type PlayerSlot = "left" | "right" | "leftFront" | "leftBack" | "rightFront" | "rightBack";

export interface Paddles2v2 {
  leftBack: Paddle;
  leftFront: Paddle;
  rightFront: Paddle;
  rightBack: Paddle;
}

// ─── Power-Ups ──────────────────────────────────────────────

export type PowerUpType = "wide-paddle" | "shrink-opponent" | "speed-ball" | "slow-ball" | "shield" | "multi-ball" | "invert-controls" | "curve-ball";

export interface PowerUp {
  id: string;
  type: PowerUpType;
  x: number; // 0-1 normalized
  y: number; // 0-1 normalized
  spawnedAt: number;
}

export interface ActiveEffect {
  type: PowerUpType;
  playerId: string;
  side: PlayerSide;
  expiresAt: number;
}

export interface Shield {
  side: PlayerSide;
  active: boolean;
}

// ─── Game State ─────────────────────────────────────────────

export interface GameState {
  phase: GamePhase;
  tick: number;
  ball: Ball;
  paddles: { left: Paddle; right: Paddle };
  paddles2v2?: Paddles2v2;
  score: Score;
  countdown: number;
  rallies: number;
  powerUps?: PowerUp[];
  activeEffects?: ActiveEffect[];
  extraBalls?: Ball[];
  shields?: Shield[];
}

export type PlayerSide = "left" | "right";

export type InputDirection = "up" | "down" | "none";

// ─── Room ────────────────────────────────────────────────────

export type RoomStatus = "waiting" | "playing" | "finished";

export interface RoomPlayer {
  id: string;
  displayName: string;
  side: PlayerSide;
  slot: PlayerSlot;
  isAnonymous: boolean;
  paddleColor?: string;
}

export interface Room {
  id: string;
  name: string;
  creatorId: string;
  creatorName: string;
  scoreLimit: ScoreLimit;
  fieldSize: FieldSize;
  gameMode: GameMode;
  aiDifficulty?: AiDifficulty;
  teamVariant?: TeamVariant;
  mapTheme: MapTheme;
  advancedMode?: boolean;
  status: RoomStatus;
  players: { left?: RoomPlayer; right?: RoomPlayer };
  teamPlayers?: RoomPlayer[];
  polygonPlayers?: PolygonRoomPlayer[];
  maxPlayers?: number; // polygon mode: 3-8
  spectatorCount: number;
  createdAt: number;
}

// ─── Polygon Mode ──────────────────────────────────────────

export interface PolygonRoomPlayer {
  id: string;
  displayName: string;
  sideIndex: number;
  isAnonymous: boolean;
  paddleColor?: string;
}

export interface PolygonVertex {
  x: number;
  y: number;
}

export interface PolygonGeometry {
  sides: number;
  vertices: PolygonVertex[];
  center: PolygonVertex;
  radius: number;
}

export interface PolygonPlayerState {
  playerId: string;
  displayName: string;
  sideIndex: number;
  paddlePos: number; // 0-1 along edge
  paddleLength: number; // fraction of side length
  goalsConceded: number;
  eliminated: boolean;
  paddleColor: string;
}

export interface PolygonShield {
  sideIndex: number;
  active: boolean;
}

export interface PolygonGameState {
  phase: GamePhase;
  tick: number;
  ball: Ball;
  polygon: PolygonGeometry;
  players: PolygonPlayerState[];
  eliminationOrder: string[]; // player IDs in order of elimination
  eliminationThreshold: number;
  countdown: number;
  rallies: number;
  powerUps?: PowerUp[];
  activeEffects?: ActiveEffect[];
  extraBalls?: Ball[];
  shields?: PolygonShield[];
}
