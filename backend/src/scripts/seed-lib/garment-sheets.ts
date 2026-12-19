/**
 * Garments made in Style3D: from their sheets (`garments/<handle>/garment.json`) and the editor's
 * registry (`packages/editor/samples/garments.json`) to seed entries. Plain TypeScript, no Medusa
 * imports and no files: garment-sheet-files.ts reads the files and passes their content in here.
 * The format is docs/contracts/garment-pipeline.md.
 *
 * The backend is not a workspace and does not import the editor's check of the sheet
 * (packages/editor/scripts/add-garment/sheet.ts). This is the backend's own check of the fields
 * the store uses (handle, name, description, teamOrders, sizes, prices, skuPrefix, sizeChart,
 * placeholder); it refuses the same unknown fields, and leaves the editor's own fields (shortName,
 * noun, colours) to the editor. Every mistake names its field.
 *
 * A garment whose sheet has a mistake, or that has no registry entry (the editor's command was not
 * run for it), is skipped with its problems; the others are still seeded.
 */
import type { PriceTableSeed, ProductSeed, SeedData, SizeChartSeed } from "../seed-data/types"
import { validateSeedData } from "./validate-seed-data"

/** The sheet's fields (docs/contracts/garment-pipeline.md). */
export const SHEET_FIELDS = [
  "handle",
  "name",
  "shortName",
  "noun",
  "description",
  "teamOrders",
  "sizes",
  "prices",
  "skuPrefix",
  "colours",
  "sizeChart",
  "placeholder",
] as const

/** Where the sheets and the registry are, for messages (from the repository's root). */
export const SHEET_PATH = (handle: string) => `garments/${handle}/garment.json`
export const REGISTRY_PATH = "packages/editor/samples/garments.json"

/** The collection every sheet garment belongs to (the storefront's garment listings). */
export const SHEET_GARMENT_COLLECTION = "garments"

const HANDLE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SKU_PREFIX_RE = /^[A-Z0-9]+$/
const PICTURE_FILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(webp|png|jpe?g)$/

/** The parts of a sheet the store uses, once checked. */
export type GarmentSheet = {
  handle: string
  name: string
  description: string
  teamOrders: boolean
  sizes?: string[]
  /** Per store currency, in major units. */
  prices: Record<string, number>
  skuPrefix: string
  sizeChart?: SizeChartSeed
  placeholder: boolean
}

/** The parts of a registry entry the store uses. */
export type RegistryGarment = {
  handle: string
  name?: string
  teamOrders?: boolean
  /** File names in packages/editor/samples/pictures/products/, the front first. */
  productPictures: string[]
}

/** One garment folder, as read from disk: the parsed sheet, or why it could not be read. */
export type SheetInput = { folder: string; sheet: unknown } | { folder: string; error: string }

/** The registry, as read from disk: the parsed file, or why it could not be read. */
export type RegistryInput = { registry: unknown } | { error: string }

export type SkippedGarment = { handle: string; problems: string[] }

