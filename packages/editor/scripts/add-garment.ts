// Adds a garment made in Style3D to the editor, from a short sheet and the Style3D export. One command:
//
//   npm run add:garment -- <handle> [--export <file>] [--fresh] [--pictures]      (run in packages/editor)
//
// Reads garments/<handle>/garment.json (the sheet; docs/contracts/garment-pipeline.md) and the export, then:
//   1. source record   samples/models/<handle>.source.json, worked out from the export (scripts/add-garment/) when there
//                      is none or with --fresh; kept as it is otherwise (it is where a person tunes the 3D details)
//   2. model and definition   scripts/process-stand-in-model.ts: samples/models/<handle>.glb, samples/products/<handle>.json
//   3. templates       samples/templates/<handle>/ ("Plain", and "Contrast" with more than one zone), when there are none or with --fresh
//   4. pictures        samples/pictures/<handle>.png and samples/pictures/products/<handle>-front.webp and -back.webp, when one
//                      is missing or with --fresh or --pictures: starts the demo on port 5186, renders, stops it
//   5. registry        samples/garments.json: this garment's entry
// A step that fails stops the command (exit code 1) and says which. Running it again changes only what its inputs changed.
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { PICTURE_GARMENTS } from "../demo/pictures-layout.js";
import { REGISTRY_ABOUT, formatRegistry, parseRegistry, pictureStem, upsertGarment, type Registry } from "../demo/registry.js";
import { USAGE, exportNamedBy, parseArgs, type Args } from "./add-garment/args.js";
import { recordFromExport } from "./add-garment/from-export.js";
import { registryEntry } from "./add-garment/registry.js";
import { validateSheet, type Sheet } from "./add-garment/sheet.js";

const editorRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(editorRoot, "../..");
const samples = resolve(editorRoot, "samples");
const DEMO_PORT = 5186;

const slashes = (p: string) => p.split(sep).join("/");
const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8")) as unknown;
const writeJson = (path: string, value: unknown) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

/** The main checkout's folder when this is a git worktree (where the git-ignored exports are kept), else null. */
function mainCheckout(): string | null {
  try {
    const common = execFileSync("git", ["rev-parse", "--git-common-dir"], { cwd: repoRoot, encoding: "utf8" }).trim();
    const root = dirname(resolve(repoRoot, common));
    return root === repoRoot ? null : root;
  } catch {
    return null;
  }
}

class StepError extends Error {}

/** Runs a node script (through tsx for .ts) and waits; a non-zero exit is an error. */
function runNode(args: string[], what: string): Promise<void> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, args, { cwd: editorRoot, stdio: "inherit" });
    child.on("error", fail);
    child.on("exit", (code) => (code === 0 ? done() : fail(new StepError(`${what} exited with code ${code}`))));
  });
}
const runTs = (script: string, args: string[], what: string) => runNode(["--import", "tsx", resolve(editorRoot, script), ...args], what);

/** Finds the export: --export, else the one .glb in the garment's folder, else the file the existing record names. */
function findExport(args: Args, folder: string): string {
  if (args.exportFile) {
    const file = resolve(process.cwd(), args.exportFile);
    if (!existsSync(file)) throw new StepError(`--export: no such file: ${file}`);
    return file;
  }
  const inFolder = readdirSync(folder).filter((f) => f.toLowerCase().endsWith(".glb"));
  if (inFolder.length === 1) return resolve(folder, inFolder[0]!);
  if (inFolder.length > 1) throw new StepError(`garments/${args.handle}/ holds ${inFolder.length} .glb files (${inFolder.join(", ")}): say which with --export <file>`);
  const recordPath = resolve(samples, `models/${args.handle}.source.json`);
  if (existsSync(recordPath)) {
    const url = (readJson(recordPath) as { source?: { url?: string } }).source?.url ?? "";
    const named = exportNamedBy(url);
    if (named) {
      for (const base of [repoRoot, mainCheckout()]) {
        if (base && existsSync(resolve(base, named))) return resolve(base, named);
      }
      throw new StepError(`the record's source.url names ${named}, which is not here: pass the file with --export <file>`);
    }
  }
  throw new StepError(`no export found: put the Style3D .glb in garments/${args.handle}/ or pass it with --export <file>`);
}

