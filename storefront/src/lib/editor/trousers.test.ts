import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

import { EDITOR_WORDING } from "@fitmyoutfit/editor"

import { leaveLinks } from "./leave-links"
import { resolveEditorAsset } from "./asset-path"
import { chooserCards, designableProducts } from "./chooser"
import { editorHandles, editorProductFor, offersTeamOrders } from "./products"
import { designOnlyWording, mergeOverrides, productWording } from "./product-wording"
import { teamNoun, teamListSizes } from "./team-list-host"
import { displayMeasurement, parseSizeChart } from "@lib/util/size-chart"
import { sortProducts } from "@lib/util/sort-products"

const samples = resolve(import.meta.dirname, "../../../../packages/editor/samples")
const trousers = editorProductFor("wide-leg-trousers")!

describe("the wide leg trousers in the registry", () => {
  it("is one garment with no body and no credit, the model being our own", () => {
    expect(trousers).toMatchObject({
      handle: "wide-leg-trousers",
      definition: "wide-leg-trousers",
      modelFile: "wide-leg-trousers.glb",
      shortName: "Trousers",
    })
    expect(trousers.credit).toBeNull()
    expect(trousers.bodyFile).toBeUndefined()
    expect(trousers.garments).toHaveLength(1)
    expect(trousers.garments[0]).toMatchObject({ name: "Wide Leg Trousers", productPicture: "pictures/products/trousers-front.webp", picture: "pictures/wide-leg-trousers.png" })
  })

  it("comes after the jersey and the T-shirt", () => {
    expect(editorHandles()).toEqual(["jersey", "t-shirt", "wide-leg-trousers"])
  })

  it("its files are served by the store and the repository has them", () => {
    const g = trousers.garments[0]!
    for (const relative of [`models/${g.modelFile}`, `products/${g.definition}.json`, g.picture!, g.productPicture!]) {
      expect(resolveEditorAsset(relative.split("/")), relative).not.toBeNull()
      expect(existsSync(resolve(samples, relative)), relative).toBe(true)
    }
    const definition = JSON.parse(readFileSync(resolve(samples, "products/wide-leg-trousers.json"), "utf8")) as { id: string; model: { url: string } }
    expect(definition.id).toBe(g.definition)
    expect(definition.model.url).toContain(g.modelFile)
  })

  it("asks for the larger texture and says \"trousers\" in the singular and the plural", () => {
    expect(trousers.textureSize).toBe(4096)
    expect(trousers.noun).toEqual({ one: "trousers", many: "trousers" })
    expect(editorProductFor("jersey")!.textureSize).toBeUndefined()
    expect(editorProductFor("t-shirt")!.textureSize).toBeUndefined()
    // the generic noun never doubles an "s" either
    expect(teamNoun("Trousers")).toEqual({ one: "trousers", many: "trousers" })
    expect(teamNoun("Jersey")).toEqual({ one: "jersey", many: "jerseys" })
  })

  it("is not for team orders; the jersey and the T-shirt still are", () => {
    expect(offersTeamOrders(trousers)).toBe(false)
    expect(offersTeamOrders(editorProductFor("jersey")!)).toBe(true)
    expect(offersTeamOrders(editorProductFor("t-shirt")!, { kind: "garment" })).toBe(true)
    // the backend's mark alone is enough too
    expect(offersTeamOrders({}, { team_orders: false })).toBe(false)
    expect(offersTeamOrders({}, null)).toBe(true)
  })

  it("takes the product's own sizes: S, M, L and XL, in that order", () => {
    const sizes = teamListSizes([{ title: "Size", values: [{ value: "XL" }, { value: "S" }, { value: "L" }, { value: "M" }] }])
    expect(sizes?.map((s) => s.code)).toEqual(["S", "M", "L", "XL"])
  })
})

describe("the chooser's fourth card", () => {
  it("is the trousers, after the T-shirt, whatever order the products come in", () => {
    const cards = chooserCards([{ handle: "wide-leg-trousers" }, { handle: "t-shirt" }, { handle: "jersey" }])
    expect(cards.map((c) => c.name)).toEqual(["Jersey, V-neck", "Jersey, round neck", "T-shirt", "Wide Leg Trousers"])
    expect(cards[3]).toMatchObject({ href: "/design/wide-leg-trousers", picture: "/api/editor-assets/pictures/products/trousers-front.webp" })
    expect(designableProducts([{ handle: "wide-leg-trousers" }]).map((p) => p.handle)).toEqual(["wide-leg-trousers"])
  })
})