export type SheetGarmentsResult = {
  /** The seed data with the sheet garments that passed every check. */
  seedData: SeedData
  /** Handles of the garments added from sheets, in the order they were added (handle order). */
  garments: string[]
  /** Garments left out, each with its problems. */
  skipped: SkippedGarment[]
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== ""
const hasAtMostTwoDecimals = (amount: number) =>
  Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6

export type SheetContext = {
  /** The store's sizes (sizes.ts): a sheet's sizes must be among them. */
  storeSizes: readonly string[]
  /** The store's currencies (store.ts): a sheet has a price in each, and in no other. */
  currencies: readonly string[]
}

export type SheetCheck = { ok: true; sheet: GarmentSheet } | { ok: false; problems: string[] }

/**
 * Checks one sheet. `folder` is the name of the sheet's folder, which the handle must equal.
 * Each problem starts with the sheet's field ("prices.gbp: missing").
 */
export function checkGarmentSheet(json: unknown, folder: string, ctx: SheetContext): SheetCheck {
  if (!isObject(json)) {
    return { ok: false, problems: ["the sheet must be a JSON object"] }
  }
  const problems: string[] = []
  for (const key of Object.keys(json)) {
    if (!(SHEET_FIELDS as readonly string[]).includes(key)) {
      problems.push(`${key}: unknown field (the fields are ${SHEET_FIELDS.join(", ")})`)
    }
  }

  if (json.handle === undefined) {
    problems.push("handle: missing")
  } else if (typeof json.handle !== "string" || !HANDLE_RE.test(json.handle)) {
    problems.push(`handle: "${String(json.handle)}" must be lower-case letters, digits and single hyphens`)
  } else if (json.handle !== folder) {
    problems.push(`handle: "${json.handle}" must equal the folder's name "${folder}"`)
  }
  for (const field of ["name", "description"]) {
    if (json[field] === undefined) problems.push(`${field}: missing`)
    else if (!isText(json[field])) problems.push(`${field}: must be a non-empty text`)
  }
  for (const field of ["teamOrders", "placeholder"]) {
    if (json[field] === undefined) problems.push(`${field}: missing (true or false)`)
    else if (typeof json[field] !== "boolean") problems.push(`${field}: must be true or false`)
  }

  if (json.sizes !== undefined) {
    const sizes = json.sizes
    if (!Array.isArray(sizes) || sizes.length === 0 || !sizes.every(isText)) {
      problems.push("sizes: must be a list of size names, or left out")
    } else {
      for (const size of sizes) {
        if (!ctx.storeSizes.includes(size)) {
          problems.push(`sizes: "${size}" is not one of the store's sizes (${ctx.storeSizes.join(", ")})`)
        }
      }
      if (new Set(sizes).size !== sizes.length) problems.push("sizes: a size is listed twice")
    }
  }

  if (json.prices === undefined) {
    problems.push("prices: missing")
  } else if (!isObject(json.prices)) {
    problems.push(`prices: must be { ${ctx.currencies.map((c) => `"${c}": n`).join(", ")} }`)
  } else {
    for (const currency of ctx.currencies) {
      const amount = json.prices[currency]
      if (amount === undefined) {
        problems.push(`prices.${currency}: missing`)
      } else if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
        problems.push(`prices.${currency}: must be a number above 0, in whole currency units`)
      } else if (!hasAtMostTwoDecimals(amount)) {
        problems.push(`prices.${currency}: has more than 2 decimals`)
      }
    }
    for (const key of Object.keys(json.prices)) {
      if (!ctx.currencies.includes(key)) {
        problems.push(`prices.${key}: not a currency of the store (${ctx.currencies.join(", ")})`)
      }
    }
  }

  if (json.skuPrefix === undefined) {
    problems.push("skuPrefix: missing")
  } else if (typeof json.skuPrefix !== "string" || !SKU_PREFIX_RE.test(json.skuPrefix)) {
    problems.push(`skuPrefix: "${String(json.skuPrefix)}" must be upper-case letters and digits`)
  }

  // The chart's shape. Its rows and values are checked with the rest of the seed data.
  if (json.sizeChart !== undefined) {
    const chart = json.sizeChart
    if (!isObject(chart)) {
      problems.push("sizeChart: must be a size chart object, or left out")
    } else {
      if (typeof chart.draft !== "boolean") problems.push("sizeChart.draft: must be true or false")
      if (chart.unit !== "cm") problems.push('sizeChart.unit: must be "cm"')
      if (!Array.isArray(chart.columns) || !chart.columns.every(isObject)) {
        problems.push('sizeChart.columns: must be a list of { "key": "...", "label": "..." }')
      }
      if (!Array.isArray(chart.rows) || !chart.rows.every((row) => isObject(row) && isObject(row.values))) {
        problems.push('sizeChart.rows: must be a list of { "size": "...", "values": { ... } }')
      }
    }
  }

  if (problems.length > 0) {
    return { ok: false, problems }
  }
  const sheet: GarmentSheet = {
    handle: json.handle as string,
    name: json.name as string,
    description: json.description as string,
    teamOrders: json.teamOrders as boolean,
    ...(json.sizes !== undefined ? { sizes: [...(json.sizes as string[])] } : {}),
    prices: Object.fromEntries(ctx.currencies.map((c) => [c, (json.prices as Record<string, number>)[c]])),
    skuPrefix: json.skuPrefix as string,
    ...(json.sizeChart !== undefined
      ? { sizeChart: JSON.parse(JSON.stringify(json.sizeChart)) as SizeChartSeed }
      : {}),
    placeholder: json.placeholder as boolean,
  }
  return { ok: true, sheet }
}

export type RegistryCheck =
  | {
      ok: true
      garments: Map<string, RegistryGarment>
      /** Entries with a mistake, by handle (left out of `garments`). */
      problems: Map<string, string[]>
      /** Entries without a valid handle. */
      unnamed: string[]
    }
  | { ok: false; problem: string }

