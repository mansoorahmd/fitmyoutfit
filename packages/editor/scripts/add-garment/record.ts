/**
 * Works a garment's source record (samples/models/<handle>.source.json, the file process-stand-in-model.ts reads) out of
 * the sheet and what the export's geometry says. Plain functions: data in, a record and a list of what was decided out.
 * Everything the 3D side needs that the sheet does not hold is placeholder, and the record says so, so a person can tune
 * it: where a logo may go, the print areas, the smallest items.
 */
import { facingOf, onPiece, type Facing, type PieceGeometry } from "./geometry.js";
import { pieceName, tidyIds, zoneOf } from "./names.js";
import { RULES, SPOT_PLACEMENT, SPOT_PRINT_AREA, TEAM_PLACEMENTS, TEAM_PLACEMENT_ORDER, TEAM_PRINT_AREAS, type RelativePlacement } from "./rules.js";
import type { Sheet } from "./sheet.js";

export interface PaletteColour {
  id: string;
  hex: string;
}

export interface RecordInput {
  sheet: Sheet;
  /** The palette's colours (the sheet's colour ids are looked up here). */
  palette: readonly PaletteColour[];
  source: { file: string; url: string; bytes: number; sha256: string; generator: string };
  /** The export's mesh names, and the geometry of each (same order). */
  meshNames: readonly string[];
  pieces: readonly PieceGeometry[];
  /** "normalised": the export's UVs are a 0 to 1 layout. */
  uv: "normalised" | "mm";
  /** The export's triangles in all. */
  triangles: number;
}

