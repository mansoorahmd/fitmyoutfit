import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { notFound, listProducts, getRegion, push, shell } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
  listProducts: vi.fn(),
  getRegion: vi.fn(),
  push: vi.fn(),
  // the last props the (mocked) editor was given
  shell: { props: null as null | Record<string, any> },
}))

vi.mock("next/navigation", () => ({
  notFound,
  redirect: vi.fn(),
  useRouter: () => ({ push, replace: vi.fn() }),
  useParams: () => ({ countryCode: "pk" }),
}))
vi.mock("@lib/data/products", () => ({ listProducts }))
vi.mock("@lib/data/regions", () => ({ getRegion, listRegions: async () => [] }))
vi.mock("@lib/data/customer", () => ({ customerState: async () => ({ kind: "signed_in" }) }))
vi.mock("@lib/data/team-orders", () => ({
  retrieveTeamOrder: vi.fn(),
  loadSavedDesign: vi.fn(),
  addSavedDesignVersion: vi.fn(),
  createSavedDesign: vi.fn(),
  createTeamOrder: vi.fn(),
  saveTeamOrderList: vi.fn(),
  setTeamOrderDesignVersion: vi.fn(),
  makeProof: vi.fn(),
  reopenTeamOrder: vi.fn(),
}))
vi.mock("@lib/editor/fonts", () => ({ editorFontFamilies: { Oswald: "__Oswald_x" } }))
vi.mock("@modules/common/components/localized-client-link", () => ({
  default: ({ href, children, ...rest }: any) => (
    <a href={`/pk${href}`} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock("@modules/design/components/design-loader", () => ({
  default: (props: { context: unknown }) => <div data-testid="loader" data-context={JSON.stringify(props.context)} />,
}))

import { editorProductFor } from "@lib/editor/products"
import { hasSavedDesign } from "@lib/editor/saved-design"
import DesignSavedNotice from "@modules/design/components/design-saved-notice"
import DesignButton from "@modules/design/components/design-button"
import DesignPage from "../app/[countryCode]/(design)/design/[handle]/page"

const trousersProduct = {
  id: "prod_trousers",
  handle: "wide-leg-trousers",
  title: "Wide Leg Trousers",
  metadata: { kind: "garment", team_orders: false },
  options: [{ title: "Size", values: [{ value: "S" }, { value: "M" }, { value: "L" }, { value: "XL" }] }],
}

describe("the designer's page for the trousers", () => {
  beforeEach(() => {
    notFound.mockClear()
    listProducts.mockReset()
    getRegion.mockResolvedValue({ id: "reg_pk", name: "Pakistan", countries: [{ iso_2: "pk" }] })
    listProducts.mockResolvedValue({ response: { products: [trousersProduct] } })
  })

  const contextOf = async (search: Record<string, string> = {}) => {
    const page = await DesignPage({ params: Promise.resolve({ countryCode: "pk", handle: "wide-leg-trousers" }), searchParams: Promise.resolve(search) })
    const { unmount } = render(page)
    const context = JSON.parse(screen.getByTestId("loader").getAttribute("data-context")!)
    unmount()
    return context
  }

  it("opens, with trousers as the noun, the product's own sizes and no team order", async () => {
    const context = await contextOf()
    expect(context.teamOrders).toBe(false)
    expect(context.noun).toEqual({ one: "trousers", many: "trousers" })
    expect(context.sizes.map((s: { code: string }) => s.code)).toEqual(["S", "M", "L", "XL"])
    expect(context.productTitle).toBe("Wide Leg Trousers")
  })

  it("does not resume the start of a team order (?start=1)", async () => {
    expect((await contextOf({ start: "1" })).resumeStart).toBe(false)
  })

  it("has no team order to open: ?order= is not found", async () => {
    await expect(contextOf({ order: "teamord_1" })).rejects.toThrow("NEXT_NOT_FOUND")
  })

  it("the jersey's page still says it is for team orders", async () => {
    listProducts.mockResolvedValue({ response: { products: [{ id: "prod_j", handle: "jersey", title: "Jersey", metadata: { kind: "garment" }, options: [] }] } })
    const page = await DesignPage({ params: Promise.resolve({ countryCode: "pk", handle: "jersey" }), searchParams: Promise.resolve({}) })
    render(page)
    expect(JSON.parse(screen.getByTestId("loader").getAttribute("data-context")!).teamOrders).toBe(true)
  })
})

describe("the product page after Done on the trousers", () => {
  it("says the design is kept, and says nothing about a team order", () => {
    render(<DesignSavedNotice teamOrders={false} />)
    expect(screen.getByRole("status").textContent).not.toMatch(/team order/i)
    expect(screen.getByRole("status")).toHaveTextContent("saved on this device")
  })

  it("keeps the old sentence for the others", () => {
    render(<DesignSavedNotice />)
    expect(screen.getByRole("status")).toHaveTextContent("team order")
  })
})

describe("the product page offers the designer on the trousers", () => {
  it("the page shows the designer's button for a product with a model, as for the T-shirt: the trousers have one", () => {
    expect(editorProductFor("t-shirt")).not.toBeNull()
    expect(editorProductFor("wide-leg-trousers")).not.toBeNull()
    render(<DesignButton handle="wide-leg-trousers" />)
    expect(screen.getByTestId("design-button")).toHaveAttribute("href", "/pk/design/wide-leg-trousers")
  })
})

/** What the designer page gives the designer, for the trousers. */
const trousersContext = (over: Record<string, unknown> = {}) => ({
  productId: "prod_trousers",
  productTitle: "Wide Leg Trousers",
  sizes: [{ code: "S" }, { code: "M" }, { code: "L" }, { code: "XL" }],
  noun: { one: "trousers", many: "trousers" },
  sizeChart: null,
  region: { id: "reg_pk", phrase: "Pakistan", minimum: 10 },
  signedIn: true,
  teamOrders: false,
  resumeStart: false,
  order: null,
  ...over,
})

describe("the designer on the trousers", () => {
  const saveDesign = vi.fn()
  const flush = vi.fn()
  const loaded: string[] = []

  beforeEach(() => {
    push.mockClear()
    saveDesign.mockReset()
    flush.mockReset()
    flush.mockResolvedValue(undefined)
    loaded.length = 0
    shell.props = null
    window.localStorage.clear()
    vi.resetModules()
    vi.doMock("@fitmyoutfit/editor", () => {
      const ok = (value: unknown) => ({ ok: true, value })
      const design = { teamColors: { main: { id: "a" } }, teamName: "" }
      return {
        EDITOR_WORDING: {
          lettering: { sampleName: "N", sampleNumber: "7" },
          frame: { otherTab: "x", reload: "y" },
          teamList: { doneSection: { title: "Team list", none: "No players yet" } },
        },
        DeviceDesignStore: class {
          loadDesign = vi.fn().mockResolvedValue(null)
          saveDesign = saveDesign
          pruneAssets = vi.fn().mockResolvedValue(undefined)
          clearDesign = vi.fn().mockResolvedValue(undefined)
        },
        openIndexedDbStore: vi.fn().mockResolvedValue({ get: vi.fn().mockResolvedValue(undefined) }),
        createMemoryKeyValueStore: vi.fn(),
        upgradeDesign: () => ok(design),
        createDeviceAssetStore: () => ({ restore: vi.fn().mockResolvedValue([]) }),
        createAutosave: (o: { save: (d: unknown) => Promise<void> }) => ({ schedule: (d: unknown) => void o.save(d), flush, dispose: vi.fn() }),
        watchOtherTabs: () => null,
        designAssetIds: () => [],
        createDesign: () => design,
        applyTemplate: (d: unknown) => d,
        readSavedListWithNotes: () => ({ lines: [], notes: [] }),
        validateProductDefinition: (json: { id?: string }) => ok({ id: json?.id ?? "wide-leg-trousers", model: { url: "/x.glb", format: "glb" }, palette: { id: "p" } }),
        validateFontCatalog: () => ok({ fonts: [] }),
        validatePalette: () => ok({ id: "p" }),
        validateTemplate: () => ok({}),
        ResumePrompt: () => null,
        EditorShell: (props: Record<string, any>) => {
          shell.props = props
          return (
            <div>
              <button onClick={() => props.onDesignChange(design, { started: true })}>change</button>
              <button onClick={() => props.onDone(design)}>done</button>
              <div data-testid="slots">{Object.keys(props.slots ?? {}).join(",")}</div>
              {props.slots?.account}
            </div>
          )
        },
      }
    })
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        loaded.push(String(url))
        return { ok: !String(url).includes("/templates/"), json: async () => ({ id: "p", fonts: [] }) }
      })
    )
  })

  async function mount(context: Record<string, unknown> = {}) {
    const { default: DesignEditor } = await import("@modules/design/components/design-editor")
    render(<DesignEditor product={editorProductFor("wide-leg-trousers")!} countryCode="pk" fontFamilies={{}} context={trousersContext(context) as never} />)
    await screen.findByText("done")
  }

  it("opens the trousers' own model and definition, on a texture of 4096, with no body", async () => {
    await mount()
    expect(loaded).toContain("/api/editor-assets/products/wide-leg-trousers.json")
    expect(shell.props!.textureSize).toBe(4096)
    expect(shell.props!.productName).toBe("Trousers")
    expect(shell.props!.product.model.url).toBe("/api/editor-assets/models/wide-leg-trousers.glb")
    expect(shell.props!.product.body).toBeUndefined()
  })

  it("gives the editor the trousers' noun and sizes, no minimum and no required list, and the trousers' wording", async () => {
    await mount()
    const list = shell.props!.teamList
    expect(list.noun).toEqual({ one: "trousers", many: "trousers" })
    expect(list.sizes.map((s: { code: string }) => s.code)).toEqual(["S", "M", "L", "XL"])
    expect(list.minimum).toBeNull()
    expect(list.listRequiredToContinue).toBe(false)
    expect(shell.props!.wording.help.team).toBe("Your team name is printed on the trousers, where you choose. Choose how it looks.")
    expect(shell.props!.wording.start.title).toBe("Let's design your trousers")
    // the pieces of the editor about players are hidden by the host's stylesheet
    expect(screen.getByTestId("design-editor")).toHaveAttribute("data-roster", "off")
  })

  it("has no \"Add to team order\" button: the editor's own \"Save and go back\" is the end", async () => {
    await mount()
    expect(screen.getByTestId("slots").textContent).not.toContain("primaryAction")
  })

  it("Done saves the design on the device and returns to the product page; no team order, no questions", async () => {
    await mount()
    fireEvent.click(screen.getByText("change"))
    fireEvent.click(screen.getByText("done"))
    await waitFor(() => expect(push).toHaveBeenCalledWith("/pk/products/wide-leg-trousers?design=saved"))
    expect(flush).toHaveBeenCalled()
    expect(hasSavedDesign("wide-leg-trousers")).toBe(true)
    expect(screen.queryByTestId("team-order-start")).toBeNull()
    expect(screen.queryByTestId("team-order-sign-in")).toBeNull()
  })

  it("the store menu has the design-only note and no \"Team orders\" link", async () => {
    await mount()
    fireEvent.click(screen.getByTestId("designer-menu-button"))
    expect(screen.getByTestId("designer-menu-panel").textContent).toContain("Your design is saved before you leave.")
    expect(screen.getByTestId("designer-menu-panel").textContent).not.toMatch(/team/i)
    expect(screen.queryByTestId("designer-menu-team-orders")).toBeNull()
  })

  it("the jersey's designer is unchanged: a team order, its Done button and no wording of ours", async () => {
    const { default: DesignEditor } = await import("@modules/design/components/design-editor")
    render(<DesignEditor product={editorProductFor("jersey")!} countryCode="pk" fontFamilies={{}} context={trousersContext({ teamOrders: undefined, productTitle: "Jersey", noun: { one: "jersey", many: "jerseys" } }) as never} />)
    await screen.findByText("done")
    expect(screen.getByTestId("slots").textContent).toContain("primaryAction")
    expect(shell.props!.textureSize).toBeUndefined()
    expect(shell.props!.wording).toBeUndefined()
    expect(shell.props!.teamList.listRequiredToContinue).toBe(true)
    expect(screen.getByTestId("design-editor")).not.toHaveAttribute("data-roster")
  })
})
