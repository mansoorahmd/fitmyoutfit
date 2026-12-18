/**
 * The rules `npm run add:garment` works a source record out with: small tables, easy to extend. Nothing here is
 * about one garment. What a rule produces for a garment (the placements, the print areas) is written into that
 * garment's source record, where a person tunes it; the numbers here are only the starting point (fractions of a
 * piece's size), and the record says they are placeholders.
 */

/**
 * Words in a mesh name that name a colour zone, first match wins. `words` are compared with the whole words of the
 * tidy id ("waistband_front" has the words "waistband" and "front"). Anything not listed is the "body" zone.
 * Add a row to teach the command a new zone.
 */
export const ZONE_RULES: ReadonlyArray<{ zone: string; name: string; words: readonly string[] }> = [
  { zone: "cuffs", name: "Cuffs", words: ["cuff", "cuffs"] },
  { zone: "waistband", name: "Waistband", words: ["waistband", "waist", "belt"] },
  { zone: "collar", name: "Collar", words: ["collar", "neckband", "neck"] },
  { zone: "hood", name: "Hood", words: ["hood"] },
  { zone: "sleeves", name: "Sleeves", words: ["sleeve", "sleeves"] },
  { zone: "pockets", name: "Pockets", words: ["pocket", "pockets"] },
  { zone: "hem", name: "Hem band", words: ["hem", "hemband"] },
  { zone: "placket", name: "Placket", words: ["placket"] },
];
export const BODY_ZONE = { zone: "body", name: "Body" } as const;

/** Whole words of a mesh name, rewritten in the id: the abbreviations Style3D users type, and synonyms. */
export const ID_WORDS: Readonly<Record<string, string>> = {
  l: "left",
  r: "right",
  lt: "left",
  rt: "right",
  belt: "waistband",
};

/** Style3D adds the surface's side to a mesh's name ("front_L_front"). When every name ends with it, it is dropped. */
export const SURFACE_SUFFIX = "_front";

export const RULES = {
  /** A piece whose outward normal (the mean over its area) leans this far towards +Z is on the front, towards -Z on the back. */
  facingThreshold: 0.25,
  /** Of two pieces about equally large, the one on the wearer's left (+X) is the one shown (the match jersey and the trousers are done so). */
  sameSizeShare: 0.97,
  /** A pair of pieces that look at the same side is a left and a right when their centres are at least this far (metres) either side of the middle. */
  pairOffsetMetres: 0.02,
  /** Source UVs above this are millimetres, not a 0 to 1 layout. */
  normalisedUvLimit: 1.0001,
  scaleTolerance: 0.04,
  /** The mesh is finer than the editor needs above this many triangles; the inside of each piece is then simplified to this error. */
  simplifyAboveTriangles: 40000,
  simplifyMaxErrorMm: 3,
  /** A garment's height (metres) outside this range is not metres. */
  heightMetres: { min: 0.15, max: 3 },
  outlineToleranceMm: 0.1,
  packing: "best",
  weldToleranceMm: 1.1,
  palette: { id: "placeholder-palette", version: 1 },
  /** Below this many texture pixels per mm at 2048, the garment's pictures and the designer use a 4096 texture. */
  pixelsPerMmFor2048: 1.5,
  /** Non-team garments: a spot on each of the front pieces at least this share of the largest front piece's area (at most two). */
  spotMinShare: 0.5,
  spotMaxCount: 2,
  minItemSize: { text: 10, number: 25, logo: 15, clipart: 15 },
} as const;

export interface RelativePlacement {
  id: string;
  name: string;
  /** Which piece: "front", "back" (the pieces shown) or "spot" (each of the front pieces taken by `spotMinShare`). */
  on: "front" | "back" | "spot";
  side: "front" | "back";
  /** Centre as a share of the piece's width and height. */
  at: { x: number; y: number };
  /** Largest size as a share of the piece's width and height, and at most `capMm` (width, height) in millimetres. */
  max: { width: number; height: number };
  capMm?: { width: number; height: number };
  roles: readonly string[];
  /** Font size as a share of the piece's width. */
  fontShare: number;
}

/** A team-order garment: the match jersey's set, as shares of its front (470 x 646 mm) and back (470 x 664 mm). */
export const TEAM_PLACEMENTS: readonly RelativePlacement[] = [
  { id: "chest-centre", name: "Centre chest", on: "front", side: "front", at: { x: 0.5, y: 0.44 }, max: { width: 0.64, height: 0.124 }, roles: ["team-name", "sponsor", "text", "crest", "graphic"], fontShare: 0.11 },
  { id: "left-chest", name: "Left chest (wearer's left)", on: "front", side: "front", at: { x: 0.72, y: 0.29 }, max: { width: 0.19, height: 0.14 }, roles: ["crest", "sponsor", "graphic", "text"], fontShare: 0.06 },
  { id: "front-number", name: "Front number", on: "front", side: "front", at: { x: 0.5, y: 0.635 }, max: { width: 0.36, height: 0.19 }, roles: ["player-number"], fontShare: 0.223 },
  { id: "back-name", name: "Name on back", on: "back", side: "back", at: { x: 0.5, y: 0.234 }, max: { width: 0.676, height: 0.113 }, roles: ["player-name", "team-name", "text"], fontShare: 0.11 },
  { id: "back-number", name: "Number on back", on: "back", side: "back", at: { x: 0.5, y: 0.505 }, max: { width: 0.64, height: 0.377 }, roles: ["player-number"], fontShare: 0.457 },
];
/** Print areas as shares of the piece's box: where items may be printed (placeholders until the factories give theirs). */
export const TEAM_PRINT_AREAS: Readonly<Record<"front" | "back", { x: number; y: number; width: number; height: number }>> = {
  front: { x: 0.117, y: 0.225, width: 0.765, height: 0.751 },
  back: { x: 0.117, y: 0.075, width: 0.765, height: 0.896 },
};
export const TEAM_PLACEMENT_ORDER = { logo: ["left-chest", "chest-centre"], text: ["chest-centre"] } as const;

/** Any other garment: one logo or text spot on each of the largest front pieces (the trousers' legs). `id` and `name` are made from the piece. */
export const SPOT_PLACEMENT: Omit<RelativePlacement, "id" | "name"> = {
  on: "spot",
  side: "front",
  at: { x: 0.5, y: 0.4 },
  max: { width: 0.35, height: 0.12 },
  capMm: { width: 120, height: 80 },
  roles: ["crest", "sponsor", "graphic", "text", "team-name"],
  fontShare: 0.065,
};
export const SPOT_PRINT_AREA = { x: 0.13, y: 0.35, width: 0.74, height: 0.45 };