/** Where the record says the export came from: a path from the repository (or the main checkout) when it is inside one, else just the file name. */
function sourceUrl(file: string): string {
  for (const [base, note] of [[repoRoot, ""], [mainCheckout(), " in the main checkout (git-ignored)"]] as const) {
    if (!base) continue;
    const rel = slashes(relative(base, file));
    if (!rel.startsWith("..") && !/^[a-zA-Z]:/.test(rel)) return `${rel}${note}`;
  }
  return `${file.split(/[\\/]/).pop()} (a Style3D export outside the repository: pass it with --export)`;
}

async function startDemo(): Promise<ChildProcess> {
  const viteDir = dirname(createRequire(import.meta.url).resolve("vite/package.json"));
  const child = spawn(process.execPath, [resolve(viteDir, "bin/vite.js"), "--config", "vite.demo.config.ts", "--port", String(DEMO_PORT), "--strictPort"], { cwd: editorRoot, stdio: "ignore" });
  let exited = false;
  child.on("exit", () => (exited = true));
  console.log(`  demo started on port ${DEMO_PORT} (process ${child.pid})`);
  for (let i = 0; i < 240; i++) {
    if (exited) throw new StepError(`the demo did not start (is port ${DEMO_PORT} in use?)`);
    try {
      if ((await fetch(`http://localhost:${DEMO_PORT}/`)).ok) return child;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  child.kill();
  throw new StepError("the demo did not answer within a minute");
}

async function main() {
  let args: Args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`${(e as Error).message}\n${USAGE}`);
    process.exit(2);
  }
  const { handle } = args;
  const step = async (name: string, fn: () => void | Promise<void>) => {
    console.log(`\n== ${name}`);
    try {
      await fn();
    } catch (e) {
      console.error(`\nadd:garment stopped at the step "${name}":\n${e instanceof Error ? e.message : String(e)}`);
      process.exit(1);
    }
  };
  const folder = resolve(repoRoot, "garments", handle);
  let sheet!: Sheet;
  let exportFile!: string;
  let sha256 = "";

  await step("the sheet", () => {
    if (!existsSync(resolve(folder, "garment.json"))) throw new StepError(`no sheet: garments/${handle}/garment.json does not exist`);
    const palette = readJson(resolve(samples, "palettes/placeholder-palette.json")) as { colors: Array<{ id: string }> };
    const checked = validateSheet(readJson(resolve(folder, "garment.json")), handle, palette.colors.map((c) => c.id));
    if (!checked.ok) throw new StepError(`garments/${handle}/garment.json has mistakes:\n${checked.errors.map((e) => `  ${e}`).join("\n")}`);
    sheet = checked.sheet;
    console.log(`  ${sheet.name}, ${sheet.teamOrders ? "a team-order garment" : "not a team-order garment"}`);
  });

  await step("the export", () => {
    exportFile = findExport(args, folder);
    const bytes = readFileSync(exportFile);
    sha256 = createHash("sha256").update(bytes).digest("hex");
    console.log(`  ${exportFile} (${bytes.length} bytes)`);
  });

  const recordPath = resolve(samples, `models/${handle}.source.json`);
  await step("the source record", () => {
    if (existsSync(recordPath) && !args.fresh) {
      const kept = readJson(recordPath) as { source?: { sha256?: string } };
      if (kept.source?.sha256 !== sha256) {
        throw new StepError(
          `the export's SHA-256 (${sha256}) is not the one in ${relative(editorRoot, recordPath)} (${kept.source?.sha256}).\n` +
            "It is another file than the record was made for. Use --fresh to work a new record out from it (this replaces the record), or put the right export.",
        );
      }
      console.log(`  kept: samples/models/${handle}.source.json (the export is the one it was made for)`);
      return;
    }
    const palette = (readJson(resolve(samples, "palettes/placeholder-palette.json")) as { colors: Array<{ id: string; hex: string }> }).colors;
    const worked = recordFromExport(new Uint8Array(readFileSync(exportFile)), sheet, palette, { file: exportFile.split(/[\\/]/).pop()!, url: sourceUrl(exportFile) });
    mkdirSync(dirname(recordPath), { recursive: true });
    writeJson(recordPath, worked.record);
    console.log(`  written: samples/models/${handle}.source.json (placeholders: tune it by hand, the command keeps it)`);
    for (const n of worked.notes) console.log(`  - ${n}`);
  });

  await step("the model and the product definition", () => runTs("scripts/process-stand-in-model.ts", [exportFile, "--record", recordPath], "process-stand-in-model.ts"));

  await step("the templates", async () => {
    if (existsSync(resolve(samples, `templates/${handle}/index.json`)) && !args.fresh) {
      console.log(`  kept: samples/templates/${handle}/ (there are templates already)`);
      return;
    }
    await runTs("scripts/make-sample-templates.ts", [handle], "make-sample-templates.ts");
  });

  const registryPath = resolve(samples, "garments.json");
  let registry: Registry | null = null;
  await step("the registry file", () => {
    registry = existsSync(registryPath) ? parseRegistry(readJson(registryPath)) : null;
  });
  // The pictures' file-name stem: a set that exists already keeps its name (the trousers' "trousers-front.webp").
  const known = (registry as Registry | null)?.garments.find((g) => g.handle === handle);
  const stem = PICTURE_GARMENTS.find((g) => g.productId === handle)?.name ?? (known ? pictureStem(known) : handle);
  await step("the pictures", async () => {
    const files = [`pictures/${handle}.png`, `pictures/products/${stem}-front.webp`, `pictures/products/${stem}-back.webp`];
    const missing = files.filter((f) => !existsSync(resolve(samples, f)));
    // A garment with a hand-written picture entry gets no chooser picture of the command's making: its own is kept.
    const handWritten = PICTURE_GARMENTS.some((g) => g.productId === handle);
    if (missing.length === 0 && !args.fresh && !args.pictures) {
      console.log("  kept: the three pictures are there (--pictures makes them again)");
      return;
    }
    if (missing.length > 0) console.log(`  missing: ${missing.join(", ")}`);
    const demo = await startDemo();
    try {
      await runNode([resolve(editorRoot, "scripts/render-pictures.mjs"), "--url", `http://localhost:${DEMO_PORT}`, "--only", stem, "--garment", handle], "render-pictures.mjs");
    } finally {
      demo.kill();
      console.log(`  demo stopped (process ${demo.pid})`);
    }
    if (!handWritten && !existsSync(resolve(samples, `pictures/${handle}.png`))) throw new StepError(`the chooser picture samples/pictures/${handle}.png was not made`);
  });

  await step("the registry", () => {
    const product = readJson(resolve(samples, `products/${handle}.json`)) as { pieces: Array<{ width: number; uv: { width: number } }> };
    const next = upsertGarment(registry as Registry | null, registryEntry(sheet, product, stem));
    const text = formatRegistry({ ...next, about: REGISTRY_ABOUT });
    if (existsSync(registryPath) && readFileSync(registryPath, "utf8") === text) console.log("  samples/garments.json: unchanged");
    else {
      writeFileSync(registryPath, text);
      console.log(`  samples/garments.json: written (${next.garments.length} garment${next.garments.length === 1 ? "" : "s"})`);
    }
  });

  console.log(`\nDone: ${sheet.name} (${handle}) is in the editor. The store reads garments/${handle}/garment.json and samples/garments.json.`);
}

await main();
