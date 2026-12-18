/**
 * What the export's geometry tells about each pattern piece, for working out the source record: its flat size in
 * millimetres, which way it faces, where its middle is and whether a point lies on it. Plain functions over arrays,
 * no files: the same steps process-stand-in-model.ts takes (UV scale measured against the 3D surface, the outside
 * found by rays, the piece frame), so a number here agrees with the product definition made later.
 */
import { applyFrame, pieceFrame } from "../model-prep/frame.js";
import { faceNormal, sideHitRates, TriangleGrid, type Vec3 } from "../model-prep/mesh3d.js";
import { decideUvScale, medianEdgeRatio } from "../model-prep/scale.js";
import { RULES } from "./rules.js";

/** One piece of the export: a mesh in the garment's world (metres, Y up, front +Z), with its UVs and triangles. */
export interface MeshInput {
  name: string;
  positions: Float64Array;
  uvs: Float64Array;
  indices: Uint32Array;
}

export interface PieceGeometry {
  name: string;
  /** The flat piece's size in millimetres, in the editor's piece frame. */
  width: number;
  height: number;
  /** The cloth's area on the garment, square metres. */
  area: number;
  triangles: number;
  /** The mean of the vertices, metres. */
  centre: Vec3;
  /** The mean outward normal over the area (length 1 for a flat piece, less for a curved one). */
  normal: Vec3;
  /** The middle of the piece's area, in the piece frame (millimetres from the top left, Y down, seen from outside). */
  centroid: { x: number; y: number };
  /** Millimetres of the flat piece per UV unit. */
  mmPerUv: number;
  /** The piece's triangles in the piece frame, for `onPiece`. */
  flat: { points: Float64Array; indices: Uint32Array };
}

export type Facing = "front" | "back" | "other";

export function facingOf(normal: Vec3): Facing {
  if (normal[2] > RULES.facingThreshold) return "front";
  if (normal[2] < -RULES.facingThreshold) return "back";
  return "other";
}

export interface AnalyseOptions {
  /** "normalised": UVs are a 0 to 1 layout, measured against the surface. "mm": UVs are millimetres. */
  uv: "normalised" | "mm";
  scaleTolerance: number;
}

/** Whether the point (piece frame, mm) lies on the piece: inside one of its triangles. */
export function onPiece(piece: Pick<PieceGeometry, "flat">, x: number, y: number): boolean {
  const { points, indices } = piece.flat;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t]! * 2;
    const b = indices[t + 1]! * 2;
    const c = indices[t + 2]! * 2;
    const d1 = (x - points[b]!) * (points[a + 1]! - points[b + 1]!) - (points[a]! - points[b]!) * (y - points[b + 1]!);
    const d2 = (x - points[c]!) * (points[b + 1]! - points[c + 1]!) - (points[b]! - points[c]!) * (y - points[c + 1]!);
    const d3 = (x - points[a]!) * (points[c + 1]! - points[a + 1]!) - (points[c]! - points[a]!) * (y - points[a + 1]!);
    const negative = d1 < 0 || d2 < 0 || d3 < 0;
    const positive = d1 > 0 || d2 > 0 || d3 > 0;
    if (!(negative && positive)) return true;
  }
  return false;
}

