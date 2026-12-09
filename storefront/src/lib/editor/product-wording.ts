// The editor's sentences that are about a shirt (or a team of players) where the garment is something else: the host
// replaces them through the editor's `wording` prop. Group by group; a group's own nested objects are replaced whole
// (the editor merges one level deep), so a nested one is built from the editor's own and changed.

import { EDITOR_WORDING, type WordingOverrides } from "@fitmyoutfit/editor"

import type { EditorProduct } from "./products"

/** The sentence under "Save and go back" and in the Done panel's team section: the design is on this device, and that is all. */
const SAVED_HERE = "Your design is saved on this device."

/**
 * The wide leg trousers: no shirt, no jersey, no players, no team order. Every sentence a customer can meet on them is
 * replaced; what cannot be replaced is hidden by the host's stylesheet (globals.css, `data-roster="off"`) and listed in
 * the report: the Players tab, the player chip on the stage and the Done panel's team-list section.
 */
export const trousersWording = (): WordingOverrides => ({
  help: {
    team: "Your team name is printed on the thigh. Choose where it goes and how it looks.",
    players: "Sizes and quantities are chosen in the store.",
    text: "Add a motto, a sponsor's name or a year. Choose which thigh it goes on.",
  },
  start: { title: "Let's design your trousers" },
  lettering: { sameOnEvery: "Printed on the thigh you choose." },
  selection: {
    tooBigToFit: "Make it smaller so it fits on the trousers.",
    centre: "Centre on the thigh",
    kitEmpty: "Nothing added yet. Add your team name, a logo or some text.",
  },
  garment: {
    body: "Your colours and logos come with you. Items come too where they fit.",
    noticeOther: "Now designing the {name}. Your colours came with you.",
  },
  done: { teamOrdersSoon: SAVED_HERE },
  teamList: {
    doneSection: { ...EDITOR_WORDING.teamList.doneSection, title: "Sizes", none: "Sizes are chosen in the store", note: SAVED_HERE, noteEmpty: SAVED_HERE },
  } as WordingOverrides["teamList"],
})

/** The wording replacements for an editor product, or undefined when its sentences fit. */
export function productWording(entry: Pick<EditorProduct, "handle">): WordingOverrides | undefined {
  return entry.handle === "wide-leg-trousers" ? trousersWording() : undefined
}

/** Merges the host's own replacements over a product's. A group in both: the host's keys win. */
export function mergeOverrides(base: WordingOverrides | undefined, extra: WordingOverrides): WordingOverrides {
  const out: Record<string, object> = { ...(base as Record<string, object> | undefined) }
  for (const [group, values] of Object.entries(extra)) out[group] = { ...out[group], ...(values as object) }
  return out as WordingOverrides
}
