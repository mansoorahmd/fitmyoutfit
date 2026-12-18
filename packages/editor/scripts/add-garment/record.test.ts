import { describe, expect, it } from "vitest";
import { littleShirt, quad } from "./fixtures.js";
import { analysePieces, onPiece } from "./geometry.js";
import { buildRecord, pickLeftRight, pickView, type Placement } from "./record.js";
import type { Sheet } from "./sheet.js";

const PALETTE = [
  { id: "placeholder-cream", hex: "#F2EBD9" },
  { id: "placeholder-navy", hex: "#1B2A5C" },
];
const SHEET: Sheet = {
  handle: "little-shirt",
  name: "Little Shirt",
  shortName: "Shirt",
  description: "A shirt.",
  teamOrders: false,
  prices: { pkr: 1, gbp: 1, aed: 1, usd: 1 },
  skuPrefix: "SHIRT",
  colours: { main: "placeholder-cream", second: "placeholder-navy" },
  placeholder: true,
};
const SOURCE = { file: "shirt.glb", url: "build/shirt.glb", bytes: 10, sha256: "ab".repeat(32), generator: "Style3D" };

function work(sheet: Sheet, meshes = littleShirt()) {
  const pieces = analysePieces(meshes, { uv: "normalised", scaleTolerance: 0.04 });
  const out = buildRecord({ sheet, palette: PALETTE, source: SOURCE, meshNames: meshes.map((m) => m.name), pieces, uv: "normalised", triangles: 100 });
  return { ...out, pieces, record: out.record as Record<string, any> };
}

describe("working out the record", () => {
  it("finds the pieces, their zones, the front and back, and the wearer's two sides", () => {
    const { record } = work(SHEET);
    expect(record.pieces.map((p: { id: string; sourceMesh: string; zone: string }) => [p.id, p.sourceMesh, p.zone])).toEqual([
      ["front", "front_front", "body"],
      ["back", "back_front", "body"],
      ["sleeve_left", "sleeve_L_front", "sleeves"],
      ["sleeve_right", "sleeve_R_front", "sleeves"],
    ]);
    expect(record.zones.map((z: { id: string }) => z.id)).toEqual(["body", "sleeves"]);
    expect(record.views).toEqual({ front: "front", back: "back" });
    expect(record.orientation).toEqual({ front: "front", back: "back", left: "sleeve_left", right: "sleeve_right" });
    expect(record.teamColors).toEqual({ main: PALETTE[0], second: PALETTE[1] });
    expect(record.zones[0].defaultColor).toEqual(PALETTE[0]);
    expect(record.input).toEqual({ uv: "normalised", scaleTolerance: 0.04 });
  });

  it("says in its about that it was worked out automatically and that the placements are placeholders", () => {
    const { record } = work(SHEET);
    expect(record.about).toMatch(/WORKED OUT AUTOMATICALLY/);
    expect(record.about).toMatch(/placeholders/);
    expect(record.placementsAbout).toMatch(/PLACEHOLDERS/);
    expect(record.printAreasAbout).toMatch(/PLACEHOLDERS/);
    expect(record.minItemSizeAbout).toMatch(/PLACEHOLDERS/);
    expect(record.source.sha256).toBe(SOURCE.sha256);
    expect(record.output).toMatchObject({ model: "samples/models/little-shirt.glb", modelUrl: "/models/little-shirt.glb", product: "samples/products/little-shirt.json" });
  });

  it("puts a logo or text spot on each of the largest front pieces, inside the piece, when it is not a team garment", () => {
    const { record, pieces } = work(SHEET);
    const placements = record.placements as Placement[];
    expect(placements.map((p) => [p.id, p.pieceId, p.side])).toEqual([["front", "front", "front"]]);
    expect(placements[0]!.roles).toContain("crest");
    expect(onPiece(pieces[0]!, placements[0]!.centre.x, placements[0]!.centre.y)).toBe(true);
    expect(Object.keys(record.printAreas)).toEqual(["front"]);
    expect(record.placementOrder).toEqual({ logo: ["front"], text: ["front"] });
    expect(record.simplify).toBeUndefined();
  });

  it("gives a team-order garment the jersey's set: crest, front number, back name and number, with print areas on the pieces", () => {
    const { record, pieces } = work({ ...SHEET, teamOrders: true });
    const placements = record.placements as Placement[];
    expect(placements.map((p) => p.id)).toEqual(["chest-centre", "left-chest", "front-number", "back-name", "back-number"]);
    expect(placements.find((p) => p.id === "back-number")!.pieceId).toBe("back");
    for (const p of placements) expect(onPiece(pieces[p.pieceId === "front" ? 0 : 1]!, p.centre.x, p.centre.y)).toBe(true);
    for (const [id, area] of Object.entries(record.printAreas as Record<string, { x: number; y: number; width: number; height: number }>)) {
      const piece = pieces[id === "front" ? 0 : 1]!;
      for (const [x, y] of [[area.x, area.y], [area.x + area.width, area.y + area.height]] as const) expect(onPiece(piece, x, y)).toBe(true);
    }
    expect(record.placementOrder.logo).toEqual(["left-chest", "chest-centre"]);
  });

  it("switches simplifying on for a mesh finer than the editor needs", () => {
    const meshes = littleShirt();
    const pieces = analysePieces(meshes, { uv: "normalised", scaleTolerance: 0.04 });
    const out = buildRecord({ sheet: SHEET, palette: PALETTE, source: SOURCE, meshNames: meshes.map((m) => m.name), pieces, uv: "normalised", triangles: 175801 });
    expect(out.record.simplify).toEqual({ maxErrorMm: 3 });
  });

  it("refuses a palette colour it does not have, and an export with no back", () => {
    expect(() => work({ ...SHEET, colours: { main: "nope", second: "placeholder-navy" } })).toThrow(/no colour "nope"/);
    expect(() => work(SHEET, [littleShirt()[0]!, quad("pocket_front", [0.3, 0.5, 0.1], [0, 0, -0.2], [0, 0.2, 0])])).toThrow(/faces the back/);
  });
});

describe("choosing the shown pieces", () => {
  const pieces = analysePieces(littleShirt(), { uv: "normalised", scaleTolerance: 0.04 });
  it("takes the largest piece facing the way asked, and of equals the wearer's left", () => {
    expect(pickView(pieces, ["front", "back", "other", "other"], "front")).toBe(0);
    expect(pickView(pieces, ["other", "other", "front", "front"], "front")).toBe(2); // the sleeves are equal: the left one (+X)
    expect(pickView(pieces, ["other", "other", "other", "other"], "front")).toBe(-1);
  });
  it("finds a left and a right, else none", () => {
    expect(pickLeftRight(pieces, ["front", "back", "other", "other"])).toEqual({ left: 2, right: 3 });
    expect(pickLeftRight(pieces.slice(0, 2), ["front", "back"])).toBeNull();
  });
});