/**
 * Reads the registry's entries by handle. A registry that is not the expected shape is refused as
 * a whole; an entry with a mistake is left out, with its problems under its handle.
 */
export function checkRegistry(json: unknown): RegistryCheck {
  if (!isObject(json) || !Array.isArray(json.garments)) {
    return { ok: false, problem: 'must be { "garments": [ ... ] }' }
  }
  const garments = new Map<string, RegistryGarment>()
  const problems = new Map<string, string[]>()
  const unnamed: string[] = []
  json.garments.forEach((entry, index) => {
    if (!isObject(entry) || typeof entry.handle !== "string" || !HANDLE_RE.test(entry.handle)) {
      unnamed.push(`${REGISTRY_PATH}: entry ${index + 1} has no valid handle`)
      return
    }
    const handle = entry.handle
    const entryProblems: string[] = []
    if (garments.has(handle) || problems.has(handle)) {
      entryProblems.push(`${REGISTRY_PATH}: "${handle}" is listed twice`)
    }
    const pictures = entry.productPictures
    if (
      !Array.isArray(pictures) ||
      pictures.length === 0 ||
      !pictures.every((file) => typeof file === "string" && PICTURE_FILE_RE.test(file)) ||
      new Set(pictures).size !== pictures.length
    ) {
      entryProblems.push(
        `${REGISTRY_PATH}: "${handle}" productPictures must list one or more different picture file names (.webp, .png or .jpg)`
      )
    }
    if (entryProblems.length > 0) {
      problems.set(handle, [...(problems.get(handle) ?? []), ...entryProblems])
      garments.delete(handle)
      return
    }
    garments.set(handle, {
      handle,
      ...(typeof entry.name === "string" ? { name: entry.name } : {}),
      ...(typeof entry.teamOrders === "boolean" ? { teamOrders: entry.teamOrders } : {}),
      productPictures: [...(pictures as string[])],
    })
  })
  return { ok: true, garments, problems, unnamed }
}

/** The seed entries of one garment: its product, its price row and its chart (when it has one). */
export type SheetSeedEntry = {
  product: ProductSeed
  prices: Record<string, number>
  sizeChart?: SizeChartSeed
}

/** One garment's seed entries, from its checked sheet and its registry entry. */
export function sheetSeedEntry(sheet: GarmentSheet, registry: RegistryGarment): SheetSeedEntry {
  const product: ProductSeed = {
    handle: sheet.handle,
    title: sheet.name,
    description: sheet.description,
    kind: "garment",
    collection_handle: SHEET_GARMENT_COLLECTION,
    has_sizes: true,
    ...(sheet.sizes ? { sizes: [...sheet.sizes] } : {}),
    ...(sheet.teamOrders ? {} : { team_orders: false as const }),
    sku_prefix: sheet.skuPrefix,
    // Our own pictures, rendered by the editor's command; never a stand-in link.
    images: { placeholder: true, urls: [], files: [...registry.productPictures] },
    has_fixed_prices: true,
    from_sheet: true,
  }
  return {
    product,
    prices: { ...sheet.prices },
    ...(sheet.sizeChart ? { sizeChart: sheet.sizeChart } : {}),
  }
}

/**
 * The seed data with these garments added: after the hand-written garments (the jersey, the
 * T-shirt, the jacket) and before the extras (the fit kit, the rush add-on), in the order given.
 */
export function withSheetGarments(base: SeedData, entries: readonly SheetSeedEntry[]): SeedData {
  const products = base.products.data
  const firstExtra = products.findIndex((p) => p.kind !== "garment")
  const at = firstExtra === -1 ? products.length : firstExtra
  const merged = [...products.slice(0, at), ...entries.map((e) => e.product), ...products.slice(at)]
  const prices: PriceTableSeed = { ...base.prices.data }
  const sheetCharts = new Map<string, SizeChartSeed>()
  for (const entry of entries) {
    prices[entry.product.handle] = entry.prices
    if (entry.sizeChart) sheetCharts.set(entry.product.handle, entry.sizeChart)
  }
  // The charts in product order (the seed writes them in this order), then any other hand-written one.
  const charts: Record<string, SizeChartSeed> = {}
  for (const { handle } of merged) {
    const chart = sheetCharts.get(handle) ?? base.sizeCharts.data[handle]
    if (chart) charts[handle] = chart
  }
  for (const [handle, chart] of Object.entries(base.sizeCharts.data)) {
    if (!(handle in charts)) charts[handle] = chart
  }
  return {
    ...base,
    products: { ...base.products, data: merged },
    prices: { ...base.prices, data: prices },
    sizeCharts: { ...base.sizeCharts, data: charts },
  }
}

