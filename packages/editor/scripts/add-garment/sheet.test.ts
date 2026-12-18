import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { nounOf, validateSheet } from "./sheet.js";

const PALETTE = ["placeholder-cream", "placeholder-navy", "placeholder-white"];
const good = () => ({
  handle: "test-shirt",
  name: "Test Shirt",
  shortName: "Shirt",
  description: "A shirt.",
  teamOrders: true,
  prices: { pkr: 1, gbp: 1, aed: 1, usd: 1 },
  skuPrefix: "SHIRT",
  colours: { main: "placeholder-cream", second: "placeholder-navy" },
  placeholder: true,
});
const errorsOf = (json: unknown, folder = "test-shirt") => {
  const r = validateSheet(json, folder, PALETTE);
  return r.ok ? [] : r.errors;
};

describe("the garment sheet", () => {
  it("accepts a complete sheet, and the trousers' own", () => {
    expect(errorsOf(good())).toEqual([]);
    const trousers = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../../garments/wide-leg-trousers/garment.json"), "utf8")) as unknown;
    expect(validateSheet(trousers, "wide-leg-trousers", ["placeholder-cream", "placeholder-navy"]).ok).toBe(true);
  });

  it("names the field of every mistake", () => {
    const { name, ...withoutName } = good();
    void name;
    expect(errorsOf(withoutName)).toEqual(["name: missing"]);
    expect(errorsOf({ ...good(), handle: "Test_Shirt" })[0]).toMatch(/^handle: .*lower-case/);
    expect(errorsOf({ ...good(), colours: { main: "placeholder-cream", second: "nope" } })[0]).toMatch(/^colours\.second: "nope" is not a colour of the palette/);
    expect(errorsOf(good(), "other-folder")[0]).toMatch(/^handle: .*must equal the folder's name "other-folder"/);
    expect(errorsOf({ ...good(), prices: { pkr: 1, gbp: 0, aed: 1 } })).toEqual(["prices.gbp: must be a number above 0, in whole currency units", "prices.usd: missing"]);
    expect(errorsOf({ ...good(), skuPrefix: "shirt" })[0]).toMatch(/^skuPrefix:/);
    expect(errorsOf({ ...good(), teamOrders: "yes" })[0]).toMatch(/^teamOrders:/);
    expect(errorsOf({ ...good(), sizes: ["S", "S"] })[0]).toMatch(/^sizes:/);
    expect(errorsOf({ ...good(), colour: {} })[0]).toMatch(/^colour: unknown field/);
    expect(errorsOf([])).toEqual(["the sheet must be a JSON object"]);
  });

  it("reports every mistake at once", () => {
    expect(errorsOf({}, "x").length).toBeGreaterThanOrEqual(8);
  });

  it("makes the noun from the short name when the sheet has none", () => {
    expect(nounOf({ shortName: "Shirt" })).toEqual({ one: "shirt", many: "shirts" });
    expect(nounOf({ shortName: "Trousers", noun: { one: "trousers", many: "trousers" } })).toEqual({ one: "trousers", many: "trousers" });
  });
});
