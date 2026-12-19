import { loadSeedData } from "../garment-sheet-files"
import { buildProductInput, buildSizeRanks } from "../build-product-input"

/** The seed data as the seed uses it: the hand-written entries plus the garments from their sheets. */
const { seedData } = loadSeedData()

const ctx = {
  sizes: seedData.sizes.data,
  prices: seedData.prices.data,
  currencies: seedData.store.data.supported_currencies,
  shippingProfileId: "sp_1",
  salesChannelId: "sc_1",
}

const byHandle = (handle: string) => seedData.products.data.find((p) => p.handle === handle)!

describe("buildProductInput", () => {
  it("builds one variant per size for a garment, priced in all four currencies", () => {
    const input = buildProductInput(byHandle("jersey"), { ...ctx, collectionId: "pcol_1" })
    expect(input.variants.map((v) => v.title)).toEqual(seedData.sizes.data)
    expect(input.options).toHaveLength(1)
    expect(input.options[0].title).toBe("Size")
    expect(input.options[0].values).toEqual(seedData.sizes.data)
    expect(input.collection_id).toBe("pcol_1")
    expect(input.metadata).toEqual({ kind: "garment" })
    for (const variant of input.variants) {
      expect(variant.manage_inventory).toBe(false)
      expect(variant.prices).toEqual([
        { amount: 3500, currency_code: "pkr" },
        { amount: 22, currency_code: "gbp" },
        { amount: 95, currency_code: "aed" },
        { amount: 28, currency_code: "usd" },
      ])
    }
  })

  it("builds the trousers with their own sizes S to XL, the placeholder prices and the team-order mark", () => {
    const input = buildProductInput(byHandle("wide-leg-trousers"), { ...ctx, collectionId: "pcol_1" })
    expect(input.handle).toBe("wide-leg-trousers")
    expect(input.title).toBe("Wide Leg Trousers")
    expect(input.options).toEqual([{ title: "Size", values: ["S", "M", "L", "XL"] }])
    expect(input.variants.map((v) => [v.title, v.sku, v.variant_rank])).toEqual([
      ["S", "TROUSERS-S", 0],
      ["M", "TROUSERS-M", 1],
      ["L", "TROUSERS-L", 2],
      ["XL", "TROUSERS-XL", 3],
    ])
    expect(input.metadata).toEqual({ kind: "garment", team_orders: false })
    for (const variant of input.variants) {
      expect(variant.prices).toEqual([
        { amount: 3500, currency_code: "pkr" },
        { amount: 22, currency_code: "gbp" },
        { amount: 90, currency_code: "aed" },
        { amount: 28, currency_code: "usd" },
      ])
    }
    // The other garments keep the whole store list and carry no mark.
    expect(buildProductInput(byHandle("jacket"), ctx).metadata).toEqual({ kind: "garment" })
  })

  it("gives every variant a unique SKU", () => {
    const skus = buildProductInput(byHandle("t-shirt"), ctx).variants.map((v) => v.sku)
    expect(new Set(skus).size).toBe(skus.length)
    expect(skus[0]).toBe("TSHIRT-YS")
  })

  it("builds a single default variant for the extras, with no collection", () => {
    const fitKit = buildProductInput(byHandle("fit-kit"), ctx)
    expect(fitKit.variants).toHaveLength(1)
    expect(fitKit.collection_id).toBeUndefined()
    expect(fitKit.metadata).toEqual({ kind: "fit_kit" })
    expect(fitKit.variants[0].prices.find((p) => p.currency_code === "gbp")?.amount).toBe(30)

    const rush = buildProductInput(byHandle("rush-add-on"), ctx)
    expect(rush.metadata).toEqual({ kind: "rush_add_on" })
    expect(rush.variants).toHaveLength(1)
  })

  it("gives a product the server prices a placeholder price of 0 in every currency (rush is a percentage)", () => {
    const rush = buildProductInput(byHandle("rush-add-on"), ctx)
    expect(byHandle("rush-add-on").has_fixed_prices).toBe(false)
    expect(rush.variants[0].prices).toEqual(
      ctx.currencies.map((currency_code) => ({ amount: 0, currency_code }))
    )
    expect(rush.variants[0].sku).toBe("RUSH")
  })

  it("publishes the product in the given sales channel", () => {
    const input = buildProductInput(byHandle("jacket"), ctx)
    expect(input.status).toBe("published")
    expect(input.sales_channels).toEqual([{ id: "sc_1" }])
    expect(input.shipping_profile_id).toBe("sp_1")
  })

  it("throws when a price is missing instead of creating a free product", () => {
    expect(() =>
      buildProductInput(byHandle("jersey"), { ...ctx, currencies: [...ctx.currencies, "eur"] })
    ).toThrow(/No eur price/)
    expect(() => buildProductInput(byHandle("jersey"), { ...ctx, prices: {} })).toThrow(
      /No prices/
    )
  })

  it("ranks the sizes in the order of the size list", () => {
    const ranks = buildSizeRanks(seedData.sizes.data)
    expect(ranks.YS).toBe(0)
    expect(ranks["3XL"]).toBe(seedData.sizes.data.length - 1)
    expect(Object.keys(ranks)).toEqual(seedData.sizes.data)
  })

  it("ranks the size variants in size order at creation, and uses a given product id", () => {
    const input = buildProductInput(byHandle("jersey"), { ...ctx, id: "prod_01AAA" })
    expect(input.id).toBe("prod_01AAA")
    expect(input.variants.map((v) => v.variant_rank)).toEqual(seedData.sizes.data.map((_, i) => i))
    expect(buildProductInput(byHandle("fit-kit"), ctx).id).toBeUndefined()
    expect(buildProductInput(byHandle("fit-kit"), ctx).variants[0].variant_rank).toBe(0)
  })

  it("reads sizes from the data, not from the code", () => {
    const input = buildProductInput(byHandle("jersey"), { ...ctx, sizes: ["ONE"] })
    expect(input.variants).toHaveLength(1)
    expect(input.variants[0].sku).toBe("JERSEY-ONE")
  })
})
