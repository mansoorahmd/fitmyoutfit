/**
 * Pieces' names, from the export's mesh names: tidy ids ("front_L_front" becomes "front_left") and a colour zone
 * each, from the table in rules.ts. Plain functions: names in, names out.
 */
import { BODY_ZONE, ID_WORDS, SURFACE_SUFFIX, ZONE_RULES } from "./rules.js";

/** The whole words of a name: split on anything that is not a letter or a digit, and between a lower-case letter and an upper-case one. */
export function wordsOf(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => w.length > 0)
    .map((w) => w.toLowerCase());
}

/**
 * A tidy id for each mesh name, in the same order: lower-case words joined with "_", the surface suffix dropped from
 * the names that have it when more than half of them do (Style3D adds it to every cloth piece, and not to trims such as
 * eyelets: "front_front" is the front, not a piece called "front front"), abbreviations written out (L, R) and
 * synonyms replaced (ID_WORDS). Two names that come out the same get "_2", "_3" and so on.
 */
export function tidyIds(meshNames: readonly string[]): string[] {
  const suffix = SURFACE_SUFFIX.replace(/^_/, "");
  const lists = meshNames.map(wordsOf);
  const hasSuffix = (w: readonly string[]): boolean => w.length > 1 && w[w.length - 1] === suffix;
  const dropSuffix = lists.filter(hasSuffix).length * 2 > lists.length;
  const seen = new Map<string, number>();
  return lists.map((words, index) => {
    const kept = (dropSuffix && hasSuffix(words) ? words.slice(0, -1) : words).map((w) => ID_WORDS[w] ?? w);
    let id = kept.join("_");
    if (id.length === 0 || !/^[a-z0-9]/.test(id)) id = `piece_${index + 1}`;
    id = id.slice(0, 60);
    const count = (seen.get(id) ?? 0) + 1;
    seen.set(id, count);
    return count === 1 ? id : `${id}_${count}`;
  });
}

/** The colour zone of a piece, from its tidy id; the body when no rule names it. */
export function zoneOf(pieceId: string): { zone: string; name: string } {
  const words = new Set(wordsOf(pieceId));
  for (const rule of ZONE_RULES) if (rule.words.some((w) => words.has(w))) return { zone: rule.zone, name: rule.name };
  return { ...BODY_ZONE };
}

/** A readable name for a piece: "waistband_front" is "Waistband front". */
export function pieceName(pieceId: string): string {
  const text = wordsOf(pieceId).join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
