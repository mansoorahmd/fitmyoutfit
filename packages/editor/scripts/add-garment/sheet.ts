/**
 * The garment sheet, `garments/<handle>/garment.json` (docs/contracts/garment-pipeline.md): store facts only.
 * `validateSheet` checks one and says, for every mistake, which field it is in.
 */

export interface Sheet {
  handle: string;
  name: string;
  shortName: string;
  noun?: { one: string; many: string };
  description: string;
  teamOrders: boolean;
  sizes?: string[];
  prices: { pkr: number; gbp: number; aed: number; usd: number };
  skuPrefix: string;
  colours: { main: string; second: string };
  sizeChart?: Record<string, unknown>;
  placeholder: boolean;
}

export type SheetResult = { ok: true; sheet: Sheet } | { ok: false; errors: string[] };

const FIELDS = ["handle", "name", "shortName", "noun", "description", "teamOrders", "sizes", "prices", "skuPrefix", "colours", "sizeChart", "placeholder"];
const CURRENCIES = ["pkr", "gbp", "aed", "usd"] as const;
export const HANDLE_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

/**
 * @param folder the name of the sheet's folder: the handle must equal it.
 * @param paletteIds the colour ids the palette has: a team colour must be one of them.
 */
export function validateSheet(json: unknown, folder: string, paletteIds: readonly string[]): SheetResult {
  const errors: string[] = [];
  if (!isObject(json)) return { ok: false, errors: ["the sheet must be a JSON object"] };
  for (const key of Object.keys(json)) if (!FIELDS.includes(key)) errors.push(`${key}: unknown field (the fields are ${FIELDS.join(", ")})`);

  const text = (field: string) => {
    if (json[field] === undefined) errors.push(`${field}: missing`);
    else if (!isText(json[field])) errors.push(`${field}: must be a non-empty text`);
  };
  if (json.handle === undefined) errors.push("handle: missing");
  else if (typeof json.handle !== "string" || !HANDLE_PATTERN.test(json.handle)) errors.push(`handle: "${String(json.handle)}" must be lower-case letters, digits and single hyphens ("wide-leg-trousers")`);
  else if (json.handle !== folder) errors.push(`handle: "${json.handle}" must equal the folder's name "${folder}"`);
  text("name");
  text("shortName");
  text("description");

  if (json.noun !== undefined) {
    if (!isObject(json.noun) || !isText(json.noun.one) || !isText(json.noun.many)) errors.push('noun: must be { "one": "...", "many": "..." }');
  }
  if (json.teamOrders === undefined) errors.push("teamOrders: missing (true or false)");
  else if (typeof json.teamOrders !== "boolean") errors.push("teamOrders: must be true or false");
  if (json.placeholder === undefined) errors.push("placeholder: missing (true or false)");
  else if (typeof json.placeholder !== "boolean") errors.push("placeholder: must be true or false");

  if (json.sizes !== undefined) {
    if (!Array.isArray(json.sizes) || json.sizes.length === 0 || !json.sizes.every(isText)) errors.push("sizes: must be a list of size names, or left out");
    else if (new Set(json.sizes as string[]).size !== json.sizes.length) errors.push("sizes: a size is listed twice");
  }

  if (json.prices === undefined) errors.push("prices: missing");
  else if (!isObject(json.prices)) errors.push('prices: must be { "pkr": n, "gbp": n, "aed": n, "usd": n }');
  else {
    for (const c of CURRENCIES) {
      const v = json.prices[c];
      if (v === undefined) errors.push(`prices.${c}: missing`);
      else if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) errors.push(`prices.${c}: must be a number above 0, in whole currency units`);
    }
    for (const key of Object.keys(json.prices)) if (!(CURRENCIES as readonly string[]).includes(key)) errors.push(`prices.${key}: unknown currency (${CURRENCIES.join(", ")})`);
  }

  if (json.skuPrefix === undefined) errors.push("skuPrefix: missing");
  else if (typeof json.skuPrefix !== "string" || !/^[A-Z0-9]+$/.test(json.skuPrefix)) errors.push(`skuPrefix: "${String(json.skuPrefix)}" must be upper-case letters and digits ("TROUSERS")`);

  if (json.colours === undefined) errors.push("colours: missing");
  else if (!isObject(json.colours)) errors.push('colours: must be { "main": "<palette colour id>", "second": "<palette colour id>" }');
  else {
    for (const role of ["main", "second"]) {
      const v = json.colours[role];
      if (v === undefined) errors.push(`colours.${role}: missing`);
      else if (typeof v !== "string" || !paletteIds.includes(v)) errors.push(`colours.${role}: "${String(v)}" is not a colour of the palette (for example ${paletteIds.slice(0, 3).join(", ")})`);
    }
    for (const key of Object.keys(json.colours)) if (key !== "main" && key !== "second") errors.push(`colours.${key}: unknown role (main, second)`);
  }

  if (json.sizeChart !== undefined && !isObject(json.sizeChart)) errors.push("sizeChart: must be a size chart object, or left out");

  return errors.length > 0 ? { ok: false, errors } : { ok: true, sheet: json as unknown as Sheet };
}

/** The noun used in sentences: the sheet's, else the short name in lower case, and its plural with an "s". */
export function nounOf(sheet: Pick<Sheet, "shortName" | "noun">): { one: string; many: string } {
  if (sheet.noun) return sheet.noun;
  const one = sheet.shortName.trim().toLowerCase();
  return { one, many: `${one}s` };
}
