import type { ExecArgs } from "@medusajs/framework/types"
import { describeSkipped } from "./seed-lib/garment-sheets"
import { seedStore } from "./seed-lib/seed-store"

/**
 * Entry point for `npm run seed` (`medusa exec ./src/scripts/seed.ts`).
 * Safe to run more than once: it only creates what is missing.
 * Prints one machine-readable line with the publishable key, which the root setup script
 * copies into storefront/.env.local.
 * The garments made in Style3D come from their sheets, `garments/<handle>/garment.json`. A garment
 * whose sheet has a mistake, or that has no entry in the editor's registry, is not seeded; the rest
 * of the store is, and the script then fails (non-zero exit) naming the garment and the field.
 */
export default async function seed({ container }: ExecArgs) {
  const result = await seedStore(container, {
    adminEmail: process.env.MEDUSA_ADMIN_EMAIL,
    adminPassword: process.env.MEDUSA_ADMIN_PASSWORD,
    // The dev admin user is created only in development and test (see node-env.ts).
    nodeEnv: process.env.NODE_ENV,
  })
  console.log(`FITMYOUTFIT_PUBLISHABLE_KEY=${result.publishableKey}`)
  if (result.skippedGarments.length > 0) {
    throw new Error(
      `${result.skippedGarments.length} garment(s) not seeded, the rest of the store is:\n- ` +
        describeSkipped(result.skippedGarments).join("\n- ")
    )
  }
}
