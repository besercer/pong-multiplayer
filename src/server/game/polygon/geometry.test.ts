import { describe, it, expect } from "vitest";
import {
  generateVertices,
  createPolygon,
  getEdge,
  getAllEdges,
  edgeLength,
  edgeMidpoint,
  pointOnEdge,
  edgeInwardNormal,
  edgeOutwardNormal,
  distanceToEdge,
  projectOntoEdge,
  isPointInPolygon,
  shrinkPolygon,
  redistributePlayers,
  signedDistanceToEdgeLine,
  vec2Length,
  vec2Normalize,
  vec2Dot,
  vec2Reflect,
  vec2Distance,
} from "./geometry";
import { POLYGON_CENTER_X, POLYGON_CENTER_Y, POLYGON_RADIUS } from "./constants";

// ─── Vertex Generation ──────────────────────────────────────────

describe("generateVertices", () => {
  it("generates correct number of vertices for each polygon size", () => {
    for (let n = 3; n <= 8; n++) {
      const vertices = generateVertices(n);
      expect(vertices).toHaveLength(n);
    }
  });

  it("first vertex is at top (12 o'clock position)", () => {
    const vertices = generateVertices(4);
    // First vertex should be directly above center
    expect(vertices[0].x).toBeCloseTo(POLYGON_CENTER_X, 5);
    expect(vertices[0].y).toBeCloseTo(POLYGON_CENTER_Y - POLYGON_RADIUS, 5);
  });

  it("all vertices are equidistant from center", () => {
    for (let n = 3; n <= 8; n++) {
      const vertices = generateVertices(n);
      for (const v of vertices) {
        const dist = Math.sqrt(
          (v.x - POLYGON_CENTER_X) ** 2 + (v.y - POLYGON_CENTER_Y) ** 2,
        );
        expect(dist).toBeCloseTo(POLYGON_RADIUS, 5);
      }
    }
  });

  it("vertices are evenly spaced angularly", () => {
    const vertices = generateVertices(6); // hexagon
    const expectedAngle = (2 * Math.PI) / 6;

    for (let i = 0; i < 6; i++) {
      const v1 = vertices[i];
      const v2 = vertices[(i + 1) % 6];
      const angle1 = Math.atan2(v1.y - POLYGON_CENTER_Y, v1.x - POLYGON_CENTER_X);
      const angle2 = Math.atan2(v2.y - POLYGON_CENTER_Y, v2.x - POLYGON_CENTER_X);
      let diff = angle2 - angle1;
      if (diff < 0) diff += 2 * Math.PI;
      expect(diff).toBeCloseTo(expectedAngle, 5);
    }
  });

  it("accepts custom center and radius", () => {
    const vertices = generateVertices(3, 0.3, 0.7, 0.2);
    for (const v of vertices) {
      const dist = Math.sqrt((v.x - 0.3) ** 2 + (v.y - 0.7) ** 2);
      expect(dist).toBeCloseTo(0.2, 5);
    }
  });

  it("throws for invalid side counts", () => {
    expect(() => generateVertices(2)).toThrow();
    expect(() => generateVertices(9)).toThrow();
    expect(() => generateVertices(0)).toThrow();
  });
});

// ─── Polygon Creation ───────────────────────────────────────────

describe("createPolygon", () => {
  it("creates polygon with correct properties", () => {
    const poly = createPolygon(5);
    expect(poly.sides).toBe(5);
    expect(poly.vertices).toHaveLength(5);
    expect(poly.center).toEqual({ x: POLYGON_CENTER_X, y: POLYGON_CENTER_Y });
    expect(poly.radius).toBe(POLYGON_RADIUS);
  });
});

// ─── Edge Utilities ─────────────────────────────────────────────

describe("getEdge", () => {
  it("returns correct start and end vertices", () => {
    const poly = createPolygon(4); // square
    const edge0 = getEdge(poly, 0);
    expect(edge0.start).toEqual(poly.vertices[0]);
    expect(edge0.end).toEqual(poly.vertices[1]);
    expect(edge0.index).toBe(0);
  });

  it("wraps around for last edge", () => {
    const poly = createPolygon(4);
    const edge3 = getEdge(poly, 3);
    expect(edge3.start).toEqual(poly.vertices[3]);
    expect(edge3.end).toEqual(poly.vertices[0]);
  });
});

