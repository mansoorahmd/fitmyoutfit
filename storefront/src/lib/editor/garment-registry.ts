// The garments added with one command (docs/contracts/garment-pipeline.md): the editor's `npm run add:garment`
// writes their registry, packages/editor/samples/garments.json, and the store's designer and chooser offer every
// garment in it. Nothing here names a garment: a new one in the registry is offered without a line of new code.
//
// The registry is imported straight from packages/editor/samples/ (one source of truth, as the samples themselves
// are; see ./products.ts). A JSON import is read at build time on the server and bundled for the browser, so the
// lists stay synchronous on both sides, and `next dev`, `next build`, the type check and the tests all read the same
// file with no copy to keep fresh.

import registryFile from "../../../../packages/editor/samples/garments.json"

import type { EditorProduct } from "./products"

/** One garment of the registry, as the contract fixes it. */
export type RegistryGarment = {
  /** The store product's handle, the editor product id and the stem of every generated file. */
  handle: string
  /** The editor's product definition: samples/products/<definition>.json. */
  definition: string
  /** The model file in samples/models/. */
  modelFile: string
  /** The product's name: "Wide Leg Trousers". */
  name: string
  /** The short name in the designer's top bar: "Trousers". */
  shortName: string
  /** The noun in sentences, when the short name plus "s" is wrong. */
  noun?: { one: string; many: string }
  /** True: a team-order product (roster, names and numbers). False: the design is saved and the customer goes back. */
  teamOrders: boolean
  /** The 3D texture's size, present only when the cloth needs more than the editor's default. */
  textureSize?: number
  /** The editor chooser's small picture, relative to samples/ ("pictures/<handle>.png"). */
  picture?: string
  /** File names in samples/pictures/products/, the front first. */
  productPictures?: readonly string[]
}

export type GarmentRegistry = { about?: string; garments: readonly RegistryGarment[] }

/** The registry as the editor's command wrote it. */
export const GARMENT_REGISTRY: GarmentRegistry = registryFile

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== ""

/** Whether a registry entry has every fact the designer needs (a hand-edited or half-written entry is left out). */
function isComplete(g: RegistryGarment): boolean {
  return [g.handle, g.definition, g.modelFile, g.name, g.shortName].every(isText) && typeof g.teamOrders === "boolean"
}

/**
 * One designer entry per registry garment, in the registry's order: one garment (one shape), our own model (no
 * credit line), no body. A garment whose handle is already taken (`taken`: the hand-written products, or an earlier
 * registry entry) or that misses a needed fact is left out.
 */
export function editorProductsFromRegistry(registry: GarmentRegistry, taken: readonly string[] = []): EditorProduct[] {
  const seen = new Set(taken)
  const out: EditorProduct[] = []
  for (const g of registry.garments ?? []) {
    if (!isComplete(g) || seen.has(g.handle)) continue
    seen.add(g.handle)
    const front = g.productPictures?.find(isText)
    out.push({
      handle: g.handle,
      definition: g.definition,
      modelFile: g.modelFile,
      garments: [
        {
          definition: g.definition,
          modelFile: g.modelFile,
          name: g.name,
          ...(isText(g.picture) ? { picture: g.picture } : {}),
          ...(front ? { productPicture: `pictures/products/${front}` } : {}),
        },
      ],
      shortName: g.shortName,
      credit: null,
      ...(g.noun && isText(g.noun.one) && isText(g.noun.many) ? { noun: { one: g.noun.one, many: g.noun.many } } : {}),
      ...(typeof g.textureSize === "number" && g.textureSize > 0 ? { textureSize: g.textureSize } : {}),
      ...(g.teamOrders === false ? { teamOrders: false as const } : {}),
    })
  }
  return out
}
