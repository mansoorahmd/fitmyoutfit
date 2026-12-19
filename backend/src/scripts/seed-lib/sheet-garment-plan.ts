/**
 * What the seed does to an existing product made from a garment sheet, beyond what every product
 * gets (variants, prices, pictures and chart when missing). Plain TypeScript, no Medusa imports.
 *
 * Like the rest of the seed it never changes a value the store already has, because an admin may
 * have set it:
 * - `metadata.team_orders: false` is written when the sheet says `teamOrders: false` and the
 *   product has no `team_orders` key at all (the mark is missing);
 * - a title, description, team-order mark, size list or price in the store that differs from the
 *   sheet is kept, and named in one warning per product, so a sheet edited after its garment was
 *   seeded is not silently ignored.
 */
import type { PriceTableSeed, ProductSeed } from "../seed-data/types"
import { sizesOfProduct } from "./build-product-input"
import { SHEET_PATH } from "./garment-sheets"

export type ExistingSheetProduct = {
  id: string
  handle: string
  title?: string | null
  description?: string | null
  metadata?: Record<string, unknown> | null
  variants?: readonly ({
    sku?: string | null
    price_set?: {
      prices?: readonly ({
        currency_code?: string | null
        amount?: number | string | null
        price_list_id?: string | null
        rules_count?: number | null
      } | null)[] | null
    } | null
  } | null)[] | null
}

export type TeamOrderMark = { productId: string; handle: string; metadata: Record<string, unknown> }

export type SheetGarmentPlan = {
  /** Products that get `metadata.team_orders: false` (the full metadata to set). */
  marks: TeamOrderMark[]
  /** One per product whose store values differ from its sheet; nothing is changed for them. */
  differences: string[]
}

const present = <T>(items: readonly (T | null | undefined)[] | null | undefined): T[] =>
  (items ?? []).filter((item): item is T => item !== null && item !== undefined)

export function planSheetGarments(
  existing: readonly ExistingSheetProduct[],
  seeds: readonly ProductSeed[],
  ctx: { prices: PriceTableSeed; storeSizes: readonly string[] }
): SheetGarmentPlan {
  const byHandle = new Map(existing.map((p) => [p.handle, p]))
  const plan: SheetGarmentPlan = { marks: [], differences: [] }
  for (const seed of seeds) {
    const product = byHandle.get(seed.handle)
    if (!seed.from_sheet || !product) {
      continue
    }
    const metadata = product.metadata ?? {}
    const differs: string[] = []

    if (product.title !== seed.title) differs.push("name")
    if (product.description !== seed.description) differs.push("description")

    const mark = metadata.team_orders
    if (seed.team_orders === false && mark === undefined) {
      plan.marks.push({ productId: product.id, handle: seed.handle, metadata: { ...metadata, team_orders: false } })
    } else if ((seed.team_orders === false) !== (mark === false)) {
      differs.push("teamOrders")
    }

    const variants = present(product.variants)
    const wantedSkus = sizesOfProduct(seed, ctx.storeSizes).map((size) => `${seed.sku_prefix}-${size}`)
    const skus = variants.map((v) => v.sku ?? "")
    if (variants.length > 0 && [...skus].sort().join("|") !== [...wantedSkus].sort().join("|")) {
      differs.push("sizes or skuPrefix")
    }

    const row = ctx.prices[seed.handle] ?? {}
    const priceDiffers = new Set<string>()
    for (const variant of variants) {
      for (const price of present(variant.price_set?.prices)) {
        if (price.price_list_id || price.rules_count) continue
        const currency = (price.currency_code ?? "").toLowerCase()
        const wanted = row[currency]
        if (wanted !== undefined && Number(price.amount) !== wanted) priceDiffers.add(`prices.${currency}`)
      }
    }
    differs.push(...[...priceDiffers].sort())

    if (differs.length > 0) {
      plan.differences.push(
        `${seed.handle}: the store's ${differs.join(", ")} ${differs.length === 1 ? "differs" : "differ"} ` +
          `from ${SHEET_PATH(seed.handle)}; ` +
          "the store's values were kept (the seed never changes a value the store has: change them in the admin)"
      )
    }
  }
  return plan
}
