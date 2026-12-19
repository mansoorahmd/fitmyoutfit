import { loadSeedData } from "../garment-sheet-files"
import { planSizeCharts, SIZE_CHART_KEY } from "../size-chart-plan"

/** The seed data as the seed uses it: the hand-written entries plus the garments from their sheets. */
const { seedData } = loadSeedData()

const charts = seedData.sizeCharts.data

describe("size chart seed data", () => {
  it("gives the garments and the fit kit a draft chart in cm, one row per size in order", () => {
    expect(Object.keys(charts).sort()).toEqual(["fit-kit", "jacket", "jersey", "t-shirt", "wide-leg-trousers"])
    for (const [handle, chart] of Object.entries(charts)) {
      expect(chart.draft).toBe(true)
      expect(chart.unit).toBe("cm")
      const product = seedData.products.data.find((p) => p.handle === handle)!
      expect(chart.rows.map((r) => r.size)).toEqual(product.sizes ?? seedData.sizes.data)
      if (handle !== "wide-leg-trousers") {
        expect(chart.columns.map((c) => c.key)).toEqual(expect.arrayContaining(["chest", "length"]))
      }
    }
  })

  it("holds the trousers' sample (size M, inches) in cm, graded S to XL, exactly", () => {
    const chart = charts["wide-leg-trousers"]
    expect(chart.columns).toEqual([
      { key: "waist_relaxed", label: "Waist, relaxed (all round)" },
      { key: "waist_stretched", label: "Waist, stretched (all round)" },
      { key: "length", label: "Length" },
      { key: "thigh", label: "Thigh (flat)" },
      { key: "front_rise", label: "Front rise" },
      { key: "back_rise", label: "Back rise" },
      { key: "cuff", label: "Cuff (flat)" },
    ])
    const row = (size: string) => chart.rows.find((r) => r.size === size)!.values
    // Size M: 28 / 46.5 / 40 / 15 / 15 / 17 / 8 inches times 2.54.
    expect(row("M")).toEqual({
      waist_relaxed: 71.12,
      waist_stretched: 118.11,
      length: 101.6,
      thigh: 38.1,
      front_rise: 38.1,
      back_rise: 43.18,
      cuff: 20.32,
    })
    // Per size: waist 2 in, length 0.5 in, thigh 0.75 in, rises 0.5 in, cuff 0.25 in.
    expect(row("S")).toEqual({
      waist_relaxed: 66.04, // 26 in
      waist_stretched: 113.03, // 44.5 in
      length: 100.33, // 39.5 in
      thigh: 36.195, // 14.25 in
      front_rise: 36.83, // 14.5 in
      back_rise: 41.91, // 16.5 in
      cuff: 19.685, // 7.75 in
    })
    expect(row("XL")).toEqual({
      waist_relaxed: 81.28, // 32 in
      waist_stretched: 128.27, // 50.5 in
      length: 104.14, // 41 in
      thigh: 41.91, // 16.5 in
      front_rise: 40.64, // 16 in
      back_rise: 45.72, // 18 in
      cuff: 21.59, // 8.5 in
    })
  })

  it("grows with the size: chest and length never shrink from one size to the next", () => {
    for (const chart of Object.values(charts)) {
      for (const key of chart.columns.map((c) => c.key)) {
        const values = chart.rows.map((r) => r.values[key])
        expect([...values].sort((a, b) => a - b)).toEqual(values)
      }
    }
  })
})

describe("planSizeCharts", () => {
  it("adds the chart to a product without one, keeping its other metadata", () => {
    const plan = planSizeCharts([{ id: "p1", handle: "jersey", metadata: { kind: "garment" } }], charts)
    expect(plan).toEqual([
      { productId: "p1", handle: "jersey", metadata: { kind: "garment", size_chart: charts.jersey } },
    ])
  })

  it("never replaces a chart that is there, whatever it holds", () => {
    const edited = { draft: false, unit: "cm", columns: [], rows: [] }
    expect(
      planSizeCharts(
        [
          { id: "p1", handle: "jersey", metadata: { [SIZE_CHART_KEY]: edited } },
          { id: "p2", handle: "jacket", metadata: { [SIZE_CHART_KEY]: "broken" } },
        ],
        charts
      )
    ).toEqual([])
  })

  it("treats null metadata and a null chart as missing, and skips products not in the store", () => {
    const plan = planSizeCharts(
      [
        { id: "p1", handle: "t-shirt", metadata: null },
        { id: "p2", handle: "fit-kit", metadata: { size_chart: null } },
        { id: "p3", handle: "rush-add-on", metadata: {} },
      ],
      charts
    )
    expect(plan.map((p) => p.handle)).toEqual(["t-shirt", "fit-kit"])
  })

  it("writes a copy, so editing one product's chart does not change another's", () => {
    const plan = planSizeCharts(
      [
        { id: "p1", handle: "jersey", metadata: {} },
        { id: "p2", handle: "fit-kit", metadata: {} },
      ],
      charts
    )
    expect(plan[0].metadata.size_chart).toEqual(plan[1].metadata.size_chart)
    expect(plan[0].metadata.size_chart).not.toBe(plan[1].metadata.size_chart)
    expect(plan[0].metadata.size_chart).not.toBe(charts.jersey)
  })
})
