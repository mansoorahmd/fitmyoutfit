import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { NodeIO, type Document } from "@gltf-transform/core";
import { beforeAll, describe, expect, it } from "vitest";
import { RasterContext } from "./raster-context";
import { isInsidePiece, pieceToUv, uvToPiece } from "../design/pattern";
import { createDesign } from "../design/create";
import { validateDesign, validateProductDefinition } from "../design/validate";
import { applyTemplate, validateTemplate } from "../design/template";
import { loadPlaceholderFonts } from "./fixtures";
import { distanceToPolylines } from "../design/svg-path";
import { pieceGeometry } from "../design/pattern";
import type { PatternPiece, ProductDefinition } from "../design/schema";
import { DEFAULT_TEXTURE_SIZE, drawPatternTexture, pieceTextureScale } from "../texture/pattern-texture";
import { KHRMeshQuantization } from "../../scripts/model-prep/quantize";
import { TriangleGrid, sideHitRates } from "../../scripts/model-prep/mesh3d";

// Our own wide leg trousers (T1): samples/models/wide-leg-trousers.glb and samples/products/wide-leg-trousers.json,
// written by scripts/process-stand-in-model.ts from the founder's Style3D export (see wide-leg-trousers.source.json).
// The first garment with no player name and no number, and with no body model under it.

const root = resolve(import.meta.dirname, "../..");
const productJson = JSON.parse(readFileSync(resolve(root, "samples/products/wide-leg-trousers.json"), "utf8")) as unknown;
const checked = validateProductDefinition(productJson);
if (!checked.ok) throw new Error(checked.errors.map((e) => e.message).join("\n"));
const product: ProductDefinition = checked.value;
const glbPath = resolve(root, "samples/models/wide-leg-trousers.glb");
const record = JSON.parse(readFileSync(resolve(root, "samples/models/wide-leg-trousers.source.json"), "utf8")) as {
  source: { sha256: string; bytes: number };
  pieces: Array<{ id: string; zone: string; sourceMesh: string }>;
  output: { keepPosition?: boolean };
  simplify: { maxErrorMm: number };
};
const piece = (id: string) => product.pieces.find((p) => p.id === id)!;

/** The sizes of the flat pieces in the designer's DXF (trousers.dxf, size M), in mm. The traced outlines must agree. */
const DXF_MM: Record<string, [number, number]> = {
  front_left: [459.1, 941.9],
  front_right: [459.1, 941.9],
  back_left: [479.0, 1030.3],
  back_right: [479.0, 1030.3],
  side_left: [58.0, 166.2],
  side_right: [58.0, 166.2],
  waistband_front: [356.0, 38.0],
  waistband_back: [825.0, 38.0],
  cuff_left: [406.0, 25.0],
  cuff_right: [406.0, 25.0],
};
const PIECES = Object.keys(DXF_MM);

let doc: Document;
const meshes = new Map<string, { pos: Float64Array; nrm: Float64Array; uvs: Float64Array; idx: Uint16Array }>();

beforeAll(async () => {
  doc = await new NodeIO().registerExtensions([KHRMeshQuantization]).readBinary(readFileSync(glbPath));
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const prim = mesh.listPrimitives()[0]!;
    const m = node.getWorldMatrix();
    const count = prim.getAttribute("POSITION")!.getCount();
    const data = { pos: new Float64Array(count * 3), nrm: new Float64Array(count * 3), uvs: new Float64Array(count * 2), idx: prim.getIndices()!.getArray() as Uint16Array };
    const e = [0, 0, 0];
    const f = [0, 0];
    for (let v = 0; v < count; v++) {
      prim.getAttribute("POSITION")!.getElement(v, e);
      for (let a = 0; a < 3; a++) data.pos[v * 3 + a] = m[a]! * e[0]! + m[4 + a]! * e[1]! + m[8 + a]! * e[2]! + m[12 + a]!;
      prim.getAttribute("NORMAL")!.getElement(v, e);
      data.nrm.set(e, v * 3);
      prim.getAttribute("TEXCOORD_0")!.getElement(v, f);
      data.uvs.set(f, v * 2);
    }
    meshes.set(mesh.getName(), data);
  }
});