describe("getAllEdges", () => {
  it("returns correct number of edges", () => {
    const poly = createPolygon(6);
    const edges = getAllEdges(poly);
    expect(edges).toHaveLength(6);
  });
});

describe("edgeLength", () => {
  it("all edges of a regular polygon have equal length", () => {
    const poly = createPolygon(5);
    const edges = getAllEdges(poly);
    const firstLength = edgeLength(edges[0]);

    for (const edge of edges) {
      expect(edgeLength(edge)).toBeCloseTo(firstLength, 5);
    }
  });

  it("edge length matches geometric formula", () => {
    // Side length of regular polygon = 2 * R * sin(π/n)
    for (let n = 3; n <= 8; n++) {
      const poly = createPolygon(n);
      const edge = getEdge(poly, 0);
      const expected = 2 * POLYGON_RADIUS * Math.sin(Math.PI / n);
      expect(edgeLength(edge)).toBeCloseTo(expected, 5);
    }
  });
});

describe("edgeMidpoint", () => {
  it("returns point equidistant from start and end", () => {
    const poly = createPolygon(4);
    const edge = getEdge(poly, 0);
    const mid = edgeMidpoint(edge);

    const d1 = vec2Distance(mid, edge.start);
    const d2 = vec2Distance(mid, edge.end);
    expect(d1).toBeCloseTo(d2, 5);
  });
});

describe("pointOnEdge", () => {
  it("t=0 returns start vertex", () => {
    const poly = createPolygon(4);
    const edge = getEdge(poly, 0);
    const p = pointOnEdge(edge, 0);
    expect(p.x).toBeCloseTo(edge.start.x, 5);
    expect(p.y).toBeCloseTo(edge.start.y, 5);
  });

  it("t=1 returns end vertex", () => {
    const poly = createPolygon(4);
    const edge = getEdge(poly, 0);
    const p = pointOnEdge(edge, 1);
    expect(p.x).toBeCloseTo(edge.end.x, 5);
    expect(p.y).toBeCloseTo(edge.end.y, 5);
  });

  it("t=0.5 returns midpoint", () => {
    const poly = createPolygon(4);
    const edge = getEdge(poly, 0);
    const p = pointOnEdge(edge, 0.5);
    const mid = edgeMidpoint(edge);
    expect(p.x).toBeCloseTo(mid.x, 5);
    expect(p.y).toBeCloseTo(mid.y, 5);
  });
});

// ─── Normal Vectors ─────────────────────────────────────────────

describe("edgeInwardNormal", () => {
  it("normal points toward center", () => {
    const poly = createPolygon(6);
    const edges = getAllEdges(poly);

    for (const edge of edges) {
      const normal = edgeInwardNormal(edge, poly.center);
      const mid = edgeMidpoint(edge);

      // Normal + midpoint should point toward center
      const toCenter = {
        x: poly.center.x - mid.x,
        y: poly.center.y - mid.y,
      };
      const dot = vec2Dot(normal, toCenter);
      expect(dot).toBeGreaterThan(0);
    }
  });

  it("normal is unit length", () => {
    const poly = createPolygon(5);
    const edge = getEdge(poly, 0);
    const normal = edgeInwardNormal(edge, poly.center);
    expect(vec2Length(normal)).toBeCloseTo(1, 5);
  });
});

describe("edgeOutwardNormal", () => {
  it("outward normal points away from center", () => {
    const poly = createPolygon(4);
    const edge = getEdge(poly, 0);
    const normal = edgeOutwardNormal(edge, poly.center);
    const mid = edgeMidpoint(edge);

    const toCenter = {
      x: poly.center.x - mid.x,
      y: poly.center.y - mid.y,
    };
    const dot = vec2Dot(normal, toCenter);
    expect(dot).toBeLessThan(0);
  });
});

// ─── Distance & Projection ─────────────────────────────────────

