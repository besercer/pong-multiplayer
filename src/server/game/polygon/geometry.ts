// ─── Polygon Geometry Utilities ─────────────────────────────────
// All coordinates are normalized 0-1. Polygon is inscribed in a circle.

import type { PolygonGeometry, PolygonVertex } from "../../../types/game";
import { POLYGON_CENTER_X, POLYGON_CENTER_Y, POLYGON_RADIUS, POLYGON_MIN_SIDES, POLYGON_MAX_SIDES } from "./constants";

// ─── Vertex Generation ──────────────────────────────────────────

/**
 * Generate vertices of a regular polygon inscribed in a circle.
 * First vertex is at the top (12 o'clock position).
 */
export function generateVertices(sides: number, cx = POLYGON_CENTER_X, cy = POLYGON_CENTER_Y, radius = POLYGON_RADIUS): PolygonVertex[] {
  if (sides < POLYGON_MIN_SIDES || sides > POLYGON_MAX_SIDES) {
    throw new Error(`Polygon sides must be between ${POLYGON_MIN_SIDES} and ${POLYGON_MAX_SIDES}, got ${sides}`);
  }

  const vertices: PolygonVertex[] = [];
  for (let i = 0; i < sides; i++) {
    // Start from top (-π/2) and go clockwise
    const angle = (2 * Math.PI * i) / sides - Math.PI / 2;
    vertices.push({
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    });
  }
  return vertices;
}

/**
 * Create a full PolygonGeometry from a side count.
 */
export function createPolygon(sides: number, cx = POLYGON_CENTER_X, cy = POLYGON_CENTER_Y, radius = POLYGON_RADIUS): PolygonGeometry {
  return {
    sides,
    vertices: generateVertices(sides, cx, cy, radius),
    center: { x: cx, y: cy },
    radius,
  };
}

// ─── Edge Utilities ─────────────────────────────────────────────

export interface Edge {
  start: PolygonVertex;
  end: PolygonVertex;
  index: number;
}

/**
 * Get the edge (side) at a given index.
 * Edge i goes from vertex[i] to vertex[(i+1) % N].
 */
export function getEdge(polygon: PolygonGeometry, index: number): Edge {
  const start = polygon.vertices[index];
  const end = polygon.vertices[(index + 1) % polygon.sides];
  return { start, end, index };
}

/**
 * Get all edges of the polygon.
 */
export function getAllEdges(polygon: PolygonGeometry): Edge[] {
  const edges: Edge[] = [];
  for (let i = 0; i < polygon.sides; i++) {
    edges.push(getEdge(polygon, i));
  }
  return edges;
}

/**
 * Length of an edge.
 */
export function edgeLength(edge: Edge): number {
  const dx = edge.end.x - edge.start.x;
  const dy = edge.end.y - edge.start.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Get the midpoint of an edge.
 */
export function edgeMidpoint(edge: Edge): PolygonVertex {
  return {
    x: (edge.start.x + edge.end.x) / 2,
    y: (edge.start.y + edge.end.y) / 2,
  };
}

/**
 * Get a point along an edge at parameter t ∈ [0, 1].
 * t=0 → start, t=1 → end.
 */
export function pointOnEdge(edge: Edge, t: number): PolygonVertex {
  return {
    x: edge.start.x + (edge.end.x - edge.start.x) * t,
    y: edge.start.y + (edge.end.y - edge.start.y) * t,
  };
}

// ─── Normal Vectors ─────────────────────────────────────────────

export interface Vec2 {
  x: number;
  y: number;
}

/**
 * Get the inward-pointing normal of an edge.
 * For a clockwise polygon, the inward normal is obtained by rotating
 * the edge direction 90° clockwise.
 */
export function edgeInwardNormal(edge: Edge, center: PolygonVertex): Vec2 {
  const dx = edge.end.x - edge.start.x;
  const dy = edge.end.y - edge.start.y;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len === 0) return { x: 0, y: 0 };

  // Two possible normals: (dy, -dx) and (-dy, dx)
  // Pick the one pointing toward the center
  const mid = edgeMidpoint(edge);
  const toCenter = { x: center.x - mid.x, y: center.y - mid.y };

  const n1 = { x: dy / len, y: -dx / len };
  const n2 = { x: -dy / len, y: dx / len };

  const dot1 = n1.x * toCenter.x + n1.y * toCenter.y;
  const dot2 = n2.x * toCenter.x + n2.y * toCenter.y;

  return dot1 > dot2 ? n1 : n2;
}

/**
 * Get the outward-pointing normal of an edge.
 */
export function edgeOutwardNormal(edge: Edge, center: PolygonVertex): Vec2 {
  const inward = edgeInwardNormal(edge, center);
  return { x: -inward.x, y: -inward.y };
}

