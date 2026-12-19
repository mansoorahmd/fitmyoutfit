import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

import { editorProductsFromRegistry, GARMENT_REGISTRY, type GarmentRegistry, type RegistryGarment } from "./garment-registry"
import { editorHandles, editorProductFor, offersTeamOrders } from "./products"

const registryPath = resolve(import.meta.dirname, "../../../../packages/editor/samples/garments.json")

const garment = (over: Partial<RegistryGarment> = {}): RegistryGarment => ({
  handle: "x",
  definition: "x",
  modelFile: "x.glb",
  name: "X",
  shortName: "X",
  teamOrders: true,
  ...over,
})

describe("the registry's garments as designer entries (registry in, entries out)", () => {
  it("one entry per garment, in the registry's order, each with one garment, no body and no credit", () => {
    const registry: GarmentRegistry = {
      garments: [
        garment({
          handle: "wide-leg-trousers",
          definition: "wide-leg-trousers",
          modelFile: "wide-leg-trousers.glb",
          name: "Wide Leg Trousers",
          shortName: "Trousers",
          noun: { one: "trousers", many: "trousers" },
          teamOrders: false,
          textureSize: 4096,
          picture: "pictures/wide-leg-trousers.png",
          productPictures: ["trousers-front.webp", "trousers-back.webp"],
        }),
        garment({ handle: "hoodie", definition: "hoodie", modelFile: "hoodie.glb", name: "Hoodie", shortName: "Hoodie" }),
      ],
    }
    expect(editorProductsFromRegistry(registry)).toEqual([
      {
        handle: "wide-leg-trousers",
        definition: "wide-leg-trousers",
        modelFile: "wide-leg-trousers.glb",
        garments: [
          {
            definition: "wide-leg-trousers",
            modelFile: "wide-leg-trousers.glb",
            name: "Wide Leg Trousers",
            picture: "pictures/wide-leg-trousers.png",
            productPicture: "pictures/products/trousers-front.webp",
          },
        ],
        shortName: "Trousers",
        credit: null,
        noun: { one: "trousers", many: "trousers" },
        textureSize: 4096,
        teamOrders: false,
      },
      {
        handle: "hoodie",
        definition: "hoodie",
        modelFile: "hoodie.glb",
        garments: [{ definition: "hoodie", modelFile: "hoodie.glb", name: "Hoodie" }],
        shortName: "Hoodie",
        credit: null,
      },
    ])
  })

  it("a team-order garment has no teamOrders field (absent means yes), a design-only one has false", () => {
    const [yes, no] = editorProductsFromRegistry({ garments: [garment({ handle: "a" }), garment({ handle: "b", teamOrders: false })] })
    expect(yes).not.toHaveProperty("teamOrders")
    expect(offersTeamOrders(yes!)).toBe(true)
    expect(no!.teamOrders).toBe(false)
    expect(offersTeamOrders(no!)).toBe(false)
  })

  it("leaves out a garment whose handle is taken, or that misses a needed fact", () => {
    const registry: GarmentRegistry = {
      garments: [
        garment({ handle: "jersey" }),
        garment({ handle: "ok" }),
        garment({ handle: "ok", name: "Twice" }),
        garment({ handle: "no-model", modelFile: "" }),
        { handle: "half" } as RegistryGarment,
      ],
    }
    expect(editorProductsFromRegistry(registry, ["jersey", "t-shirt"]).map((p) => p.handle)).toEqual(["ok"])
    expect(editorProductsFromRegistry({ garments: [] })).toEqual([])
  })

  it("an empty picture list gives no product picture (the card shows the store's thumbnail)", () => {
    const [entry] = editorProductsFromRegistry({ garments: [garment({ productPictures: [] })] })
    expect(entry!.garments[0]).not.toHaveProperty("productPicture")
    expect(entry!.garments[0]).not.toHaveProperty("picture")
  })
})

describe("the registry the store reads", () => {
  it("is the editor's file itself, not a copy", () => {
    expect(GARMENT_REGISTRY).toEqual(JSON.parse(readFileSync(registryPath, "utf8")))
  })

  it("every garment in it has a designer, after the jersey and the T-shirt", () => {
    const handles = (JSON.parse(readFileSync(registryPath, "utf8")) as GarmentRegistry).garments.map((g) => g.handle)
    expect(editorHandles()).toEqual(["jersey", "t-shirt", ...handles])
    for (const handle of handles) expect(editorProductFor(handle)).not.toBeNull()
  })

  it("the trousers keep the entry they had by hand", () => {
    expect(editorProductFor("wide-leg-trousers")).toEqual({
      handle: "wide-leg-trousers",
      definition: "wide-leg-trousers",
      modelFile: "wide-leg-trousers.glb",
      garments: [
        {
          definition: "wide-leg-trousers",
          modelFile: "wide-leg-trousers.glb",
          name: "Wide Leg Trousers",
          picture: "pictures/wide-leg-trousers.png",
          productPicture: "pictures/products/trousers-front.webp",
        },
      ],
      shortName: "Trousers",
      noun: { one: "trousers", many: "trousers" },
      textureSize: 4096,
      teamOrders: false,
      credit: null,
    })
  })
})
