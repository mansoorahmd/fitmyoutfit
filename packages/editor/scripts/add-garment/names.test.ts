import { describe, expect, it } from "vitest";
import { pieceName, tidyIds, wordsOf, zoneOf } from "./names.js";

describe("tidy ids", () => {
  it("drops the surface suffix when every name has it, writes out L and R, and calls a belt a waistband", () => {
    expect(tidyIds(["front_L_front", "front_R_front", "back_L_front", "belt_front_front", "belt_back_front", "cuff_L_front", "side_R_front"])).toEqual([
      "front_left",
      "front_right",
      "back_left",
      "waistband_front",
      "waistband_back",
      "cuff_left",
      "side_right",
    ]);
  });

  it("keeps the names as they are when no more than half have the suffix", () => {
    expect(tidyIds(["Front", "Back_front"])).toEqual(["front", "back_front"]);
  });

  it("drops the suffix from the cloth pieces when a few trims lack it (a hoodie's eyelets)", () => {
    expect(tidyIds(["eyelet_L", "eyelet_R", "back_front", "front_front", "hood_side_L_front", "sleeve_R_front", "waistband_front"])).toEqual([
      "eyelet_left",
      "eyelet_right",
      "back",
      "front",
      "hood_side_left",
      "sleeve_right",
      "waistband",
    ]);
  });

  it("separates names that come out the same, and never returns an empty or invalid id", () => {
    expect(tidyIds(["pocket_front", "Pocket_front"])).toEqual(["pocket", "pocket_2"]);
    expect(tidyIds(["!!", "??"])).toEqual(["piece_1", "piece_2"]);
  });

  it("splits camel case into words", () => {
    expect(wordsOf("sleeveLeftBack")).toEqual(["sleeve", "left", "back"]);
  });
});

describe("zones", () => {
  it("finds the zone from whole words, and calls anything unknown the body", () => {
    expect(zoneOf("waistband_front").zone).toBe("waistband");
    expect(zoneOf("cuff_left").zone).toBe("cuffs");
    expect(zoneOf("sleeve_right").zone).toBe("sleeves");
    expect(zoneOf("hood_side_left").zone).toBe("hood");
    expect(zoneOf("front_left").zone).toBe("body");
    expect(zoneOf("side_right")).toEqual({ zone: "body", name: "Body" });
    expect(zoneOf("cuffless_front").zone).toBe("body");
  });

  it("names a piece readably", () => {
    expect(pieceName("waistband_front")).toBe("Waistband front");
  });
});
