/** The export's bytes to a source record: reading, geometry and the rules, in one call. No file access. */
import { createHash } from "node:crypto";
import { readExport } from "./export-glb.js";
import { analysePieces } from "./geometry.js";
import { buildRecord, type PaletteColour, type WorkedOut } from "./record.js";
import { RULES } from "./rules.js";
import type { Sheet } from "./sheet.js";

export function recordFromExport(bytes: Uint8Array, sheet: Sheet, palette: readonly PaletteColour[], where: { file: string; url: string }): WorkedOut {
  const read = readExport(bytes);
  const pieces = analysePieces(read.meshes, { uv: read.uv, scaleTolerance: RULES.scaleTolerance });
  return buildRecord({
    sheet,
    palette,
    source: { file: where.file, url: where.url, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), generator: read.generator },
    meshNames: read.meshes.map((m) => m.name),
    pieces,
    uv: read.uv,
    triangles: read.triangles,
  });
}
