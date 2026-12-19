// The editor's sentences that are about a shirt (or a team of players) where the garment is something else: the host
// replaces them through the editor's `wording` prop. Group by group; a group's own nested objects are replaced whole
// (the editor merges one level deep), so a nested one is built from the editor's own and changed.

import { EDITOR_WORDING, type TeamListNoun, type WordingOverrides } from "@fitmyoutfit/editor"

import { offersTeamOrders, type EditorProduct } from "./products"
import { teamNoun } from "./team-list-host"

/** The sentence under "Save and go back" and in the Done panel's team section: the design is on this device, and that is all. */
const SAVED_HERE = "Your design is saved on this device."

/**
 * A garment that is not for team orders (the wide leg trousers, or any registry garment with `teamOrders: false`): no
 * shirt, no players, no team order. Every sentence a customer can meet on it is replaced, built from the garment's
 * noun ("Let's design your trousers"); what cannot be replaced is hidden by the host's stylesheet (globals.css,
 * `data-roster="off"`): the Players tab, the player chip on the stage and the Done panel's team-list section.
 */
export const designOnlyWording = (noun: TeamListNoun): WordingOverrides => ({
  help: {
    team: `Your team name is printed on the ${noun.one}, where you choose. Choose how it looks.`,
    players: "Sizes and quantities are chosen in the store.",
    text: `Add a motto, a sponsor's name or a year. Choose where it goes on the ${noun.one}.`,
  },
  start: { title: `Let's design your ${noun.one}` },
  lettering: { sameOnEvery: "Printed where you choose." },
  selection: {
    tooBigToFit: `Make it smaller so it fits on the ${noun.one}.`,
    centre: "Centre it",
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

/**
 * The wording replacements for an editor product, or undefined when the editor's own sentences fit (a team-order
 * garment: the jersey, the T-shirt, or a registry garment with `teamOrders: true`). `teamOrders` is the designer's
 * own answer when it has one (the store product's `metadata.team_orders` can say no too); absent, the entry's.
 */
export function productWording(
  entry: Pick<EditorProduct, "teamOrders" | "noun" | "shortName">,
  teamOrders: boolean = offersTeamOrders(entry)
): WordingOverrides | undefined {
  return teamOrders ? undefined : designOnlyWording(entry.noun ?? teamNoun(entry.shortName))
}

/** Merges the host's own replacements over a product's. A group in both: the host's keys win. */
export function mergeOverrides(base: WordingOverrides | undefined, extra: WordingOverrides): WordingOverrides {
  const out: Record<string, object> = { ...(base as Record<string, object> | undefined) }
  for (const [group, values] of Object.entries(extra)) out[group] = { ...out[group], ...(values as object) }
  return out as WordingOverrides
}
