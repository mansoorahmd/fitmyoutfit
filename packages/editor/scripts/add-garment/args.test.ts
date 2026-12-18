import { describe, expect, it } from "vitest";
import { exportNamedBy, parseArgs } from "./args.js";

describe("the command line", () => {
  it("reads a handle and the options", () => {
    expect(parseArgs(["wide-leg-trousers"])).toEqual({ handle: "wide-leg-trousers", exportFile: null, fresh: false, pictures: false });
    expect(parseArgs(["a", "--export", "x/y.glb", "--fresh", "--pictures"])).toEqual({ handle: "a", exportFile: "x/y.glb", fresh: true, pictures: true });
    expect(parseArgs(["--fresh", "a"]).handle).toBe("a");
  });
  it("refuses a missing or bad handle, an unknown option and two garments", () => {
    expect(() => parseArgs([])).toThrow(/no garment named/);
    expect(() => parseArgs(["../up"])).toThrow(/^handle:/);
    expect(() => parseArgs(["a", "--nope"])).toThrow(/unknown option --nope/);
    expect(() => parseArgs(["a", "b"])).toThrow(/one garment at a time/);
    expect(() => parseArgs(["a", "--export"])).toThrow(/--export needs a file/);
  });
  it("finds the export a record names", () => {
    expect(exportNamedBy("build/style3d-preview/wide-leg-pants/web-export/trousers.glb in the main checkout (git-ignored; made by the founder)")).toBe("build/style3d-preview/wide-leg-pants/web-export/trousers.glb");
    expect(exportNamedBy("C:/a b/x.glb")).toBe("C:/a b/x.glb");
    expect(exportNamedBy("https://example.com/model")).toBeNull();
  });
});