// ─── Distance & Projection ─────────────────────────────────────

/**
 * Distance from a point to a line segment (edge).
 * Returns the closest distance and the parameter t along the segment.
 */
export function distanceToEdge(point: PolygonVertex, edge: Edge): { distance: number; t: number } {
  const dx = edge.end.x - edge.start.x;
  const dy = edge.end.y - edge.start.y;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    // Degenerate edge (zero length)
    const d = Math.sqrt((point.x - edge.start.x) ** 2 + (point.y - edge.start.y) ** 2);
    return { distance: d, t: 0 };
  }

  // Project point onto edge line, clamped to [0, 1]
  let t = ((point.x - edge.start.x) * dx + (point.y - edge.start.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));

  const closest = pointOnEdge(edge, t);
  const distance = Math.sqrt((point.x - closest.x) ** 2 + (point.y - closest.y) ** 2);

  return { distance, t };
}

/**
 * Project a point onto an edge line (unclamped t parameter).
 * Useful for mouse input projection.
 */
export function projectOntoEdge(point: PolygonVertex, edge: Edge): number {
  const dx = edge.end.x - edge.start.x;
  const dy = edge.end.y - edge.start.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return 0.5;

  const t = ((point.x - edge.start.x) * dx + (point.y - edge.start.y) * dy) / lenSq;
  return Math.max(0, Math.min(1, t));
}

// ─── Point-in-Polygon ──────────────────────────────────────────

/**
 * Check if a point is inside the polygon using ray-casting algorithm.
 */
export function isPointInPolygon(point: PolygonVertex, polygon: PolygonGeometry): boolean {
  let inside = false;
  const { vertices } = polygon;
  const n = vertices.length;

  for (let i = 0, j = n - 1; i < n; j = i++) {
    const vi = vertices[i];
    const vj = vertices[j];

    if (
      (vi.y > point.y) !== (vj.y > point.y) &&
      point.x < ((vj.x - vi.x) * (point.y - vi.y)) / (vj.y - vi.y) + vi.x
    ) {
      inside = !inside;
    }
  }

  return inside;
}

// ─── Polygon Reshaping ─────────────────────────────────────────

/**
 * Create a new polygon with one fewer side.
 * Returns the new polygon geometry.
 */
export function shrinkPolygon(polygon: PolygonGeometry, targetSides?: number): PolygonGeometry {
  const newSides = targetSides ?? polygon.sides - 1;
  if (newSides < POLYGON_MIN_SIDES) {
    throw new Error(`Cannot shrink polygon below ${POLYGON_MIN_SIDES} sides`);
  }
  return createPolygon(newSides, polygon.center.x, polygon.center.y, polygon.radius);
}

/**
 * Redistribute player side indices after a polygon reshape.
 * Players keep their relative order but are assigned to the new polygon's sides.
 *
 * @param activePlayers - Array of player IDs in their current side order
 * @param newSides - Number of sides in the new polygon
 * @returns Map from playerId to new side index
 */
export function redistributePlayers(
  activePlayers: Array<{ playerId: string; sideIndex: number }>,
  newSides: number,
): Map<string, number> {
  // Sort by current side index to maintain relative positioning
  const sorted = [...activePlayers].sort((a, b) => a.sideIndex - b.sideIndex);

  const result = new Map<string, number>();
  sorted.forEach((player, i) => {
    // Assign sequential side indices, wrapping if more players than sides
    result.set(player.playerId, i % newSides);
  });

  return result;
}

// ─── Signed Distance ────────────────────────────────────────────

/**
 * Signed distance from a point to an edge line (not segment).
 * Positive = on the inward side (toward center), Negative = outward.
 */
export function signedDistanceToEdgeLine(point: PolygonVertex, edge: Edge, center: PolygonVertex): number {
  const normal = edgeInwardNormal(edge, center);
  const mid = edgeMidpoint(edge);
  return (point.x - mid.x) * normal.x + (point.y - mid.y) * normal.y;
}

// ─── Vector Utilities ───────────────────────────────────────────

export function vec2Length(v: Vec2): number {
  return Math.sqrt(v.x * v.x + v.y * v.y);
}

export function vec2Normalize(v: Vec2): Vec2 {
  const len = vec2Length(v);
  if (len === 0) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

export function vec2Dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

/**
 * Reflect vector v around normal n.
 * v_reflected = v - 2 * dot(v, n) * n
 */
export function vec2Reflect(v: Vec2, n: Vec2): Vec2 {
  const d = 2 * vec2Dot(v, n);
  return { x: v.x - d * n.x, y: v.y - d * n.y };
}

export function vec2Distance(a: PolygonVertex, b: PolygonVertex): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}