describe("distanceToEdge", () => {
  it("distance from center to edge is the apothem", () => {
    // Apothem = R * cos(π/n) for regular polygon
    for (let n = 3; n <= 8; n++) {
      const poly = createPolygon(n);
      const edge = getEdge(poly, 0);
      const { distance } = distanceToEdge(poly.center, edge);
      const expectedApothem = POLYGON_RADIUS * Math.cos(Math.PI / n);
      expect(distance).toBeCloseTo(expectedApothem, 4);
    }
  });

  it("distance from vertex to adjacent edge is zero", () => {
    const poly = createPolygon(4);
    const edge = getEdge(poly, 0);
    const { distance, t } = distanceToEdge(poly.vertices[0], edge);
    expect(distance).toBeCloseTo(0, 5);
    expect(t).toBeCloseTo(0, 5);
  });

  it("returns t parameter along edge", () => {
    const poly = createPolygon(4);
    const edge = getEdge(poly, 0);
    const mid = edgeMidpoint(edge);
    const { t } = distanceToEdge(mid, edge);
    expect(t).toBeCloseTo(0.5, 4);
  });
});

describe("projectOntoEdge", () => {
  it("projects midpoint to t=0.5", () => {
    const poly = createPolygon(4);
    const edge = getEdge(poly, 0);
    const mid = edgeMidpoint(edge);
    const t = projectOntoEdge(mid, edge);
    expect(t).toBeCloseTo(0.5, 4);
  });

  it("clamps projection to [0, 1]", () => {
    const poly = createPolygon(4);
    const edge = getEdge(poly, 0);
    // Far outside edge range
    const t = projectOntoEdge({ x: -10, y: -10 }, edge);
    expect(t).toBeGreaterThanOrEqual(0);
    expect(t).toBeLessThanOrEqual(1);
  });
});

// ─── Point-in-Polygon ──────────────────────────────────────────

describe("isPointInPolygon", () => {
  it("center is inside polygon", () => {
    for (let n = 3; n <= 8; n++) {
      const poly = createPolygon(n);
      expect(isPointInPolygon(poly.center, poly)).toBe(true);
    }
  });

  it("point far outside is not inside polygon", () => {
    const poly = createPolygon(4);
    expect(isPointInPolygon({ x: 0, y: 0 }, poly)).toBe(false);
    expect(isPointInPolygon({ x: 1, y: 1 }, poly)).toBe(false);
  });

  it("point slightly inside edge is inside", () => {
    const poly = createPolygon(4);
    // Move slightly inward from edge midpoint
    const edge = getEdge(poly, 0);
    const mid = edgeMidpoint(edge);
    const normal = edgeInwardNormal(edge, poly.center);
    const inside = { x: mid.x + normal.x * 0.01, y: mid.y + normal.y * 0.01 };
    expect(isPointInPolygon(inside, poly)).toBe(true);
  });

  it("point slightly outside edge is outside", () => {
    const poly = createPolygon(4);
    const edge = getEdge(poly, 0);
    const mid = edgeMidpoint(edge);
    const outNormal = edgeOutwardNormal(edge, poly.center);
    const outside = { x: mid.x + outNormal.x * 0.01, y: mid.y + outNormal.y * 0.01 };
    expect(isPointInPolygon(outside, poly)).toBe(false);
  });
});

// ─── Polygon Reshaping ─────────────────────────────────────────

describe("shrinkPolygon", () => {
  it("reduces sides by one", () => {
    const poly = createPolygon(6);
    const smaller = shrinkPolygon(poly);
    expect(smaller.sides).toBe(5);
    expect(smaller.vertices).toHaveLength(5);
  });

  it("preserves center and radius", () => {
    const poly = createPolygon(6);
    const smaller = shrinkPolygon(poly);
    expect(smaller.center).toEqual(poly.center);
    expect(smaller.radius).toBe(poly.radius);
  });

  it("throws when trying to shrink below minimum", () => {
    const poly = createPolygon(3);
    expect(() => shrinkPolygon(poly)).toThrow();
  });

  it("can shrink from 8 all the way to 3", () => {
    let poly = createPolygon(8);
    for (let expected = 7; expected >= 3; expected--) {
      poly = shrinkPolygon(poly);
      expect(poly.sides).toBe(expected);
    }
  });
});