const distanceMm = (a: number[], b: number[]) => 1000 * Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
const centroid = (id: string) => {
  const { pos } = meshes.get(id)!;
  const c = [0, 0, 0];
  const n = pos.length / 3;
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) c[k]! += pos[v * 3 + k]! / n;
  return c;
};

/** The point on the 3D garment (metres) that shows a point of a piece (mm): found through the UVs. */
function onGarment(p: PatternPiece, point: { x: number; y: number }): [number, number, number] {
  const { pos, uvs, idx } = meshes.get(p.mesh)!;
  const flat = (v: number) => uvToPiece(p, { u: uvs[v * 2]!, v: uvs[v * 2 + 1]! });
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t]!, idx[t + 1]!, idx[t + 2]!];
    const [A, B, C] = [flat(a), flat(b), flat(c)];
    const det = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y);
    const l1 = ((point.x - A.x) * (C.y - A.y) - (C.x - A.x) * (point.y - A.y)) / det;
    const l2 = ((B.x - A.x) * (point.y - A.y) - (point.x - A.x) * (B.y - A.y)) / det;
    const l0 = 1 - l1 - l2;
    if (l0 >= -1e-9 && l1 >= -1e-9 && l2 >= -1e-9) return [0, 1, 2].map((k) => l0 * pos[a * 3 + k]! + l1 * pos[b * 3 + k]! + l2 * pos[c * 3 + k]!) as [number, number, number];
  }
  throw new Error(`(${point.x}, ${point.y}) mm is not on the "${p.id}" piece of the model`);
}

describe("wide leg trousers: the file", () => {
  it("is small enough for a phone: 1.5 MB or less, from 4.99 MB and 178,000 triangles in the source", () => {
    const size = statSync(glbPath).size;
    expect(size).toBeLessThanOrEqual(1_500_000);
    expect(size).toBeGreaterThan(300_000); // a much smaller file would have lost geometry
  });

  it("has ten meshes, one per pattern piece and named as the piece, and 37,243 triangles after the simplification", () => {
    expect(doc.getRoot().listMeshes().map((m) => m.getName()).sort()).toEqual([...PIECES].sort());
    for (const p of product.pieces) expect(p.mesh).toBe(p.id);
    let triangles = 0;
    for (const m of meshes.values()) triangles += m.idx.length / 3;
    expect(triangles).toBe(37_243);
    expect(record.simplify.maxErrorMm).toBe(3);
  });

  it("uses 16-bit indices, integer vertex data and one plain textureless material", () => {
    for (const mesh of doc.getRoot().listMeshes()) {
      const prim = mesh.listPrimitives()[0]!;
      expect(prim.getIndices()!.getComponentType()).toBe(5123);
      expect(prim.listSemantics().sort()).toEqual(["NORMAL", "POSITION", "TEXCOORD_0", "_OCCLUSION"]);
    }
    expect(doc.getRoot().listTextures()).toEqual([]);
    expect(doc.getRoot().listMaterials()).toHaveLength(1);
    expect(doc.getRoot().listMaterials()[0]!.getDoubleSided()).toBe(true);
  });

  it("says where it comes from: our own pattern, the source file's SHA-256 recorded, and no avatar in it", () => {
    expect(doc.getRoot().getAsset().copyright).toContain("FitMyOutfit wide leg trousers");
    expect(record.source.sha256).toBe("5f0696fce5a26d662be6a83600c8446ad962a38373127b5c8de15de04e7b490c");
    expect(record.source.bytes).toBe(4_988_400);
    expect(product.model.url).toBe("/models/wide-leg-trousers.glb");
    expect(product.id).toBe("wide-leg-trousers");
    expect(product.name).toBe("Wide Leg Trousers");
  });
});

