/**
 * Writing a generated text file only when its text changed. A Windows checkout (Git's core.autocrlf) holds the
 * committed files with CRLF line endings; a script that writes the same text again with LF makes Git list the file
 * as modified though nothing changed. So line endings are left out of the comparison, and an unchanged file is left
 * alone.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const unixLines = (text: string): string => text.replace(/\r\n/g, "\n");

/** Whether two texts are the same but for their line endings. */
export function sameText(a: string, b: string): boolean {
  return unixLines(a) === unixLines(b);
}

/** Writes the text unless the file already holds it (line endings aside). Returns whether it wrote. */
export function writeTextIfChanged(path: string, text: string): boolean {
  if (existsSync(path) && sameText(readFileSync(path, "utf8"), text)) return false;
  writeFileSync(path, text);
  return true;
}