describe("redistributePlayers", () => {
  it("assigns sequential indices preserving order", () => {
    const players = [
      { playerId: "a", sideIndex: 0 },
      { playerId: "b", sideIndex: 2 },
      { playerId: "c", sideIndex: 4 },
    ];
    const result = redistributePlayers(players, 3);
    expect(result.get("a")).toBe(0);
    expect(result.get("b")).toBe(1);
    expect(result.get("c")).toBe(2);
  });

  it("maintains relative order regardless of initial indices", () => {
    const players = [
      { playerId: "c", sideIndex: 5 },
      { playerId: "a", sideIndex: 1 },
      { playerId: "b", sideIndex: 3 },
    ];
    const result = redistributePlayers(players, 3);
    // Sorted by sideIndex: a(1), b(3), c(5)
    expect(result.get("a")).toBe(0);
    expect(result.get("b")).toBe(1);
    expect(result.get("c")).toBe(2);
  });

  it("works for single player", () => {
    const players = [{ playerId: "solo", sideIndex: 4 }];
    const result = redistributePlayers(players, 3);
    expect(result.get("solo")).toBe(0);
  });
});

// ─── Signed Distance ────────────────────────────────────────────

describe("signedDistanceToEdgeLine", () => {
  it("center has positive signed distance (inside)", () => {
    const poly = createPolygon(4);
    const edge = getEdge(poly, 0);
    const dist = signedDistanceToEdgeLine(poly.center, edge, poly.center);
    expect(dist).toBeGreaterThan(0);
  });

  it("point outside polygon has negative signed distance", () => {
    const poly = createPolygon(4);
    const edge = getEdge(poly, 0);
    const outNormal = edgeOutwardNormal(edge, poly.center);
    const mid = edgeMidpoint(edge);
    const outside = { x: mid.x + outNormal.x * 0.1, y: mid.y + outNormal.y * 0.1 };
    const dist = signedDistanceToEdgeLine(outside, edge, poly.center);
    expect(dist).toBeLessThan(0);
  });
});

// ─── Vector Utilities ───────────────────────────────────────────

describe("vec2 utilities", () => {
  it("vec2Length calculates correctly", () => {
    expect(vec2Length({ x: 3, y: 4 })).toBe(5);
    expect(vec2Length({ x: 0, y: 0 })).toBe(0);
    expect(vec2Length({ x: 1, y: 0 })).toBe(1);
  });

  it("vec2Normalize returns unit vector", () => {
    const n = vec2Normalize({ x: 3, y: 4 });
    expect(vec2Length(n)).toBeCloseTo(1, 5);
    expect(n.x).toBeCloseTo(0.6, 5);
    expect(n.y).toBeCloseTo(0.8, 5);
  });

  it("vec2Normalize handles zero vector", () => {
    const n = vec2Normalize({ x: 0, y: 0 });
    expect(n).toEqual({ x: 0, y: 0 });
  });

  it("vec2Dot calculates correctly", () => {
    expect(vec2Dot({ x: 1, y: 0 }, { x: 0, y: 1 })).toBe(0); // perpendicular
    expect(vec2Dot({ x: 1, y: 0 }, { x: 1, y: 0 })).toBe(1); // parallel
    expect(vec2Dot({ x: 2, y: 3 }, { x: 4, y: 5 })).toBe(23);
  });

  it("vec2Reflect reflects correctly", () => {
    // Ball going right, hitting vertical wall (normal pointing left)
    const v = { x: 1, y: 0 };
    const n = { x: -1, y: 0 };
    const reflected = vec2Reflect(v, n);
    expect(reflected.x).toBeCloseTo(-1, 5);
    expect(reflected.y).toBeCloseTo(0, 5);
  });

  it("vec2Reflect preserves speed", () => {
    const v = { x: 0.6, y: 0.8 };
    const n = { x: 0, y: -1 };
    const reflected = vec2Reflect(v, n);
    expect(vec2Length(reflected)).toBeCloseTo(vec2Length(v), 5);
  });

  it("vec2Distance calculates correctly", () => {
    expect(vec2Distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(vec2Distance({ x: 1, y: 1 }, { x: 1, y: 1 })).toBe(0);
  });
});
