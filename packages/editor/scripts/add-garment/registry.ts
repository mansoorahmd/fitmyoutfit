/** One garment's entry in samples/garments.json (the shape is in demo/registry.ts), made from its sheet and its product definition. */
import type { RegistryGarment } from "../../demo/registry.js";
import { RULES } from "./rules.js";
import { nounOf, type Sheet } from "./sheet.js";

/** Texture pixels per millimetre of the least dense piece, at a 2048 texture. */
export function pixelsPerMm(product: { pieces: ReadonlyArray<{ width: number; uv: { width: number } }> }): number {
  return Math.min(...product.pieces.map((p) => (p.uv.width * 2048) / p.width));
}

/**
 * @param product the garment's product definition (samples/products/<handle>.json).
 * @param pictureStem the file-name stem of the product pictures: the handle, or the name an earlier set of pictures already has (the trousers: "trousers").
 */
export function registryEntry(sheet: Sheet, product: { pieces: ReadonlyArray<{ width: number; uv: { width: number } }> }, pictureStem: string): RegistryGarment {
  return {
    handle: sheet.handle,
    definition: sheet.handle,
    modelFile: `${sheet.handle}.glb`,
    name: sheet.name,
    shortName: sheet.shortName,
    noun: nounOf(sheet),
    teamOrders: sheet.teamOrders,
    ...(pixelsPerMm(product) < RULES.pixelsPerMmFor2048 ? { textureSize: 4096 } : {}),
    picture: `pictures/${sheet.handle}.png`,
    productPictures: [`${pictureStem}-front.webp`, `${pictureStem}-back.webp`],
  };
}