/**
 * Adds every garment that has a correct sheet and a registry entry to the hand-written seed data.
 * Garments are taken in handle order; each one is also checked against the rest of the seed data
 * (a handle or SKU prefix already used, a chart whose rows are not the garment's sizes, ...) with
 * validate-seed-data.ts, so the result always passes it when `base` does. A garment in the
 * registry that has no sheet folder is reported too.
 */
export function addSheetGarments(
  base: SeedData,
  sheets: readonly SheetInput[],
  registryInput: RegistryInput
): SheetGarmentsResult {
  const ctx: SheetContext = {
    storeSizes: base.sizes.data,
    currencies: base.store.data.supported_currencies,
  }
  const registry = "error" in registryInput ? null : checkRegistry(registryInput.registry)
  const registryProblem =
    "error" in registryInput
      ? registryInput.error
      : registry && !registry.ok
        ? `${REGISTRY_PATH} ${registry.problem}`
        : null
  const registryGarments = registry?.ok ? registry.garments : new Map<string, RegistryGarment>()
  const registryEntryProblems = registry?.ok ? registry.problems : new Map<string, string[]>()

  const baseProblems = new Set(validateSeedData(base))
  const accepted: SheetSeedEntry[] = []
  const skipped: SkippedGarment[] = []
  const sorted = [...sheets].sort((a, b) => (a.folder < b.folder ? -1 : a.folder > b.folder ? 1 : 0))

  for (const input of sorted) {
    const handle = input.folder
    const where = SHEET_PATH(handle)
    if ("error" in input) {
      skipped.push({ handle, problems: [`${where}: ${input.error}`] })
      continue
    }
    const check = checkGarmentSheet(input.sheet, handle, ctx)
    if (!check.ok) {
      skipped.push({ handle, problems: check.problems.map((p) => `${where}: ${p}`) })
      continue
    }
    const sheet = check.sheet
    if (registryProblem) {
      skipped.push({ handle, problems: [`${registryProblem}, so its pictures are not known`] })
      continue
    }
    if (registryEntryProblems.has(handle)) {
      skipped.push({ handle, problems: registryEntryProblems.get(handle) as string[] })
      continue
    }
    const entry = registryGarments.get(handle)
    if (!entry) {
      skipped.push({
        handle,
        problems: [
          `${REGISTRY_PATH}: no entry for "${handle}" (the editor's command has not been run for it: ` +
            `npm run add-garment -- ${handle})`,
        ],
      })
      continue
    }
    // The registry is made from the sheet; a difference means the sheet changed since.
    const stale: string[] = []
    if (entry.name !== undefined && entry.name !== sheet.name) stale.push("name")
    if (entry.teamOrders !== undefined && entry.teamOrders !== sheet.teamOrders) stale.push("teamOrders")
    if (stale.length > 0) {
      skipped.push({
        handle,
        problems: [
          `${REGISTRY_PATH}: "${handle}" ${stale.join(" and ")} differ from the sheet's (run npm run add-garment -- ${handle} again)`,
        ],
      })
      continue
    }
    const seedEntry = sheetSeedEntry(sheet, entry)
    const problems = validateSeedData(withSheetGarments(base, [...accepted, seedEntry])).filter(
      (p) => !baseProblems.has(p)
    )
    if (problems.length > 0) {
      skipped.push({ handle, problems: problems.map((p) => `${where}: ${p}`) })
      continue
    }
    accepted.push(seedEntry)
  }

  const folders = new Set(sheets.map((s) => s.folder))
  for (const handle of [...registryGarments.keys(), ...registryEntryProblems.keys()]) {
    if (!folders.has(handle)) {
      skipped.push({ handle, problems: [`${REGISTRY_PATH} lists "${handle}", but ${SHEET_PATH(handle)} is missing`] })
    }
  }
  if (registry?.ok && registry.unnamed.length > 0) {
    skipped.push({ handle: REGISTRY_PATH, problems: registry.unnamed })
  }

  return {
    seedData: withSheetGarments(base, accepted),
    garments: accepted.map((e) => e.product.handle),
    skipped,
  }
}

/** One line per skipped garment, for the log and the seed's error. */
export function describeSkipped(skipped: readonly SkippedGarment[]): string[] {
  return skipped.map((s) => `${s.handle}: not seeded: ${s.problems.join("; ")}`)
}
