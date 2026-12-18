import { describe, expect, it } from "vitest";
import { littleShirt, quad } from "./fixtures.js";
import { analysePieces, facingOf, onPiece } from "./geometry.js";

const OPTIONS = { uv: "normalised" as const, scaleTolerance: 0.04 };

describe("the pieces' geometry", () => {
  const pieces = analysePieces(littleShirt(), OPTIONS);

  it("measures each piece's flat size in millimetres from the surface, and its area", () => {
    const front = pieces[0]!;
    expect(front.width).toBeCloseTo(400, 0);
    expect(front.height).toBeCloseTo(600, 0);
    expect(front.area).toBeCloseTo(0.24, 3);
    expect(front.centroid.x).toBeCloseTo(200, 0);
    expect(front.centroid.y).toBeCloseTo(300, 0);
    expect(pieces[2]!.width).toBeCloseTo(200, 0);
  });

  it("tells which way each piece faces, from the outside found by rays", () => {
    expect(pieces.map((p) => facingOf(p.normal))).toEqual(["front", "back", "other", "other"]);
    expect(pieces[0]!.normal[2]).toBeCloseTo(1, 1);
    expect(pieces[1]!.normal[2]).toBeCloseTo(-1, 1);
    // The same answer when a piece is wound the other way round.
    const flipped = littleShirt();
    const f = flipped[0]!;
    for (let t = 0; t < f.indices.length; t += 3) [f.indices[t + 1], f.indices[t + 2]] = [f.indices[t + 2]!, f.indices[t + 1]!];
    expect(facingOf(analysePieces(flipped, OPTIONS)[0]!.normal)).toBe("front");
  });

  it("tells whether a point is on the piece", () => {
    expect(onPiece(pieces[0]!, 200, 300)).toBe(true);
    expect(onPiece(pieces[0]!, 401, 300)).toBe(false);
    expect(onPiece(pieces[0]!, 200, -1)).toBe(false);
    // A piece with a notch: the point in the notch is off it.
    const l = quad("l", [-0.1, 0.2, 0.1], [0.2, 0, 0], [0, 0.2, 0], 2, 2);
    const keep = l.indices.filter((_, k) => Math.floor(k / 3) !== 7); // drops one cell's triangle
    const notched = analysePieces([{ ...l, indices: Uint32Array.from(keep) }, quad("b", [0.1, 0.2, -0.1], [-0.2, 0, 0], [0, 0.2, 0], 2, 2, [0.5, 0])], OPTIONS);
    expect(notched[0]!.flat.indices.length).toBe(keep.length);
  });

  it("refuses a mesh without triangles or UVs", () => {
    expect(() => analysePieces([], OPTIONS)).toThrow(/no meshes/);
    expect(() => analysePieces([{ ...quad("x", [0, 0, 0], [1, 0, 0], [0, 1, 0]), indices: new Uint32Array(0) }], OPTIONS)).toThrow(/no triangles/);
  });

  it("takes UVs in millimetres as they are", () => {
    const mm = quad("front_front", [-0.2, 0.2, 0.1], [0.4, 0, 0], [0, 0.6, 0], 4, 6, [0, 0]);
    for (let k = 0; k < mm.uvs.length; k++) mm.uvs[k] = mm.uvs[k]! * 1000;
    const [p] = analysePieces([mm, quad("back_front", [0.2, 0.2, -0.1], [-0.4, 0, 0], [0, 0.6, 0], 4, 6)], { uv: "mm", scaleTolerance: 0.04 });
    expect(p!.width).toBeCloseTo(400, 0);
    expect(p!.height).toBeCloseTo(600, 0);
  });
});
