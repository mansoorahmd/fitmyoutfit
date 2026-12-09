import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { chooseProduct, DEMO_PRODUCTS } from "./products";

const root = resolve(import.meta.dirname, "..");

describe("the demo's products", () => {
  it("opens on our match jersey (G3), and keeps the stand-in jersey, the T-shirt and the placeholder reachable by address", () => {
    expect(chooseProduct("").id).toBe("match-jersey-vneck");
    expect(chooseProduct("?product=stand-in-jersey").id).toBe("stand-in-jersey");
    expect(chooseProduct("?product=stand-in-tshirt").id).toBe("stand-in-tshirt");
    expect(chooseProduct("?product=placeholder-jersey").id).toBe("placeholder-jersey");
    expect(chooseProduct("?product=nothing-like-it").id).toBe("match-jersey-vneck");
  });

  it("shows our wide leg trousers (T1) as a fourth garment of the chooser, by address too, with their own name, plural and picture", () => {
    expect(chooseProduct("?product=wide-leg-trousers").id).toBe("wide-leg-trousers");
    const trousers = DEMO_PRODUCTS.find((p) => p.id === "wide-leg-trousers")!;
    expect(trousers.shortName).toBe("Trousers");
    expect(trousers.chooserName).toBe("Wide leg trousers");
    expect(trousers.plural).toBe("trousers");
    expect(trousers.credit).toBeNull();
    // The chooser thumbnail: a 162 x 162 PNG, like the match jerseys' (the PNG header holds the size).
    const png = readFileSync(resolve(root, "samples/pictures/wide-leg-trousers.png"));
    expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([162, 162]);
    // The store's product pictures: 1200 x 1200 WebP, at most 200 KB each (G5's size and limit).
    for (const name of ["trousers-front", "trousers-back"]) {
      const webp = readFileSync(resolve(root, `samples/pictures/products/${name}.webp`));
      expect(webp.subarray(0, 4).toString("latin1")).toBe("RIFF");
      expect(webp.subarray(8, 12).toString("latin1")).toBe("WEBP");
      expect(webp.length).toBeLessThanOrEqual(200 * 1024);
    }
  });

  it("names only products whose definition and model are in samples/", () => {
    for (const p of DEMO_PRODUCTS) {
      const product = JSON.parse(readFileSync(resolve(root, `samples/products/${p.id}.json`), "utf8")) as { id: string; model: { url: string } };
      expect(product.id).toBe(p.id);
      expect(existsSync(resolve(root, `samples${product.model.url}`)), product.model.url).toBe(true);
    }
  });

  it("credits each downloaded model as its licence notice says", () => {
    for (const p of DEMO_PRODUCTS) {
      const notice = resolve(root, `samples/models/${p.id}.LICENSE.txt`);
      if (!p.credit) {
        expect(existsSync(notice), `${p.id} is ours and needs no notice`).toBe(false);
        continue;
      }
      const text = readFileSync(notice, "utf8");
      expect(text).toContain(p.credit.title);
      expect(text).toContain(p.credit.author);
      expect(text).toContain(p.credit.sourceUrl.replace(/\/$/, ""));
      expect(p.credit.changed).toBe(true);
    }
    expect(DEMO_PRODUCTS.find((p) => p.id === "stand-in-jersey")!.credit!.licence).toBe("CC BY 4.0");
    // Our own garment carries no credit line: the stand-in's shows only with the stand-in.
    expect(DEMO_PRODUCTS.find((p) => p.id === "match-jersey-vneck")!.credit).toBeNull();
  });

  it("has print positions for the jersey's front, back and sleeves, now as placement presets in the generated product", () => {
    const jersey = JSON.parse(readFileSync(resolve(root, "samples/products/stand-in-jersey.json"), "utf8")) as {
      placements: Array<{ id: string; pieceId: string; centre: { x: number; y: number } }>;
    };
    const at = (id: string) => jersey.placements.find((p) => p.id === id)!;
    expect(at("back-name").centre.y).toBeLessThan(at("back-number").centre.y); // name above the number
    expect(at("left-chest").centre.x).toBeGreaterThan(at("chest-centre").centre.x); // badge on the wearer's left chest
    expect(at("sleeve-left").pieceId).toBe("sleeve_left");
    expect(at("sleeve-right").pieceId).toBe("sleeve_right");
    expect(existsSync(resolve(root, "demo/placements.ts"))).toBe(false); // the positions live in the product data only
  });
});
