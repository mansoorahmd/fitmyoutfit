/**
 * Fewer triangles for a simulated piece of cloth: edge collapse by quadric error (Garland and Heckbert). Style3D
 * simulates a woven cloth on a mesh of 5 to 8 mm, far finer than the editor shows; flat cloth needs few triangles,
 * folds need more. Plain functions over typed arrays, no files, no dependency.
 *
 * What it keeps, so the rest of the processor needs no change:
 * - every vertex on the piece's edge (an edge of one triangle) stays where it is. The seams between pieces, the
 *   outline traced from the UV boundary and the weld of the seams all work on those vertices;
 * - a collapse moves one vertex onto its neighbour (the neighbour keeps its position and its UV), so every kept
 *   vertex has the position and UV it had, and no new vertex is made;
 * - a collapse is refused when it would flip a triangle in 3D or in the flat UV layout, or would make the mesh
 *   non-manifold (the link condition), so the surface stays one sheet, and the flat piece never folds over itself.
 *
 * The cost of a collapse is the quadric error: the sum of squared distances of the surviving vertex to the planes
 * of all triangles that were merged into it, in the positions' unit (metres here). No collapse is made whose
 * cost is above `maxError` squared. A flat region merges without limit (its planes are the same), a fold stops
 * merging when the planes it would cross are `maxError` away, with the number of planes counting.
 */

export interface SimplifyInput {
  /** Three values per vertex. */
  positions: ArrayLike<number>;
  /** Two values per vertex (the flat pattern). */
  uvs: ArrayLike<number>;
  indices: ArrayLike<number>;
}

export interface SimplifyOptions {
  /** The largest distance (the positions' unit) a collapse may move the surface by, as the quadric error measures it. */
  maxError: number;
  /** Never go below this many triangles (default 0). */
  minTriangles?: number;
}

export interface SimplifyResult {
  positions: Float64Array;
  uvs: Float64Array;
  indices: Uint32Array;
  /** For each new vertex, the vertex it was in the input. */
  source: Uint32Array;
  collapses: number;
  /** The largest error (a distance) of any collapse made. */
  maxErrorReached: number;
}

type Quadric = Float64Array;
const Q = 10;

function planeQuadric(out: Quadric, base: number, nx: number, ny: number, nz: number, d: number, weight: number): void {
  out[base]! += weight * nx * nx;
  out[base + 1]! += weight * nx * ny;
  out[base + 2]! += weight * nx * nz;
  out[base + 3]! += weight * nx * d;
  out[base + 4]! += weight * ny * ny;
  out[base + 5]! += weight * ny * nz;
  out[base + 6]! += weight * ny * d;
  out[base + 7]! += weight * nz * nz;
  out[base + 8]! += weight * nz * d;
  out[base + 9]! += weight * d * d;
}

/** vᵀ(Qa + Qb)v for the point (x, y, z). */
function error(q: Quadric, a: number, b: number, x: number, y: number, z: number): number {
  const g = (k: number) => q[a * Q + k]! + q[b * Q + k]!;
  const e = g(0) * x * x + 2 * g(1) * x * y + 2 * g(2) * x * z + 2 * g(3) * x + g(4) * y * y + 2 * g(5) * y * z + 2 * g(6) * y + g(7) * z * z + 2 * g(8) * z + g(9);
  return Math.max(0, e);
}

/** A binary min-heap of collapses. */
class Heap {
  private cost: number[] = [];
  private data: Array<{ from: number; to: number; fromVersion: number; toVersion: number }> = [];
  get size() {
    return this.data.length;
  }
  push(cost: number, item: { from: number; to: number; fromVersion: number; toVersion: number }): void {
    let i = this.data.length;
    this.cost.push(cost);
    this.data.push(item);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.cost[parent]! <= this.cost[i]!) break;
      this.swap(i, parent);
      i = parent;
    }
  }
  pop(): { cost: number; item: { from: number; to: number; fromVersion: number; toVersion: number } } {
    const top = { cost: this.cost[0]!, item: this.data[0]! };
    const lastCost = this.cost.pop()!;
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.cost[0] = lastCost;
      this.data[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.data.length && this.cost[l]! < this.cost[m]!) m = l;
        if (r < this.data.length && this.cost[r]! < this.cost[m]!) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(i: number, j: number): void {
    [this.cost[i], this.cost[j]] = [this.cost[j]!, this.cost[i]!];
    [this.data[i], this.data[j]] = [this.data[j]!, this.data[i]!];
  }
}

