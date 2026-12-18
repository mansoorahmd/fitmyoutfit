import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { registryEntry } from "./registry.js";
import type { Sheet } from "./sheet.js";

const root = resolve(import.meta.dirname, "../..");
const read = (path: string) => JSON.parse(readFileSync(resolve(root, path), "utf8")) as never;

describe("a registry entry", () => {
  it("is the trousers' entry of the contract, exactly, from their sheet and product definition", () => {
    const sheet = JSON.parse(readFileSync(resolve(root, "../../garments/wide-leg-trousers/garment.json"), "utf8")) as Sheet;
    expect(registryEntry(sheet, read("samples/products/wide-leg-trousers.json"), "trousers")).toEqual({
      handle: "wide-leg-trousers",
      definition: "wide-leg-trousers",
      modelFile: "wide-leg-trousers.glb",
      name: "Wide Leg Trousers",
      shortName: "Trousers",
      noun: { one: "trousers", many: "trousers" },
      teamOrders: false,
      textureSize: 4096,
      picture: "pictures/wide-leg-trousers.png",
      productPictures: ["trousers-front.webp", "trousers-back.webp"],
    });
  });

  it("has no texture size for a garment as dense as a jersey, and makes the noun from the short name", () => {
    const sheet = { handle: "club-polo", name: "Club Polo", shortName: "Polo", teamOrders: true } as Sheet;
    const entry = registryEntry(sheet, read("samples/products/match-jersey-vneck.json"), "club-polo");
    expect(entry.textureSize).toBeUndefined();
    expect("textureSize" in entry).toBe(false);
    expect(entry.noun).toEqual({ one: "polo", many: "polos" });
    expect(entry.productPictures).toEqual(["club-polo-front.webp", "club-polo-back.webp"]);
  });
});