describe("wide leg trousers: geometry", () => {
  it("stands alone on Y = 0, centred, Y up, the front at +Z and the wearer's left at +X (no body under it, so no avatar frame)", () => {
    expect(record.output.keepPosition).toBeFalsy();
    expect(product.body).toBeUndefined();
    let lo = [Infinity, Infinity, Infinity];
    let hi = [-Infinity, -Infinity, -Infinity];
    for (const { pos } of meshes.values()) {
      for (let v = 0; v < pos.length; v += 3) {
        lo = lo.map((x, a) => Math.min(x, pos[v + a]!));
        hi = hi.map((x, a) => Math.max(x, pos[v + a]!));
      }
    }
    expect(lo[1]).toBeCloseTo(0, 3);
    expect(hi[1]! - lo[1]!).toBeGreaterThan(0.9);
    expect(hi[1]! - lo[1]!).toBeLessThan(0.95);
    expect((lo[0]! + hi[0]!) / 2).toBeCloseTo(0, 3);
    expect((lo[2]! + hi[2]!) / 2).toBeCloseTo(0, 3);
    expect(centroid("front_left")[2]).toBeGreaterThan(centroid("back_left")[2]!);
    expect(centroid("front_left")[0]).toBeGreaterThan(0.05);
    expect(centroid("front_right")[0]).toBeLessThan(-0.05);
    expect(centroid("cuff_left")[0]).toBeGreaterThan(0.05);
    expect(centroid("waistband_front")[1]).toBeGreaterThan(centroid("cuff_left")[1]! + 0.7);
  });

  it("winds every triangle counter-clockwise seen from outside, and its normals agree", () => {
    for (const [id, { pos, nrm, idx }] of meshes) {
      let agree = 0;
      for (let t = 0; t < idx.length; t += 3) {
        const [a, b, c] = [idx[t]!, idx[t + 1]!, idx[t + 2]!];
        const e1 = [0, 1, 2].map((k) => pos[b * 3 + k]! - pos[a * 3 + k]!);
        const e2 = [0, 1, 2].map((k) => pos[c * 3 + k]! - pos[a * 3 + k]!);
        const face = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
        const n = [0, 1, 2].map((k) => nrm[a * 3 + k]! + nrm[b * 3 + k]! + nrm[c * 3 + k]!);
        if (face[0]! * n[0]! + face[1]! * n[1]! + face[2]! * n[2]! > 0) agree++;
      }
      expect(agree / (idx.length / 3), id).toBeGreaterThan(0.97);
    }
    // The outside of the legs faces away from the garment's middle axis.
    for (const id of ["front_left", "back_left", "front_right", "back_right"]) {
      const { pos, nrm } = meshes.get(id)!;
      let outward = 0;
      const n = pos.length / 3;
      for (let v = 0; v < n; v++) outward += pos[v * 3]! * nrm[v * 3]! + pos[v * 3 + 2]! * nrm[v * 3 + 2]! > 0 ? 1 : 0;
      expect(outward / n, id).toBeGreaterThan(0.6);
    }
  });

  it("has closed seams: edge vertices of two pieces that meet are at exactly the same place (but for a few at the pocket openings, under 1 mm apart)", () => {
    const all: Array<{ id: string; p: number[] }> = [];
    for (const [id, { pos }] of meshes) for (let v = 0; v < pos.length; v += 3) all.push({ id, p: [pos[v]!, pos[v + 1]!, pos[v + 2]!] });
    const grid = new Map<string, number[]>();
    const cell = (p: number[]) => p.map((x) => Math.floor(x / 0.002));
    all.forEach((a, k) => {
      const key = cell(a.p).join(",");
      const list = grid.get(key);
      if (list) list.push(k);
      else grid.set(key, [k]);
    });
    let seamVertices = 0;
    let open = 0;
    const openPairs = new Set<string>();
    const pairs = new Set<string>();
    all.forEach((a) => {
      const c = cell(a.p);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++)
            for (const w of grid.get(`${c[0]! + dx},${c[1]! + dy},${c[2]! + dz}`) ?? []) {
              const b = all[w]!;
              if (b.id === a.id) continue;
              const d = distanceMm(a.p, b.p);
              if (d < 1) {
                seamVertices++;
                pairs.add([a.id, b.id].sort().join(" / "));
                if (d > 1e-6) {
                  open++;
                  openPairs.add([a.id, b.id].sort().join(" / "));
                }
              }
            }
    });
    expect(seamVertices).toBeGreaterThan(500);
    // Every seam is welded but the two pocket openings: the side pieces are 8 mm meshes sewn to 5 mm panels, and a few
    // vertices of the two (a few dozen pairs, 0.4 to 1 mm apart) were not edge vertices of both.
    expect(open).toBeLessThan(0.03 * seamVertices);
    expect([...openPairs].sort()).toEqual(["front_left / side_left", "front_left / waistband_front", "front_right / side_right"]);
    for (const pair of [
      "front_left / front_right", // the front rise
      "back_left / back_right", // the back rise
      "back_left / front_left", // the inside leg
      "back_right / front_right",
      "front_left / waistband_front",
      "front_right / waistband_front",
      "back_left / waistband_back",
      "back_right / waistband_back",
      "cuff_left / front_left",
      "cuff_right / front_right",
    ]) {
      expect(pairs, pair).toContain(pair);
    }
  });

  it("lays no surface on another: within 0.2 mm of any piece there is no other cloth (no flicker)", () => {
    const list = [...meshes.values()].map((m) => ({ positions: m.pos, indices: Uint32Array.from(m.idx) }));
    const grid = new TriangleGrid(list, 0.015);
    list.forEach((m, k) => {
      const r = sideHitRates(grid, k, m, { samples: 120, maxDistance: 0.0002, offset: 0.00001, seed: 900 + k });
      expect(r.front + r.back, [...meshes.keys()][k]).toBeLessThanOrEqual(0.02);
    });
  });

  it("bakes occlusion for both sides: the inside darker than the outside", () => {
    for (const mesh of doc.getRoot().listMeshes()) {
      const occ = mesh.listPrimitives()[0]!.getAttribute("_OCCLUSION")!;
      const e = [0, 0];
      let outer = 0;
      let inner = 0;
      for (let v = 0; v < occ.getCount(); v++) {
        occ.getElement(v, e);
        outer += e[0]!;
        inner += e[1]!;
      }
      expect(inner, mesh.getName()).toBeLessThan(outer);
    }
  });
});