export function simplifyMesh(input: SimplifyInput, options: SimplifyOptions): SimplifyResult {
  const n = Math.floor(input.positions.length / 3);
  const tCount = Math.floor(input.indices.length / 3);
  const pos = Float64Array.from(input.positions);
  const uv = Float64Array.from(input.uvs);
  const tri = Uint32Array.from(input.indices);
  const alive = new Uint8Array(tCount).fill(1);
  const vertexTriangles: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
  for (let t = 0; t < tCount; t++) for (let k = 0; k < 3; k++) vertexTriangles[tri[t * 3 + k]!]!.add(t);

  // Locked vertices: the ends of every edge that is not shared by exactly two triangles.
  const edgeCount = new Map<number, number>();
  const edgeKey = (a: number, b: number) => (a < b ? a * n + b : b * n + a);
  for (let t = 0; t < tCount; t++) {
    for (let k = 0; k < 3; k++) {
      const key = edgeKey(tri[t * 3 + k]!, tri[t * 3 + ((k + 1) % 3)]!);
      edgeCount.set(key, (edgeCount.get(key) ?? 0) + 1);
    }
  }
  const locked = new Uint8Array(n);
  for (const [key, count] of edgeCount) {
    if (count !== 2) {
      locked[Math.floor(key / n)] = 1;
      locked[key % n] = 1;
    }
  }

  // Quadrics: the plane of each triangle, one unit of weight each.
  const quadrics = new Float64Array(n * Q);
  for (let t = 0; t < tCount; t++) {
    const [a, b, c] = [tri[t * 3]!, tri[t * 3 + 1]!, tri[t * 3 + 2]!];
    const ux = pos[b * 3]! - pos[a * 3]!;
    const uy = pos[b * 3 + 1]! - pos[a * 3 + 1]!;
    const uz = pos[b * 3 + 2]! - pos[a * 3 + 2]!;
    const vx = pos[c * 3]! - pos[a * 3]!;
    const vy = pos[c * 3 + 1]! - pos[a * 3 + 1]!;
    const vz = pos[c * 3 + 2]! - pos[a * 3 + 2]!;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-18) continue;
    nx /= len;
    ny /= len;
    nz /= len;
    const d = -(nx * pos[a * 3]! + ny * pos[a * 3 + 1]! + nz * pos[a * 3 + 2]!);
    for (const v of [a, b, c]) planeQuadric(quadrics, v * Q, nx, ny, nz, d, 1);
  }
  const version = new Uint32Array(n);
  const removed = new Uint8Array(n);
  const neighbours = (v: number): Set<number> => {
    const out = new Set<number>();
    for (const t of vertexTriangles[v]!) for (let k = 0; k < 3; k++) if (tri[t * 3 + k] !== v) out.add(tri[t * 3 + k]!);
    return out;
  };
  /** The collapse's cost: the sum of the squared distances of `to` from the planes merged so far (a distance squared, times their number). */
  const costOf = (from: number, to: number) => error(quadrics, from, to, pos[to * 3]!, pos[to * 3 + 1]!, pos[to * 3 + 2]!);

  const heap = new Heap();
  const pushEdges = (v: number) => {
    for (const w of neighbours(v)) {
      if (!locked[v]) heap.push(costOf(v, w), { from: v, to: w, fromVersion: version[v]!, toVersion: version[w]! });
      if (!locked[w]) heap.push(costOf(w, v), { from: w, to: v, fromVersion: version[w]!, toVersion: version[v]! });
    }
  };
  for (let v = 0; v < n; v++) {
    for (const w of neighbours(v)) {
      if (w < v) continue;
      if (!locked[v]) heap.push(costOf(v, w), { from: v, to: w, fromVersion: 0, toVersion: 0 });
      if (!locked[w]) heap.push(costOf(w, v), { from: w, to: v, fromVersion: 0, toVersion: 0 });
    }
  }

  const signedUvArea = (a: number, b: number, c: number, replace?: { from: number; to: number }) => {
    const p = (v: number) => (replace && v === replace.from ? replace.to : v);
    const [pa, pb, pc] = [p(a), p(b), p(c)];
    return (uv[pb * 2]! - uv[pa * 2]!) * (uv[pc * 2 + 1]! - uv[pa * 2 + 1]!) - (uv[pb * 2 + 1]! - uv[pa * 2 + 1]!) * (uv[pc * 2]! - uv[pa * 2]!);
  };
  const normalOf = (a: number, b: number, c: number, replace?: { from: number; to: number }): [number, number, number] => {
    const p = (v: number) => (replace && v === replace.from ? replace.to : v);
    const [pa, pb, pc] = [p(a), p(b), p(c)];
    const ux = pos[pb * 3]! - pos[pa * 3]!;
    const uy = pos[pb * 3 + 1]! - pos[pa * 3 + 1]!;
    const uz = pos[pb * 3 + 2]! - pos[pa * 3 + 2]!;
    const vx = pos[pc * 3]! - pos[pa * 3]!;
    const vy = pos[pc * 3 + 1]! - pos[pa * 3 + 1]!;
    const vz = pos[pc * 3 + 2]! - pos[pa * 3 + 2]!;
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  };

  /** Whether moving `from` onto `to` keeps the surface a sheet, in 3D and in the flat layout. */
  const allowed = (from: number, to: number): boolean => {
    const shared: number[] = [];
    for (const t of vertexTriangles[from]!) if (vertexTriangles[to]!.has(t)) shared.push(t);
    if (shared.length === 0) return false;
    // Link condition: the vertices both touch are exactly the third corners of the triangles on the edge.
    const common = new Set<number>();
    const toNeighbours = neighbours(to);
    for (const w of neighbours(from)) if (toNeighbours.has(w)) common.add(w);
    if (common.size !== shared.length) return false;
    for (const t of vertexTriangles[from]!) {
      if (vertexTriangles[to]!.has(t)) continue;
      const [a, b, c] = [tri[t * 3]!, tri[t * 3 + 1]!, tri[t * 3 + 2]!];
      const before = normalOf(a, b, c);
      const after = normalOf(a, b, c, { from, to });
      const lb = Math.hypot(...before);
      const la = Math.hypot(...after);
      if (la < 1e-18 || lb < 1e-18) return false;
      if ((before[0] * after[0] + before[1] * after[1] + before[2] * after[2]) / (lb * la) < 0.5) return false;
      const uvBefore = signedUvArea(a, b, c);
      const uvAfter = signedUvArea(a, b, c, { from, to });
      if (uvBefore * uvAfter <= 0 || Math.abs(uvAfter) < 0.05 * Math.abs(uvBefore)) return false;
    }
    return true;
  };

  let triangles = tCount;
  const floor = options.minTriangles ?? 0;
  let collapses = 0;
  let maxReached = 0;
  const limit = options.maxError * options.maxError;
  while (heap.size > 0 && triangles > floor) {
    const { cost, item } = heap.pop();
    if (cost > limit) break;
    const { from, to } = item;
    if (removed[from] || removed[to] || item.fromVersion !== version[from] || item.toVersion !== version[to]) continue;
    if (!allowed(from, to)) continue;
    // Collapse: `from` goes, `to` stays.
    for (const t of [...vertexTriangles[from]!]) {
      if (vertexTriangles[to]!.has(t)) {
        alive[t] = 0;
        triangles--;
        for (let k = 0; k < 3; k++) vertexTriangles[tri[t * 3 + k]!]!.delete(t);
      } else {
        for (let k = 0; k < 3; k++) if (tri[t * 3 + k] === from) tri[t * 3 + k] = to;
        vertexTriangles[from]!.delete(t);
        vertexTriangles[to]!.add(t);
      }
    }
    removed[from] = 1;
    for (let k = 0; k < Q; k++) quadrics[to * Q + k]! += quadrics[from * Q + k]!;
    version[to]!++;
    collapses++;
    maxReached = Math.max(maxReached, Math.sqrt(cost));
    // The collapses round `to` have new costs (and may have become allowed): old entries go stale, new ones are pushed.
    const around = neighbours(to);
    for (const w of around) version[w]!++;
    pushEdges(to);
    for (const w of around) pushEdges(w);
  }

  // Compact.
  const newIndex = new Int32Array(n).fill(-1);
  const kept: number[] = [];
  const indices: number[] = [];
  for (let t = 0; t < tCount; t++) {
    if (!alive[t]) continue;
    for (let k = 0; k < 3; k++) {
      const v = tri[t * 3 + k]!;
      if (newIndex[v]! < 0) {
        newIndex[v] = kept.length;
        kept.push(v);
      }
      indices.push(newIndex[v]!);
    }
  }
  const positions = new Float64Array(kept.length * 3);
  const uvs = new Float64Array(kept.length * 2);
  kept.forEach((v, k) => {
    positions.set(pos.subarray(v * 3, v * 3 + 3), k * 3);
    uvs.set(uv.subarray(v * 2, v * 2 + 2), k * 2);
  });
  return { positions, uvs, indices: Uint32Array.from(indices), source: Uint32Array.from(kept), collapses, maxErrorReached: maxReached };
}