/** The pieces' geometry, in the order of the meshes. Needs at least one mesh, with positions, UVs and triangles each. */
export function analysePieces(meshes: readonly MeshInput[], options: AnalyseOptions): PieceGeometry[] {
  if (meshes.length === 0) throw new RangeError("the export has no meshes");
  for (const m of meshes) {
    if (m.indices.length === 0 || m.indices.length % 3 !== 0) throw new RangeError(`mesh "${m.name}" has no triangles`);
    if (m.uvs.length / 2 !== m.positions.length / 3) throw new RangeError(`mesh "${m.name}" has no UVs for every vertex`);
  }
  // Which side of each piece is outside: the side whose rays meet the least cloth.
  const grid = new TriangleGrid(meshes.map((m) => ({ positions: m.positions, indices: m.indices })), 0.02);
  const flips = meshes.map((m, i) => {
    const rates = sideHitRates(grid, i, { positions: m.positions, indices: m.indices }, { samples: 400, maxDistance: 1, offset: 0.0001, seed: 7 + i });
    return rates.back < rates.front;
  });
  const areas = meshes.map((m) => {
    let area = 0;
    for (let t = 0; t < m.indices.length / 3; t++) {
      const n = faceNormal({ positions: m.positions, indices: m.indices }, t);
      area += Math.hypot(n[0], n[1], n[2]) / 2;
    }
    return area;
  });
  // The UV scale: millimetres per UV unit.
  let scales: number[];
  if (options.uv === "mm") scales = meshes.map(() => 1);
  else {
    const decision = decideUvScale(
      meshes.map((m, i) => ({
        id: String(i),
        ratio: medianEdgeRatio(m.positions, m.uvs, m.indices, Array.from({ length: m.indices.length / 3 }, (_, t) => t)) * 1000,
        weight: areas[i]!,
      })),
      options.scaleTolerance,
    );
    scales = meshes.map((_, i) => decision.scales.get(String(i))!);
  }
  return meshes.map((m, i) => {
    const indices = new Uint32Array(m.indices);
    if (flips[i]) for (let t = 0; t < indices.length; t += 3) [indices[t + 1], indices[t + 2]] = [indices[t + 2]!, indices[t + 1]!];
    const count = m.positions.length / 3;
    const uvs = new Float64Array(count * 2);
    for (let k = 0; k < uvs.length; k++) uvs[k] = m.uvs[k]! * scales[i]!;
    const heights = Array.from({ length: count }, (_, k) => m.positions[k * 3 + 1]!);
    const frame = pieceFrame(uvs, heights, indices);
    const framed = new Float64Array(count * 2);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let k = 0; k < count; k++) {
      const p = applyFrame(frame, uvs[k * 2]!, uvs[k * 2 + 1]!);
      framed[k * 2] = p.x;
      framed[k * 2 + 1] = p.y;
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    for (let k = 0; k < count; k++) {
      framed[k * 2] = framed[k * 2]! - minX;
      framed[k * 2 + 1] = framed[k * 2 + 1]! - minY;
    }
    // The area centroid in the frame, and the mean outward normal on the garment.
    let flatArea = 0;
    let cx = 0;
    let cy = 0;
    const normal: Vec3 = [0, 0, 0];
    let surface = 0;
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t]! * 2;
      const b = indices[t + 1]! * 2;
      const c = indices[t + 2]! * 2;
      const area = Math.abs((framed[b]! - framed[a]!) * (framed[c + 1]! - framed[a + 1]!) - (framed[b + 1]! - framed[a + 1]!) * (framed[c]! - framed[a]!)) / 2;
      flatArea += area;
      cx += (area * (framed[a]! + framed[b]! + framed[c]!)) / 3;
      cy += (area * (framed[a + 1]! + framed[b + 1]! + framed[c + 1]!)) / 3;
      const n = faceNormal({ positions: m.positions, indices }, t / 3);
      for (let k = 0; k < 3; k++) normal[k] = normal[k]! + n[k]!;
      surface += Math.hypot(n[0], n[1], n[2]);
    }
    const centre: Vec3 = [0, 0, 0];
    for (let k = 0; k < count; k++) for (let a = 0; a < 3; a++) centre[a] = centre[a]! + m.positions[k * 3 + a]! / count;
    return {
      name: m.name,
      width: maxX - minX,
      height: maxY - minY,
      area: areas[i]!,
      triangles: indices.length / 3,
      centre,
      normal: surface > 0 ? [normal[0] / surface, normal[1] / surface, normal[2] / surface] : [0, 0, 0],
      centroid: flatArea > 0 ? { x: cx / flatArea, y: cy / flatArea } : { x: (maxX - minX) / 2, y: (maxY - minY) / 2 },
      mmPerUv: scales[i]!,
      flat: { points: framed, indices },
    };
  });
}
