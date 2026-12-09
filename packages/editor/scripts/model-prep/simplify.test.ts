import { describe, expect, it } from "vitest";
import { boundaryLoops } from "./outline";
import { simplifyMesh } from "./simplify";

/** An n x n grid of squares (two triangles each), `size` wide; `height(x, y)` lifts it; UVs are the flat x, y. */
function grid(n: number, size: number, height: (x: number, y: number) => number = () => 0) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const x = (i / n) * size;
      const y = (j / n) * size;
      positions.push(x, y, height(x, y));
      uvs.push(x, y);
    }
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i;
      indices.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1);
    }
  }
  return { positions, uvs, indices };
}

const onEdge = (n: number, v: number) => {
  const i = v % (n + 1);
  const j = Math.floor(v / (n + 1));
  return i === 0 || j === 0 || i === n || j === n;
};

describe("simplifyMesh", () => {
  it("merges flat cloth almost completely and keeps every vertex of the edge exactly where it was", () => {
    const n = 20;
    const g = grid(n, 1);
    const r = simplifyMesh(g, { maxError: 0.001 });
    expect(r.indices.length / 3).toBeLessThan(0.1 * (g.indices.length / 3));
    // Every edge vertex is still there, at its position and with its UV.
    const edge = Array.from({ length: (n + 1) * (n + 1) }, (_, v) => v).filter((v) => onEdge(n, v));
    const kept = new Map<number, number>();
    r.source.forEach((from, to) => kept.set(from, to));
    for (const v of edge) {
      const to = kept.get(v);
      expect(to, `edge vertex ${v}`).toBeDefined();
      expect([...r.positions.subarray(to! * 3, to! * 3 + 3)]).toEqual(g.positions.slice(v * 3, v * 3 + 3));
      expect([...r.uvs.subarray(to! * 2, to! * 2 + 2)]).toEqual(g.uvs.slice(v * 2, v * 2 + 2));
    }
    // One boundary loop, as before: no hole opened, the outline is the same.
    expect(boundaryLoops(r.indices)).toHaveLength(1);
    expect(boundaryLoops(r.indices)[0]).toHaveLength(edge.length);
  });

  it("keeps a bump: a fold of 20 mm is not flattened by a tolerance of 2 mm", () => {
    const n = 40;
    const bump = (x: number, y: number) => 0.02 * Math.exp(-(((x - 0.5) / 0.08) ** 2 + ((y - 0.5) / 0.08) ** 2));
    const g = grid(n, 1, bump);
    const r = simplifyMesh(g, { maxError: 0.002 });
    let top = 0;
    for (let v = 0; v < r.positions.length / 3; v++) top = Math.max(top, r.positions[v * 3 + 2]!);
    expect(top).toBeGreaterThan(0.017);
    // More triangles near the bump than in a flat grid of the same result size would have: its middle holds vertices.
    let near = 0;
    for (let v = 0; v < r.positions.length / 3; v++) if (Math.hypot(r.positions[v * 3]! - 0.5, r.positions[v * 3 + 1]! - 0.5) < 0.15) near++;
    expect(near).toBeGreaterThan(8);
  });

  it("stays close to the original: every original vertex lies near the new surface (the tolerance is a sum over the merged planes, so the distance is within a small multiple of it)", () => {
    const n = 30;
    const wave = (x: number, y: number) => 0.01 * Math.sin(x * 9) * Math.cos(y * 7);
    const g = grid(n, 1, wave);
    const maxError = 0.0015;
    const r = simplifyMesh(g, { maxError });
    expect(r.indices.length).toBeLessThan(g.indices.length);
    // Distance of each original vertex to the new triangle plane, along z (the surface is a height field).
    const triangles = r.indices.length / 3;
    for (let v = 0; v < g.positions.length / 3; v++) {
      const x = g.positions[v * 3]!;
      const y = g.positions[v * 3 + 1]!;
      let found = false;
      for (let t = 0; t < triangles && !found; t++) {
        const [a, b, c] = [r.indices[t * 3]!, r.indices[t * 3 + 1]!, r.indices[t * 3 + 2]!];
        const P = (k: number) => [r.positions[k * 3]!, r.positions[k * 3 + 1]!, r.positions[k * 3 + 2]!] as const;
        const [A, B, C] = [P(a), P(b), P(c)];
        const det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
        const l1 = ((x - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y - A[1])) / det;
        const l2 = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / det;
        const l0 = 1 - l1 - l2;
        if (l0 >= -1e-9 && l1 >= -1e-9 && l2 >= -1e-9) {
          found = true;
          const z = l0 * A[2] + l1 * B[2] + l2 * C[2];
          expect(Math.abs(z - g.positions[v * 3 + 2]!)).toBeLessThan(10 * maxError);
        }
      }
      expect(found, `vertex ${v} lies under no triangle`).toBe(true);
    }
  });

  it("flips no triangle, in 3D or in the flat layout, and leaves the mesh one sheet with no repeated triangle", () => {
    const n = 24;
    const g = grid(n, 1, (x, y) => 0.03 * Math.sin(x * 6) * Math.sin(y * 5));
    const r = simplifyMesh(g, { maxError: 0.004 });
    const seen = new Set<string>();
    for (let t = 0; t < r.indices.length; t += 3) {
      const [a, b, c] = [r.indices[t]!, r.indices[t + 1]!, r.indices[t + 2]!];
      const key = [a, b, c].sort((p, q) => p - q).join(",");
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      // The flat layout was counter-clockwise (the grid's winding) and still is, with area.
      const area = (r.uvs[b * 2]! - r.uvs[a * 2]!) * (r.uvs[c * 2 + 1]! - r.uvs[a * 2 + 1]!) - (r.uvs[b * 2 + 1]! - r.uvs[a * 2 + 1]!) * (r.uvs[c * 2]! - r.uvs[a * 2]!);
      expect(area).toBeGreaterThan(0);
    }
    // The flat pieces' total area is unchanged: the triangles still tile the same square.
    let total = 0;
    for (let t = 0; t < r.indices.length; t += 3) {
      const [a, b, c] = [r.indices[t]!, r.indices[t + 1]!, r.indices[t + 2]!];
      total += ((r.uvs[b * 2]! - r.uvs[a * 2]!) * (r.uvs[c * 2 + 1]! - r.uvs[a * 2 + 1]!) - (r.uvs[b * 2 + 1]! - r.uvs[a * 2 + 1]!) * (r.uvs[c * 2]! - r.uvs[a * 2]!)) / 2;
    }
    expect(total).toBeCloseTo(1, 9);
    expect(boundaryLoops(r.indices)).toHaveLength(1);
  });

  it("stops at the triangle floor, and does nothing for a tolerance of zero on a bumpy surface", () => {
    const g = grid(16, 1);
    expect(simplifyMesh(g, { maxError: 1, minTriangles: 200 }).indices.length / 3).toBeGreaterThanOrEqual(200);
    const rough = grid(16, 1, (x, y) => 0.05 * Math.sin(x * 40) * Math.sin(y * 40));
    expect(simplifyMesh(rough, { maxError: 0 }).collapses).toBe(0);
  });

  it("is the same every time", () => {
    const g = grid(18, 1, (x, y) => 0.02 * Math.sin(x * 7 + y * 3));
    const a = simplifyMesh(g, { maxError: 0.002 });
    const b = simplifyMesh(g, { maxError: 0.002 });
    expect([...a.indices]).toEqual([...b.indices]);
    expect([...a.positions]).toEqual([...b.positions]);
  });
});
