/** The command line of `npm run add:garment -- <handle> [--export <file>] [--fresh] [--pictures]`. */
import { HANDLE_PATTERN } from "./sheet.js";

export interface Args {
  handle: string;
  exportFile: string | null;
  /** Work the source record out again, and make the templates and the pictures again, over what is there. */
  fresh: boolean;
  /** Make the pictures again (they are otherwise made only when one is missing). */
  pictures: boolean;
}

export const USAGE = "Usage: npm run add:garment -- <handle> [--export <file>] [--fresh] [--pictures]";

/** Reads the arguments; throws an Error with a plain sentence for a wrong one. */
export function parseArgs(argv: readonly string[]): Args {
  let handle: string | null = null;
  let exportFile: string | null = null;
  let fresh = false;
  let pictures = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--fresh") fresh = true;
    else if (a === "--pictures") pictures = true;
    else if (a === "--export") {
      const value = argv[++i];
      if (!value || value.startsWith("--")) throw new Error("--export needs a file: --export <path to the .glb>");
      exportFile = value;
    } else if (a.startsWith("--")) throw new Error(`unknown option ${a}`);
    else if (handle !== null) throw new Error(`one garment at a time: "${handle}" and "${a}" were both given`);
    else handle = a;
  }
  if (handle === null) throw new Error("no garment named");
  if (!HANDLE_PATTERN.test(handle)) throw new Error(`handle: "${handle}" must be lower-case letters, digits and single hyphens ("wide-leg-trousers")`);
  return { handle, exportFile, fresh, pictures };
}

/** The file a record's `source.url` names: its text up to the first ".glb" ("build/x/trousers.glb in the main checkout (...)"). */
export function exportNamedBy(url: string): string | null {
  const match = /^(.+?\.glb)(?=$|[\s(,;])/i.exec(url.trim());
  return match ? match[1]! : null;
}
