/**
 * Reads a Style3D GLB export into what the record is worked out from: one mesh per pattern piece, in the garment's
 * world (metres), with its UVs and triangles. The file is data only; nothing in it is run (model-prep/glb.ts).
 */
import { readAccessor, readGlb, worldMatrices, worldPositions } from "../model-prep/glb.js";
import type { MeshInput } from "./geometry.js";
import { RULES } from "./rules.js";

export interface ExportRead {
  meshes: MeshInput[];
  uv: "normalised" | "mm";
  /** Every triangle of every mesh. */
  triangles: number;
  generator: string;
  /** The garment's height in metres. */
  height: number;
}

export function readExport(bytes: Uint8Array): ExportRead {
  const glb = readGlb(bytes);
  const world = worldMatrices(glb.json);
  const meshes: MeshInput[] = [];
  let triangles = 0;
  let maxUv = 0;
  let lowest = Infinity;
  let highest = -Infinity;
  for (const [index, node] of (glb.json.nodes ?? []).entries()) {
    if (node.mesh === undefined) continue;
    const matrix = world.get(index);
    const mesh = glb.json.meshes?.[node.mesh];
    if (!matrix || !mesh) continue;
    const name = mesh.name ?? node.name ?? `mesh_${meshes.length + 1}`;
    // One surface per piece. Should a mesh have more primitives (an edge strip with no UV area), the one with the most UV area is the piece.
    let best: { positions: Float64Array; uvs: Float64Array; indices: Uint32Array; uvArea: number } | null = null;
    for (const prim of mesh.primitives) {
      if ((prim.mode ?? 4) !== 4) throw new Error(`mesh "${name}" is not a triangle list`);
      if (prim.attributes.POSITION === undefined || prim.attributes.TEXCOORD_0 === undefined || prim.indices === undefined) {
        throw new Error(`mesh "${name}" has no positions, UVs or indices (export with the flat pattern's UV layout)`);
      }
      const pos = readAccessor(glb, prim.attributes.POSITION);
      const uv = readAccessor(glb, prim.attributes.TEXCOORD_0);
      const idx = readAccessor(glb, prim.indices);
      if (pos.size !== 3 || uv.size !== 2 || idx.size !== 1 || uv.count !== pos.count || idx.count % 3 !== 0) throw new Error(`mesh "${name}" has unexpected accessor shapes`);
      const indices = Uint32Array.from(idx.values);
      for (const i of indices) if (i >= pos.count) throw new Error(`mesh "${name}" has an index out of range`);
      triangles += indices.length / 3;
      let uvArea = 0;
      for (let t = 0; t < indices.length; t += 3) {
        const [a, b, c] = [indices[t]!, indices[t + 1]!, indices[t + 2]!];
        uvArea += Math.abs((uv.values[b * 2]! - uv.values[a * 2]!) * (uv.values[c * 2 + 1]! - uv.values[a * 2 + 1]!) - (uv.values[b * 2 + 1]! - uv.values[a * 2 + 1]!) * (uv.values[c * 2]! - uv.values[a * 2]!)) / 2;
      }
      if (!best || uvArea > best.uvArea) best = { positions: worldPositions(pos.values, matrix), uvs: uv.values, indices, uvArea };
    }
    if (!best) throw new Error(`mesh "${name}" has no primitives`);
    for (const v of best.uvs) maxUv = Math.max(maxUv, Math.abs(v));
    for (let k = 1; k < best.positions.length; k += 3) {
      lowest = Math.min(lowest, best.positions[k]!);
      highest = Math.max(highest, best.positions[k]!);
    }
    meshes.push({ name, positions: best.positions, uvs: best.uvs, indices: best.indices });
  }
  if (meshes.length === 0) throw new Error("the export has no meshes");
  const height = highest - lowest;
  if (!(height >= RULES.heightMetres.min && height <= RULES.heightMetres.max)) {
    throw new Error(`the garment is ${height.toFixed(3)} units tall: the export must be in metres (a garment is ${RULES.heightMetres.min} to ${RULES.heightMetres.max} m tall)`);
  }
  return { meshes, uv: maxUv > RULES.normalisedUvLimit ? "mm" : "normalised", triangles, generator: glb.json.asset?.generator ?? "Style3D", height };
}