describe("the trousers' wording", () => {
  const trousersWording = productWording(trousers)!
  const forbidden = /shirt|jersey|player|number|team order/i
  const strings = (value: unknown): string[] =>
    typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : []

  it("replaces only sentences the editor has", () => {
    for (const [group, values] of Object.entries(trousersWording)) {
      expect(EDITOR_WORDING, group).toHaveProperty(group)
      for (const key of Object.keys(values as object)) expect(Object.keys((EDITOR_WORDING as Record<string, object>)[group]!), `${group}.${key}`).toContain(key)
    }
  })

  it("says none of shirt, jersey, player, number or team order", () => {
    // the Players tab's own names are replaced too; the section's buttons keep the editor's (the section is hidden)
    const overrides = trousersWording
    for (const sentence of strings({ ...overrides, teamList: undefined })) expect(sentence).not.toMatch(forbidden)
    const done = (overrides.teamList as { doneSection: Record<string, string> }).doneSection
    for (const key of ["title", "none", "note", "noteEmpty"]) expect(done[key]).not.toMatch(forbidden)
  })

  it("keeps the rest of the Done panel's team section whole (the editor merges one level deep)", () => {
    const done = (trousersWording.teamList as { doneSection: Record<string, string> }).doneSection
    expect(Object.keys(done).sort()).toEqual(Object.keys(EDITOR_WORDING.teamList.doneSection).sort())
  })

  it("belongs to the trousers only, of the store's three designers", () => {
    expect(productWording(trousers)).toEqual(designOnlyWording({ one: "trousers", many: "trousers" }))
    expect(productWording(editorProductFor("jersey")!)).toBeUndefined()
    expect(productWording(editorProductFor("t-shirt")!)).toBeUndefined()
  })

  it("is built from the noun: \"Let's design your trousers\", printed where the customer chooses", () => {
    expect(trousersWording.start?.title).toBe("Let's design your trousers")
    expect(trousersWording.help?.team).toBe("Your team name is printed on the trousers, where you choose. Choose how it looks.")
    expect(trousersWording.help?.text).toBe("Add a motto, a sponsor's name or a year. Choose where it goes on the trousers.")
    expect(trousersWording.lettering?.sameOnEvery).toBe("Printed where you choose.")
    expect(trousersWording.selection?.tooBigToFit).toBe("Make it smaller so it fits on the trousers.")
    expect(trousersWording.selection?.centre).toBe("Centre it")
  })

  it("merges the host's own sentences over it, group by group", () => {
    const merged = mergeOverrides(trousersWording, { frame: { saved: "Saved" }, help: { colours: "x" } })
    expect(merged.frame).toEqual({ saved: "Saved" })
    expect(merged.help?.colours).toBe("x")
    expect(merged.help?.team).toBe(trousersWording.help?.team)
    expect(mergeOverrides(undefined, { frame: { saved: "S" } })).toEqual({ frame: { saved: "S" } })
  })
})

describe("the menu out of the trousers' designer", () => {
  const base = { countryCode: "pk", handle: "wide-leg-trousers", signedIn: true, orderId: null, returnTo: "/design/wide-leg-trousers" }
  it("has no \"Team orders\" link", () => {
    expect(leaveLinks({ ...base, teamOrders: false }).map((l) => l.id)).toEqual(["home", "product", "chooser", "account"])
    expect(leaveLinks({ ...base }).map((l) => l.id)).toContain("team-orders")
  })
})

describe("the trousers' size chart as the backend sends it", () => {
  const columns = [
    ["waist_relaxed", "Waist, relaxed (all round)"],
    ["waist_stretched", "Waist, stretched (all round)"],
    ["length", "Length"],
    ["thigh", "Thigh (flat)"],
    ["front_rise", "Front rise"],
    ["back_rise", "Back rise"],
    ["cuff", "Cuff (flat)"],
  ].map(([key, label]) => ({ key, label }))
  // values come back in alphabetical order of their keys: the columns decide the order
  const metadata = {
    size_chart: {
      draft: true,
      unit: "cm",
      columns,
      rows: [
        { size: "S", values: { back_rise: 41, cuff: 20.3, front_rise: 37, length: 100, thigh: 36.195, waist_relaxed: 68, waist_stretched: 112 } },
        { size: "M", values: { back_rise: 43.18, cuff: 20.32, front_rise: 38.1, length: 101.6, thigh: 38.1, waist_relaxed: 71.12, waist_stretched: 118.11 } },
      ],
    },
  }

  it("reads its own columns in the columns' order", () => {
    const chart = parseSizeChart(metadata)!
    expect(chart.columns.map((c) => c.key)).toEqual(columns.map((c) => c.key))
    expect(chart.rows.map((r) => r.size)).toEqual(["S", "M"])
    expect(chart.rows[1]!.values.waist_relaxed).toBe(71.12)
  })

  it("shows a value with three decimals to one, and the others as stored", () => {
    expect(displayMeasurement(36.195, "cm", "cm")).toBe("36.2")
    expect(displayMeasurement(71.12, "cm", "cm")).toBe("71.12")
    expect(displayMeasurement(52.25, "cm", "cm")).toBe("52.25")
    expect(displayMeasurement(38.1, "cm", "cm")).toBe("38.1")
    expect(displayMeasurement(52, "cm", "cm")).toBe("52")
  })
})

describe("the store's list order with the trousers", () => {
  it("follows the ids the seed makes: jersey, T-shirt, jacket, trousers", () => {
    const p = (id: string, handle: string) => ({ id, handle }) as unknown as Parameters<typeof sortProducts>[0][number]
    const rows = [p("prod_04", "wide-leg-trousers"), p("prod_02", "t-shirt"), p("prod_03", "jacket"), p("prod_01", "jersey")]
    expect(sortProducts(rows, "store_order").map((x) => x.handle)).toEqual(["jersey", "t-shirt", "jacket", "wide-leg-trousers"])
  })
})