export interface Placement {
  id: string;
  name: string;
  pieceId: string;
  centre: { x: number; y: number };
  maxSize: { width: number; height: number };
  roles: string[];
  side: "front" | "back";
  fontSize: number;
}
interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WorkedOut {
  /** The source record: JSON-ready. */
  record: Record<string, unknown>;
  /** Plain sentences about what was decided, for the command's report. */
  notes: string[];
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** The best piece among those facing `facing`: the largest; of near-equal ones, the wearer's left (+X). */
export function pickView(pieces: readonly PieceGeometry[], facings: readonly Facing[], facing: Facing): number {
  const candidates = pieces.map((p, i) => ({ p, i })).filter(({ i }) => facings[i] === facing);
  if (candidates.length === 0) return -1;
  const largest = Math.max(...candidates.map((c) => c.p.area));
  const close = candidates.filter((c) => c.p.area >= RULES.sameSizeShare * largest);
  close.sort((a, b) => b.p.centre[0] - a.p.centre[0]);
  return close[0]!.i;
}

/** The two pieces that tell left from right: front-facing pieces either side of the middle, else the largest pieces either side. */
export function pickLeftRight(pieces: readonly PieceGeometry[], facings: readonly Facing[]): { left: number; right: number } | null {
  const sideOf = (indices: number[]) => {
    const left = indices.filter((i) => pieces[i]!.centre[0] >= RULES.pairOffsetMetres).sort((a, b) => pieces[b]!.area - pieces[a]!.area)[0];
    const right = indices.filter((i) => pieces[i]!.centre[0] <= -RULES.pairOffsetMetres).sort((a, b) => pieces[b]!.area - pieces[a]!.area)[0];
    return left !== undefined && right !== undefined ? { left, right } : null;
  };
  const all = pieces.map((_, i) => i);
  return sideOf(all.filter((i) => facings[i] === "front")) ?? sideOf(all);
}

function placementOf(rel: RelativePlacement, id: string, name: string, pieceId: string, piece: PieceGeometry, notes: string[]): Placement {
  let x = rel.at.x * piece.width;
  let y = rel.at.y * piece.height;
  if (!onPiece(piece, x, y)) {
    notes.push(`placement ${id}: its usual spot is not on the piece ${pieceId}, so it is put at the middle of the piece's area`);
    ({ x, y } = piece.centroid);
  }
  const cap = rel.capMm;
  return {
    id,
    name,
    pieceId,
    centre: { x: r2(x), y: r2(y) },
    maxSize: { width: r2(Math.min(rel.max.width * piece.width, cap?.width ?? Infinity)), height: r2(Math.min(rel.max.height * piece.height, cap?.height ?? Infinity)) },
    roles: [...rel.roles],
    side: rel.side,
    fontSize: Math.round(rel.fontShare * piece.width),
  };
}

/** A print area as shares of the piece's box, shrunk towards the middle until its corners are on the piece; null when none fits. */
function printArea(piece: PieceGeometry, share: Rect, notes: string[], pieceId: string): Rect | null {
  const cx = (share.x + share.width / 2) * piece.width;
  const cy = (share.y + share.height / 2) * piece.height;
  for (let step = 0; step < 6; step++) {
    const k = 1 - step * 0.12;
    const w = share.width * piece.width * k;
    const h = share.height * piece.height * k;
    const rect = { x: cx - w / 2, y: cy - h / 2, width: w, height: h };
    const corners: Array<[number, number]> = [
      [rect.x, rect.y],
      [rect.x + w, rect.y],
      [rect.x, rect.y + h],
      [rect.x + w, rect.y + h],
    ];
    if (corners.every(([px, py]) => onPiece(piece, px, py))) {
      if (step > 0) notes.push(`print area of ${pieceId}: made ${Math.round(k * 100)}% of its usual size to lie on the piece`);
      return { x: r2(rect.x), y: r2(rect.y), width: r2(rect.width), height: r2(rect.height) };
    }
  }
  notes.push(`print area of ${pieceId}: none fits on the piece, so it has none (the piece's box is the limit)`);
  return null;
}

/** Works the record out. Throws an Error with a plain sentence when the export cannot be told apart (no front, no back, ...). */
export function buildRecord(input: RecordInput): WorkedOut {
  const { sheet, pieces, source } = input;
  const notes: string[] = [];
  if (pieces.length !== input.meshNames.length) throw new RangeError("one geometry per mesh");
  const colour = (id: string) => {
    const found = input.palette.find((c) => c.id === id);
    if (!found) throw new Error(`the palette has no colour "${id}"`);
    return { id: found.id, hex: found.hex };
  };
  const ids = tidyIds(input.meshNames);
  const facings = pieces.map((p) => facingOf(p.normal));
  const front = pickView(pieces, facings, "front");
  const back = pickView(pieces, facings, "back");
  if (front < 0) throw new Error("no piece of the export faces the front (+Z): is the export Y up with the front at +Z?");
  if (back < 0) throw new Error("no piece of the export faces the back (-Z): is the export Y up with the front at +Z?");
  const sides = pickLeftRight(pieces, facings);
  notes.push(`front: ${ids[front]}, back: ${ids[back]}`);
  if (!sides) notes.push("no pair of pieces on the wearer's two sides: the orientation check uses the front and back only");

  // Zones, in the order they first appear.
  const zoneList: Array<{ id: string; name: string }> = [];
  const pieceRecords = ids.map((id, i) => {
    const z = zoneOf(id);
    if (!zoneList.some((q) => q.id === z.zone)) zoneList.push({ id: z.zone, name: z.name });
    return { id, name: pieceName(id), sourceMesh: input.meshNames[i]!, zone: z.zone, bands: [] as unknown[] };
  });
  notes.push(`${pieces.length} pieces, zones: ${zoneList.map((z) => `${z.id} (${pieceRecords.filter((p) => p.zone === z.id).map((p) => p.id).join(", ")})`).join("; ")}`);

  // Placements, print areas, order.
  const placements: Placement[] = [];
  const printAreas: Record<string, Rect> = {};
  let placementOrder: Record<string, string[]>;
  if (sheet.teamOrders) {
    for (const rel of TEAM_PLACEMENTS) {
      const index = rel.on === "front" ? front : back;
      placements.push(placementOf(rel, rel.id, rel.name, ids[index]!, pieces[index]!, notes));
    }
    for (const side of ["front", "back"] as const) {
      const index = side === "front" ? front : back;
      const area = printArea(pieces[index]!, TEAM_PRINT_AREAS[side], notes, ids[index]!);
      if (area) printAreas[ids[index]!] = area;
    }
    // The product definition wants each centre inside its piece's print area: a centre outside it (the area was shrunk to lie on a narrow piece) is moved to the nearest point inside.
    for (const p of placements) {
      const area = printAreas[p.pieceId];
      if (!area) continue;
      const x = Math.min(area.x + area.width, Math.max(area.x, p.centre.x));
      const y = Math.min(area.y + area.height, Math.max(area.y, p.centre.y));
      if (x === p.centre.x && y === p.centre.y) continue;
      const piece = pieces[ids.indexOf(p.pieceId)]!;
      const moved = onPiece(piece, x, y) ? { x: r2(x), y: r2(y) } : { x: r2(area.x + area.width / 2), y: r2(area.y + area.height / 2) };
      notes.push(`placement ${p.id}: moved from (${p.centre.x}, ${p.centre.y}) to (${moved.x}, ${moved.y}) to lie in the print area of ${p.pieceId}`);
      p.centre = moved;
    }
    placementOrder = { logo: [...TEAM_PLACEMENT_ORDER.logo], text: [...TEAM_PLACEMENT_ORDER.text] };
  } else {
    const frontPieces = pieces.map((p, i) => ({ p, i })).filter(({ i }) => facings[i] === "front");
    const largest = Math.max(...frontPieces.map(({ p }) => p.area));
    const chosen = frontPieces
      .filter(({ p }) => p.area >= RULES.spotMinShare * largest)
      .sort((a, b) => b.p.area - a.p.area)
      .slice(0, RULES.spotMaxCount)
      .sort((a, b) => b.p.centre[0] - a.p.centre[0]); // the wearer's left first
    for (const { p, i } of chosen) {
      const id = ids[i]!.replace(/_/g, "-");
      placements.push(placementOf({ ...SPOT_PLACEMENT, id, name: pieceName(ids[i]!) }, id, `Logo or text on ${pieceName(ids[i]!).toLowerCase()}`, ids[i]!, p, notes));
      const area = printArea(p, SPOT_PRINT_AREA, notes, ids[i]!);
      if (area) printAreas[ids[i]!] = area;
    }
    placementOrder = { logo: placements.map((p) => p.id), text: placements.map((p) => p.id).reverse() };
  }
  notes.push(`placements: ${placements.map((p) => `${p.id} on ${p.pieceId} at (${p.centre.x}, ${p.centre.y})`).join("; ")}`);

  const simplify = input.triangles > RULES.simplifyAboveTriangles ? { simplify: { maxErrorMm: RULES.simplifyMaxErrorMm } } : {};
  notes.push(input.triangles > RULES.simplifyAboveTriangles ? `${input.triangles} triangles: simplifying switched on (maxErrorMm ${RULES.simplifyMaxErrorMm})` : `${input.triangles} triangles: no simplifying`);

  const main = colour(sheet.colours.main);
  const second = colour(sheet.colours.second);
  const h = sheet.handle;
  const PLACEHOLDER = "PLACEHOLDERS until the factories give their real print areas and smallest sizes.";
  const record: Record<string, unknown> = {
    about:
      `Where samples/models/${h}.glb and samples/products/${h}.json come from, and how they are made. Read by scripts/process-stand-in-model.ts (it picks this record by the source file's SHA-256). ` +
      `WORKED OUT AUTOMATICALLY by npm run add:garment from the sheet garments/${h}/garment.json and the Style3D export (${input.pieces.length} pieces, ${input.triangles} triangles): ` +
      `the piece ids, the colour zones (from the piece names), the front and back pieces, and the placements, print areas and smallest sizes below are placeholders. ` +
      `Tune this file by hand: the command keeps it as it is on later runs (--fresh works it out again).`,
    source: {
      title: `${sheet.name} (Style3D export)`,
      author: "FitMyOutfit",
      url: source.url,
      file: source.file,
      generator: source.generator,
      licence: "Our own garment, made in Style3D (set by npm run add:garment: correct it if it is not).",
      bytes: source.bytes,
      sha256: source.sha256,
    },
    input: { uv: input.uv, scaleTolerance: RULES.scaleTolerance },
    output: {
      model: `samples/models/${h}.glb`,
      modelUrl: `/models/${h}.glb`,
      product: `samples/products/${h}.json`,
      quantize: true,
      keepPosition: false,
      copyright: `${sheet.name}, our own pattern simulated in Style3D. Processed by packages/editor/scripts/process-stand-in-model.ts: one surface per pattern piece, the baked texture and materials removed, UVs re-laid in millimetres at one scale, seams welded, normals and ambient occlusion recomputed.`,
      generator: "FitMyOutfit packages/editor/scripts/process-stand-in-model.ts (glTF-Transform)",
    },
    ...simplify,
    product: { id: h, name: sheet.name, palette: { ...RULES.palette } },
    teamColors: { main, second },
    views: { front: ids[front], back: ids[back] },
    orientation: { front: ids[front], back: ids[back], ...(sides ? { left: ids[sides.left], right: ids[sides.right] } : {}) },
    placementsAbout: `Placement presets in the pieces' millimetres (origin top-left, Y down, seen from outside), ${sheet.teamOrders ? "the match jersey's set (centre chest, left chest, front number, name and number on the back)" : "one logo or text spot on each of the largest front pieces"}, worked out from the export's geometry. 'Left' is the wearer's left. PLACEHOLDERS.`,
    placements,
    printAreasAbout: `Print areas: where items may be printed on each piece, a rectangle in the piece's millimetres. ${PLACEHOLDER} A piece with none is limited by its whole box.`,
    printAreas,
    minItemSizeAbout: `The smallest an item may be, the shorter side of its box in mm, per kind of item. ${PLACEHOLDER} The jerseys' values.`,
    minItemSize: { ...RULES.minItemSize },
    placementOrderAbout: "Where new items go first: a logo, then free text, in the order of each list. Placeholder.",
    placementOrder,
    outlineToleranceMm: RULES.outlineToleranceMm,
    packing: RULES.packing,
    weldToleranceMm: RULES.weldToleranceMm,
    pieces: pieceRecords,
    zones: zoneList.map((z) => ({ id: z.id, name: z.name, defaultColor: main })),
  };
  return { record, notes };
}
