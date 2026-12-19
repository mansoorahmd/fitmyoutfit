import { loadSeedData } from "../garment-sheet-files"
import { planSheetGarments, type ExistingSheetProduct } from "../sheet-garment-plan"

/** The seed data as the seed uses it: the hand-written entries plus the garments from their sheets. */
const { seedData } = loadSeedData()
const trousers = seedData.products.data.find((p) => p.handle === "wide-leg-trousers")!
const ctx = { prices: seedData.prices.data, storeSizes: seedData.sizes.data }
const KEPT =
  "the store's values were kept (the seed never changes a value the store has: change them in the admin)"

/** The trousers as a clean seed leaves them. */
function seededTrousers(): ExistingSheetProduct {
  return {
    id: "prod_1",
    handle: "wide-leg-trousers",
    title: trousers.title,
    description: trousers.description,
    metadata: { kind: "garment", team_orders: false, size_chart: { draft: true } },
    variants: (trousers.sizes ?? []).map((size) => ({
      sku: `TROUSERS-${size}`,
      price_set: {
        prices: Object.entries(seedData.prices.data["wide-leg-trousers"]).map(([currency_code, amount]) => ({
          currency_code,
          amount,
          price_list_id: null,
          rules_count: 0,
        })),
      },
    })),
  }
}

describe("planSheetGarments", () => {
  it("needs nothing for the trousers as a clean seed leaves them, and ignores hand-written products", () => {
    const jersey = { ...seededTrousers(), id: "prod_0", handle: "jersey", title: "Something else" }
    expect(planSheetGarments([seededTrousers(), jersey], seedData.products.data, ctx)).toEqual({
      marks: [],
      differences: [],
    })
    expect(planSheetGarments([], seedData.products.data, ctx)).toEqual({ marks: [], differences: [] })
  })

  it("gives back a missing team-order mark, keeping the rest of the metadata", () => {
    const product = seededTrousers()
    product.metadata = { kind: "garment", size_chart: { draft: true }, note: "admin" }
    expect(planSheetGarments([product], [trousers], ctx)).toEqual({
      marks: [
        {
          productId: "prod_1",
          handle: "wide-leg-trousers",
          metadata: { kind: "garment", size_chart: { draft: true }, note: "admin", team_orders: false },
        },
      ],
      differences: [],
    })
  })

  it("names every value that differs from the sheet and changes none of them", () => {
    const product = seededTrousers()
    product.title = "Trousers"
    product.description = "Changed in the admin."
    product.metadata = { kind: "garment", team_orders: true }
    product.variants = product.variants!.slice(0, 3).map((variant) => ({
      ...variant,
      price_set: {
        prices: [
          ...variant!.price_set!.prices!.map((p) => (p!.currency_code === "gbp" ? { ...p, amount: 25 } : p)),
          // A sale price (a price list) or a price with rules is not the sheet's base price.
          { currency_code: "usd", amount: 5, price_list_id: "plist_1", rules_count: 0 },
          { currency_code: "aed", amount: 5, price_list_id: null, rules_count: 1 },
        ],
      },
    }))
    expect(planSheetGarments([product], [trousers], ctx)).toEqual({
      marks: [],
      differences: [
        "wide-leg-trousers: the store's name, description, teamOrders, sizes or skuPrefix, prices.gbp differ " +
          `from garments/wide-leg-trousers/garment.json; ${KEPT}`,
      ],
    })
  })

  it("reads a price amount given as text, as Medusa may return it", () => {
    const product = seededTrousers()
    product.variants = product.variants!.map((variant) => ({
      ...variant,
      price_set: { prices: variant!.price_set!.prices!.map((p) => ({ ...p, amount: String(p!.amount) })) },
    }))
    expect(planSheetGarments([product], [trousers], ctx).differences).toEqual([])
  })

  it("says a team-order garment marked not for team orders in the store differs", () => {
    const teamGarment = { ...trousers, team_orders: undefined }
    delete teamGarment.team_orders
    expect(planSheetGarments([seededTrousers()], [teamGarment], ctx).differences).toEqual([
      `wide-leg-trousers: the store's teamOrders differs from garments/wide-leg-trousers/garment.json; ${KEPT}`,
    ])
  })
})
