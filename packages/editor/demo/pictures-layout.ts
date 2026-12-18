/**
 * The plain functions behind the product-pictures page (pictures.tsx): the file names and the framing maths.
 * No browser and no Three.js here, so they are tested (pictures-layout.test.ts).
 */

export type PictureSide = "front" | "back";

/** The garments that get pictures, with the name used in the file names. */
export interface PictureGarment {
  productId: string;
  /** The name in the file names. */
  name: string;
  /** The product's own template the kit uses (none for a product without templates: the trousers). */
  template?: string;
  /**
   * The garments laid out with one scale between them (default "tops": the jerseys and the T-shirt, which are
   * about as tall as each other). Trousers are a third taller, so at the tops' scale they would not fit the
   * picture; they are their own set, and fill the picture the way the tallest top does.
   */
  set?: string;
  /** Zones painted in a team colour of the kit, by zone id (for a product with no template to paint them). */
  zoneColours?: Record<string, "main" | "second">;
  /** The template is used when the product has it, and left out when it has not (a garment added by `add:garment` may have only "plain"). */
  templateOptional?: boolean;
  /** Also make the chooser's small picture (162 x 162 PNG, `<name>.png`) from the front. */
  chooser?: boolean;
  /** The back number's font size in pattern mm, when the product's default is too wide for this model's back (the stand-in T-shirt's number wraps over the side seam at 215). */
  numberSize?: number;
}

export const PICTURE_GARMENTS: readonly PictureGarment[] = [
  { productId: "match-jersey-vneck", name: "jersey-vneck", template: "classic" },
  { productId: "match-jersey-round", name: "jersey-round", template: "classic" },
  { productId: "stand-in-tshirt", name: "tshirt", template: "band", numberSize: 165 },
  // T1: the wide leg trousers, on their own scale, in their own colour (the cream the product opens with: white bands on a navy
  // body vanished on a white page), no lettering (they carry no name and number).
  { productId: "wide-leg-trousers", name: "trousers", set: "trousers" },
];

/**
 * The garments whose pictures are made: the hand-written ones above, then each of the registry's (`garments`) that is not
 * among them already (the trousers are in both: their pictures keep their names), then `extra` (a garment not in the registry yet).
 */
export function picturesFor(garments: readonly PictureGarment[], extra: readonly PictureGarment[] = []): PictureGarment[] {
  const out = [...PICTURE_GARMENTS];
  for (const g of [...garments, ...extra]) if (!out.some((o) => o.productId === g.productId)) out.push(g);
  return out;
}

/** The picture's edge in pixels, and how much of it the garment fills (its taller side, over the whole set). */
export const PICTURE_SIZE = 1200;
export const PICTURE_FILL = 0.8;
/** The widest the garment may be, as a share of the picture (a wide sleeve must never touch the edge). */
export const PICTURE_MAX_WIDTH = 0.92;
/** The largest a file may be, in bytes. */
export const PICTURE_MAX_BYTES = 200 * 1024;
/** The chooser picture's edge in pixels (the match jerseys' and the trousers' are 162 x 162), and its background. */
export const CHOOSER_SIZE = 162;
export const CHOOSER_BACKGROUND = "#F3F4F7";

/** `jersey-vneck-front.webp`. */
export function pictureFileName(garmentName: string, side: PictureSide): string {
  return `${garmentName}-${side}.webp`;
}

/** The pixels of a render that are not transparent: left, top, right and bottom (the right and bottom edges are exclusive). */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The box of the pixels whose alpha is above `threshold` in RGBA data, or null when the image is empty. */
export function alphaBox(rgba: ArrayLike<number>, width: number, height: number, threshold = 8): Box | null {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (rgba[row + x * 4 + 3]! > threshold) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        bottom = y;
      }
    }
  }
  return right < 0 ? null : { left, top, right: right + 1, bottom: bottom + 1 };
}

export interface Placement {
  /** Where the source's top left lands in the picture, and the size the whole source is drawn at. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * One scale for the whole set (so a gallery reads as one set with one camera): the garment that is tallest
 * fills `fill` of the picture's height, unless the widest one would then be wider than `maxWidth` of it. Each
 * garment is then centred by its own box. `sources` are the renders' sizes (square renders of one size) with
 * the box of the garment in each.
 */
export function layoutPictures(boxes: readonly Box[], source: number, size = PICTURE_SIZE, fill = PICTURE_FILL, maxWidth = PICTURE_MAX_WIDTH): { scale: number; placements: Placement[] } {
  if (boxes.length === 0) throw new Error("no pictures to lay out");
  const tallest = Math.max(...boxes.map((b) => b.bottom - b.top));
  const widest = Math.max(...boxes.map((b) => b.right - b.left));
  const scale = Math.min((fill * size) / tallest, (maxWidth * size) / widest);
  const placements = boxes.map((b) => {
    const cx = ((b.left + b.right) / 2) * scale;
    const cy = ((b.top + b.bottom) / 2) * scale;
    return { x: size / 2 - cx, y: size / 2 - cy, width: source * scale, height: source * scale };
  });
  return { scale, placements };
}

/**
 * `layoutPictures` once per set of garments (`sets[i]` is the set of `boxes[i]`), placements in the order of the boxes:
 * the garments of a set share one scale, another set has its own.
 */
export function layoutPictureSets(boxes: readonly Box[], sets: readonly string[], source: number): Placement[] {
  if (boxes.length !== sets.length) throw new Error("one set name per picture");
  const out: Placement[] = new Array<Placement>(boxes.length);
  for (const set of new Set(sets)) {
    const members = boxes.flatMap((b, i) => (sets[i] === set ? [i] : []));
    const { placements } = layoutPictures(
      members.map((i) => boxes[i]!),
      source,
    );
    members.forEach((i, k) => {
      out[i] = placements[k]!;
    });
  }
  return out;
}

/** The sizes (in bytes) a WebP encoding is tried at: the quality to start from, going down by `step` until it fits. */
export function* qualitySteps(start = 0.92, step = 0.06, floor = 0.5): Generator<number> {
  for (let q = start; q >= floor - 1e-9; q -= step) yield Math.round(q * 100) / 100;
}
