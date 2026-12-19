import { allowsTeamOrders } from "../team-order-product"
import { loadSeedData } from "../../../scripts/seed-lib/garment-sheet-files"
import { buildProductInput } from "../../../scripts/seed-lib/build-product-input"

/** The products as the seed makes them: the hand-written ones and the garments from their sheets. */
const products = loadSeedData().seedData.products

describe("allowsTeamOrders", () => {
  it("allows a product without the mark, with other metadata, or without metadata", () => {
    expect(allowsTeamOrders(undefined)).toBe(true)
    expect(allowsTeamOrders(null)).toBe(true)
    expect(allowsTeamOrders({})).toBe(true)
    expect(allowsTeamOrders({ kind: "garment" })).toBe(true)
    expect(allowsTeamOrders({ team_orders: true })).toBe(true)
  })

  it("refuses a product marked team_orders: false, and only the boolean false", () => {
    expect(allowsTeamOrders({ team_orders: false })).toBe(false)
    expect(allowsTeamOrders({ team_orders: "false" })).toBe(true)
    expect(allowsTeamOrders({ team_orders: 0 })).toBe(true)
  })

  it("is what the seed writes: the trousers are marked, the jersey, T-shirt and jacket are not", () => {
    const ctx = {
      sizes: ["S", "M", "L", "XL"],
      prices: Object.fromEntries(products.data.map((p) => [p.handle, { pkr: 1 }])),
      currencies: ["pkr"],
      shippingProfileId: "sp",
      salesChannelId: "sc",
    }
    const marked = (handle: string) =>
      allowsTeamOrders(buildProductInput(products.data.find((p) => p.handle === handle)!, ctx).metadata)
    expect(marked("wide-leg-trousers")).toBe(false)
    expect(marked("jersey")).toBe(true)
    expect(marked("t-shirt")).toBe(true)
    expect(marked("jacket")).toBe(true)
  })
})
