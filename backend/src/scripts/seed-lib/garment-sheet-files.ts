/**
 * Reads the garment sheets (`garments/<handle>/garment.json`) and the editor's registry
 * (`packages/editor/samples/garments.json`) from the repository, and adds those garments to the
 * hand-written seed data (garment-sheets.ts decides what goes in). Only reads.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { seedData as handWritten } from "../seed-data"
import type { SeedData } from "../seed-data/types"
import {
  addSheetGarments,
  REGISTRY_PATH,
  type RegistryInput,
  type SheetGarmentsResult,
  type SheetInput,
} from "./garment-sheets"

const SHEET_FILE = "garment.json"

/**
 * Where the repository's root may be, from the directory the backend runs in: `backend/`
 * (development, tests, `medusa exec`) or `backend/.medusa/server/` (after `medusa build`).
 */
export function repositoryRoots(cwd: string = process.cwd()): string[] {
  return [path.resolve(cwd, ".."), path.resolve(cwd, "..", "..", "..")]
}

const isDirectory = (where: string) => {
  try {
    return statSync(where).isDirectory()
  } catch {
    return false
  }
}

/** The first of `roots` with a `garments` folder, or null. */
export function findRepositoryRoot(roots: readonly string[] = repositoryRoots()): string | null {
  return roots.find((root) => isDirectory(path.join(root, "garments"))) ?? null
}

function readJson(file: string): { value: unknown } | { error: string } {
  let text: string
  try {
    text = readFileSync(file, "utf8")
  } catch (error) {
    return { error: `cannot be read (${error instanceof Error ? error.message : String(error)})` }
  }
  try {
    return { value: JSON.parse(text) as unknown }
  } catch (error) {
    return { error: `is not valid JSON (${error instanceof Error ? error.message : String(error)})` }
  }
}

/** Every folder under `garments/`, with its parsed sheet or why it could not be read. */
export function readSheetInputs(root: string): SheetInput[] {
  const garments = path.join(root, "garments")
  return readdirSync(garments, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort()
    .map((folder) => {
      const file = path.join(garments, folder, SHEET_FILE)
      if (!existsSync(file)) {
        return { folder, error: `${SHEET_FILE} is missing` }
      }
      const read = readJson(file)
      return "error" in read ? { folder, error: read.error } : { folder, sheet: read.value }
    })
}

/** The registry, parsed, or why it could not be read. */
export function readRegistryInput(root: string): RegistryInput {
  const file = path.join(root, ...REGISTRY_PATH.split("/"))
  if (!existsSync(file)) {
    return { error: `${REGISTRY_PATH} is missing` }
  }
  const read = readJson(file)
  return "error" in read ? { error: `${REGISTRY_PATH} ${read.error}` } : { registry: read.value }
}

export type LoadSeedDataOptions = {
  /** The hand-written seed data to add to (default: seed-data/). */
  base?: SeedData
  /** The repository's root (tests set it); by default found next to the backend. */
  repositoryRoot?: string
}

/**
 * The seed data: the hand-written entries plus every garment from its sheet. A garment that
 * cannot be added is in `skipped`, with its problems. When the `garments` folder cannot be found
 * (a backend deployed without the repository), no garment is added and that is the one problem.
 */
export function loadSeedData(options: LoadSeedDataOptions = {}): SheetGarmentsResult {
  const base = options.base ?? handWritten
  const roots = options.repositoryRoot ? [options.repositoryRoot] : repositoryRoots()
  const root = findRepositoryRoot(roots)
  if (!root) {
    return {
      seedData: base,
      garments: [],
      skipped: [
        {
          handle: "garments/",
          problems: [
            `the garments folder was not found (looked in ${roots.join(" and ")}), so no garment was added from its sheet`,
          ],
        },
      ],
    }
  }
  return addSheetGarments(base, readSheetInputs(root), readRegistryInput(root))
}
