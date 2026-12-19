import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sameText, writeTextIfChanged } from "./write-text.js";

const CR = String.fromCharCode(13);
const LF = String.fromCharCode(10);

describe("writing a generated text file only when it changed", () => {
  let dir = "";
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "write-text-"));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("calls two texts the same when only their line endings differ", () => {
    expect(sameText(`a${CR}${LF}b${CR}${LF}`, `a${LF}b${LF}`)).toBe(true);
    expect(sameText(`a${LF}b${LF}`, `a${LF}c${LF}`)).toBe(false);
  });

  it("leaves a file alone that holds the same text with Windows line endings", () => {
    const path = join(dir, "x.json");
    const windows = `{${CR}${LF}  "a": 1${CR}${LF}}${CR}${LF}`;
    writeFileSync(path, windows);
    expect(writeTextIfChanged(path, `{${LF}  "a": 1${LF}}${LF}`)).toBe(false);
    expect(readFileSync(path, "utf8")).toBe(windows);
  });

  it("writes a new file, and a file whose text changed", () => {
    const path = join(dir, "y.json");
    expect(writeTextIfChanged(path, `one${LF}`)).toBe(true);
    expect(writeTextIfChanged(path, `two${LF}`)).toBe(true);
    expect(readFileSync(path, "utf8")).toBe(`two${LF}`);
  });
});
