/**
 * Which products can be the product of a team order. Plain TypeScript, no Medusa imports.
 *
 * A team order is a team list of player names, numbers and sizes. A product that carries no
 * player name and no number (the wide leg trousers) is not made for a team: the seed marks it
 * with `metadata.team_orders: false` (seed-data/products.ts), and the team-order route refuses it
 * (400 `product_not_for_team_orders`). Every other product, the T-shirt and the jacket included,
 * is allowed, as before: nothing tells the jersey apart from them.
 */

/** True unless the product's metadata says `team_orders: false` (exactly the boolean false). */
export function allowsTeamOrders(metadata: Record<string, unknown> | null | undefined): boolean {
  return metadata?.team_orders !== false
}
