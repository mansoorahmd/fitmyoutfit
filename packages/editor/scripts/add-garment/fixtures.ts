/** Small made-up garments for the tests: flat quads standing in the garment's world (metres, Y up, front +Z). */
import type { MeshInput } from "./geometry.js";

/**
 * A quad of `cols` x `rows` cells: the corner `origin` plus `u` and `v` axes (metres). UVs are one UV unit per metre from
 * `uvOrigin`, V down (so `v` points up the garment's height). Wound counter-clockwise seen from where u x v points.
 */
export function quad(name: string, origin: [number, number, number], u: [number, number, number], v: [number, number, number], cols = 4, rows = 4, uvOrigin: [number, number] = [0, 0]): MeshInput {
  const lu = Math.hypot(...u);
  const lv = Math.hypot(...v);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const a = c / cols;
      const b = r / rows;
      positions.push(origin[0] + u[0] * a + v[0] * b, origin[1] + u[1] * a + v[1] * b, origin[2] + u[2] * a + v[2] * b);
      uvs.push(uvOrigin[0] + a * lu, uvOrigin[1] + (1 - b) * lv);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * (cols + 1) + c;
      indices.push(i, i + 1, i + cols + 2, i, i + cols + 2, i + cols + 1);
    }
  }
  return { name, positions: Float64Array.from(positions), uvs: Float64Array.from(uvs), indices: Uint32Array.from(indices) };
}

/**
 * A little shirt: a front (0.4 x 0.6 m, at z +0.1), a back (same, at z -0.1) and two sleeves at x +/-0.3 (0.2 x 0.2 m,
 * facing sideways), with names as Style3D writes them. The flat layout is one 0 to 1 sheet at one scale (1 UV unit = 1 m).
 */
export function littleShirt(): MeshInput[] {
  return [
    quad("front_front", [-0.2, 0.2, 0.1], [0.4, 0, 0], [0, 0.6, 0], 4, 6, [0, 0]),
    quad("back_front", [0.2, 0.2, -0.1], [-0.4, 0, 0], [0, 0.6, 0], 4, 6, [0.5, 0]),
    quad("sleeve_L_front", [0.3, 0.5, -0.1], [0, 0, 0.2], [0, 0.2, 0], 2, 2, [0, 0.7]),
    quad("sleeve_R_front", [-0.3, 0.5, 0.1], [0, 0, -0.2], [0, 0.2, 0], 2, 2, [0.3, 0.7]),
  ];
}
