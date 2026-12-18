import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { validateFontCatalog } from "../src/design/font-catalog.js";
import { validateProductDefinition } from "../src/design/validate.js";
import { genericTemplates } from "./generic-templates.js";

const root = resolve(import.meta.dirname, "..");
const read = (path: string) => JSON.parse(readFileSync(resolve(root, path), "utf8")) as unknown;
const fonts = (() => {
  const r = validateFontCatalog(read("samples/fonts/placeholder-fonts.json"));
  if (!r.ok) throw new Error("fonts");
  return r.value;
})();
const product = (id: string) => {
  const r = validateProductDefinition(read(`samples/products/${id}.json`));
  if (!r.ok) throw new Error(r.errors.map((e) => e.message).join());
  return r.value;
};

describe("the generic templates", () => {
  it("make the trousers' two templates, as committed (only the contrast's name is shorter)", () => {
    const made = genericTemplates(product("wide-leg-trousers"), fonts);
    expect(made.map((t) => t.id)).toEqual(["plain", "contrast"]);
    const committed = ["plain", "contrast"].map((id) => read(`samples/templates/wide-leg-trousers/${id}.json`) as { name: string });
    expect(made[0]).toEqual(committed[0]);
    expect({ ...made[1]!, name: committed[1]!.name }).toEqual(committed[1]);
    expect(made[1]!.name).toBe("Contrast");
  });

  it("put a player's name and number where the product has places for them, and contrast the trims of a jersey", () => {
    const made = genericTemplates(product("match-jersey-vneck"), fonts);
    const contrast = made.find((t) => t.id === "contrast")!;
    expect(contrast.zones.body_front).toEqual({ team: "main" });
    expect(contrast.zones.cuffs).toEqual({ team: "second" });
    expect(made[0]!.slots.map((s) => [s.role, s.preset])).toEqual([
      ["team-name", "chest-centre"],
      ["player-name", "back-name"],
      ["player-number", "back-number"],
    ]);
  });
});