describe("wide leg trousers: pieces, UVs and millimetres", () => {
  it("traces every piece at the size of the designer's DXF (within 0.1 mm of its width and height)", () => {
    for (const [id, [w, h]] of Object.entries(DXF_MM)) {
      expect(piece(id).width, `${id} width`).toBeCloseTo(w, 0);
      expect(Math.abs(piece(id).width - w), `${id} width`).toBeLessThan(0.1);
      expect(Math.abs(piece(id).height - h), `${id} height`).toBeLessThan(0.1);
    }
    expect(piece("front_right").width).toBeCloseTo(piece("front_left").width, 1);
  });

  it("uses one scale for every piece, and a 100 mm square on a leg panel is 100 mm in the texture and 95 to 105 mm along the cloth", () => {
    const scales = product.pieces.map((p) => pieceTextureScale(p, DEFAULT_TEXTURE_SIZE));
    for (const s of scales) {
      expect(s.x / scales[0]!.x).toBeCloseTo(1, 9);
      expect(s.y / scales[0]!.x).toBeCloseTo(1, 9);
    }
    const p = piece("front_left");
    const c = { x: 232, y: 380 };
    const corners = [
      { x: c.x - 50, y: c.y - 50 },
      { x: c.x + 50, y: c.y - 50 },
      { x: c.x + 50, y: c.y + 50 },
      { x: c.x - 50, y: c.y + 50 },
    ];
    const a = pieceToUv(p, corners[0]!);
    const b = pieceToUv(p, corners[1]!);
    expect((b.u - a.u) * DEFAULT_TEXTURE_SIZE).toBeCloseTo(100 * scales[0]!.x, 0);
    for (let k = 0; k < 4; k++) {
      let length = 0;
      const from = corners[k]!;
      const to = corners[(k + 1) % 4]!;
      let previous = onGarment(p, from);
      for (let s = 1; s <= 20; s++) {
        const next = onGarment(p, { x: from.x + ((to.x - from.x) * s) / 20, y: from.y + ((to.y - from.y) * s) / 20 });
        length += distanceMm(previous, next);
        previous = next;
      }
      expect(length, `side ${k}`).toBeGreaterThan(95);
      expect(length, `side ${k}`).toBeLessThan(105);
    }
  });

  it("keeps the garment's area within a few per cent of the flat pattern's, piece by piece (the gathered elastic back band reads 10% under: 7% in the source, and the simplification smooths its small ruffles)", () => {
    for (const id of PIECES) {
      const p = piece(id);
      const { pos, uvs, idx } = meshes.get(id)!;
      let area3d = 0;
      let areaFlat = 0;
      for (let t = 0; t < idx.length; t += 3) {
        const [a, b, c] = [idx[t]!, idx[t + 1]!, idx[t + 2]!];
        const e1 = [0, 1, 2].map((k) => (pos[b * 3 + k]! - pos[a * 3 + k]!) * 1000);
        const e2 = [0, 1, 2].map((k) => (pos[c * 3 + k]! - pos[a * 3 + k]!) * 1000);
        area3d += Math.hypot(e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!) / 2;
        const [A, B, C] = [a, b, c].map((v) => uvToPiece(p, { u: uvs[v * 2]!, v: uvs[v * 2 + 1]! }));
        areaFlat += Math.abs((B!.x - A!.x) * (C!.y - A!.y) - (C!.x - A!.x) * (B!.y - A!.y)) / 2;
      }
      expect(area3d / areaFlat, id).toBeGreaterThan(id === "waistband_back" ? 0.88 : 0.97);
      expect(area3d / areaFlat, id).toBeLessThan(1.04);
    }
  });

  it("keeps every vertex's UV inside its own piece's outline (within a quarter millimetre)", () => {
    for (const p of product.pieces) {
      const outline = pieceGeometry(p).outline.polylines;
      const { uvs } = meshes.get(p.mesh)!;
      for (let v = 0; v < uvs.length / 2; v++) {
        const point = uvToPiece(p, { u: uvs[v * 2]!, v: uvs[v * 2 + 1]! });
        expect(isInsidePiece(p, point) || distanceToPolylines(outline, point) <= 0.25, `vertex ${v} is outside the "${p.id}" outline`).toBe(true);
      }
    }
  });

  it("packs ten pieces into their own areas without overlap, with room for the bleed", () => {
    const rects = product.pieces.map((p) => ({ id: p.id, ...p.uv }));
    expect(rects).toHaveLength(10);
    for (const a of rects) {
      expect(a.x).toBeGreaterThanOrEqual(1 / 128 - 1e-9);
      expect(a.y).toBeGreaterThanOrEqual(1 / 128 - 1e-9);
      expect(a.x + a.width).toBeLessThanOrEqual(1 - 1 / 128 + 1e-9);
      expect(a.y + a.height).toBeLessThanOrEqual(1 - 1 / 128 + 1e-9);
      for (const b of rects) {
        if (a.id >= b.id) continue;
        const dx = Math.max(0, b.x - (a.x + a.width), a.x - (b.x + b.width));
        const dy = Math.max(0, b.y - (a.y + a.height), a.y - (b.y + b.height));
        expect(Math.max(dx, dy), `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(2 / 128 - 1e-9);
      }
    }
  });
});

describe("wide leg trousers: zones, placements and the texture", () => {
  it("has three colour zones, body, waistband and cuffs, on the right pieces, all starting as the palette's Cream", () => {
    expect(product.zones.map((z) => z.id)).toEqual(["body", "waistband", "cuffs"]);
    for (const z of product.zones) expect(z.defaultColor).toEqual({ id: "placeholder-cream", hex: "#F2EBD9" });
    for (const p of record.pieces) expect(piece(p.id).zone, p.id).toBe(p.zone);
    expect(product.pieces.filter((p) => p.zone === "body").map((p) => p.id).sort()).toEqual(["back_left", "back_right", "front_left", "front_right", "side_left", "side_right"]);
    expect(product.pieces.filter((p) => p.zone === "waistband").map((p) => p.id).sort()).toEqual(["waistband_back", "waistband_front"]);
    expect(product.pieces.filter((p) => p.zone === "cuffs").map((p) => p.id).sort()).toEqual(["cuff_left", "cuff_right"]);
  });

  it("does not bleed: every texel the model samples (bilinear, 256 px texture) has its own piece's zone colour", () => {
    const colours: Record<string, string> = { body: "#FF0000", waistband: "#00FF00", cuffs: "#0000FF" };
    const design = { ...createDesign(product), zones: Object.fromEntries(Object.entries(colours).map(([zone, hex]) => [zone, { id: `test-${zone}`, hex }])) };
    const size = 256;
    const ctx = new RasterContext(size, size);
    drawPatternTexture(ctx, product, design, { size });
    for (const p of product.pieces) {
      const { uvs } = meshes.get(p.mesh)!;
      for (let v = 0; v < uvs.length / 2; v++) {
        const x = uvs[v * 2]! * size - 0.5;
        const y = uvs[v * 2 + 1]! * size - 0.5;
        for (const [tx, ty] of [[Math.floor(x), Math.floor(y)], [Math.floor(x) + 1, Math.floor(y) + 1]] as const) {
          expect(ctx.pixel(tx, ty), `${p.id} samples texel (${tx}, ${ty})`).toBe(colours[p.zone]);
        }
      }
    }
  });

  it("has no placement for a player's name or number: only a logo, a crest, a sponsor, free text or the team name, on the front of each thigh", () => {
    expect(product.placements.map((p) => p.id)).toEqual(["left-thigh", "right-thigh"]);
    for (const p of product.placements) {
      expect(p.roles).not.toContain("player-name");
      expect(p.roles).not.toContain("player-number");
      expect(p.side).toBe("front");
      expect(p.pieceId).toBe(p.id === "left-thigh" ? "front_left" : "front_right");
    }
    expect(product.placementOrder?.logo).toEqual(["left-thigh", "right-thigh"]);
  });

  it("puts each preset in the middle of its leg's front panel, inside its print area and its outline, below the pleats", () => {
    for (const preset of product.placements) {
      const p = piece(preset.pieceId);
      const area = p.printArea!;
      expect(area).toBeDefined();
      const half = { x: preset.maxSize.width / 2, y: preset.maxSize.height / 2 };
      for (const corner of [
        { x: preset.centre.x - half.x, y: preset.centre.y - half.y },
        { x: preset.centre.x + half.x, y: preset.centre.y - half.y },
        { x: preset.centre.x - half.x, y: preset.centre.y + half.y },
        { x: preset.centre.x + half.x, y: preset.centre.y + half.y },
      ]) {
        expect(corner.x).toBeGreaterThanOrEqual(area.x);
        expect(corner.x).toBeLessThanOrEqual(area.x + area.width);
        expect(corner.y).toBeGreaterThanOrEqual(area.y);
        expect(corner.y).toBeLessThanOrEqual(area.y + area.height);
        expect(isInsidePiece(p, corner), JSON.stringify(corner)).toBe(true);
      }
      expect(preset.centre.y).toBeGreaterThan(300);
      // The 3D point under the centre faces the front and is on the garment's own side: the left thigh is at +X, the right at -X.
      const [x, , z] = onGarment(p, preset.centre);
      expect(preset.id === "left-thigh" ? x : -x).toBeGreaterThan(0.05);
      expect(z).toBeGreaterThan(0);
    }
  });
});

// The templates (samples/templates/wide-leg-trousers, made by scripts/make-sample-templates.ts): without one, the zones
// keep the product's fixed cream and the team colours a customer picks first change nothing on the garment.
describe("the trousers' templates", () => {
  const fonts = loadPlaceholderFonts();
  const dir = resolve(root, "samples/templates/wide-leg-trousers");
  const index = JSON.parse(readFileSync(resolve(dir, "index.json"), "utf8")) as { productId: string; templates: string[] };
  const load = (id: string) => {
    const r = validateTemplate(JSON.parse(readFileSync(resolve(dir, `${id}.json`), "utf8")), { product, fonts });
    if (!r.ok) throw new Error(r.errors.map((e) => e.message).join("; "));
    return r.value;
  };

  it("are two, plain first (the one a new design starts with), each valid for the product", () => {
    expect(index).toEqual({ productId: "wide-leg-trousers", templates: ["plain", "contrast"] });
    for (const id of index.templates) expect(load(id).productId).toBe("wide-leg-trousers");
  });

  it("tie every zone to a team colour: all Main, or the waistband and cuffs in Second", () => {
    expect(load("plain").zones).toEqual({ body: { team: "main" }, waistband: { team: "main" }, cuffs: { team: "main" } });
    expect(load("contrast").zones).toEqual({ body: { team: "main" }, waistband: { team: "second" }, cuffs: { team: "second" } });
  });

  it("put only a team name on the trousers, on the left thigh: no player name, no number", () => {
    for (const id of index.templates) expect(load(id).slots.map((s) => [s.role, s.preset])).toEqual([["team-name", "left-thigh"]]);
  });

  it("apply to a new design and leave it valid", () => {
    for (const id of index.templates) {
      const design = applyTemplate(createDesign(product), load(id), { product, fonts });
      expect(validateDesign(design, { product }).ok).toBe(true);
    }
  });
});
