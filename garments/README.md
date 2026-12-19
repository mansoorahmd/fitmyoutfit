# Garments

One folder per garment made in Style3D: `garments/<handle>/` with the Style3D export (a `.glb`, not committed) and the sheet `garment.json`.

The sheet's fields, how to export from Style3D and what the command makes are in [docs/contracts/garment-pipeline.md](../docs/contracts/garment-pipeline.md).

To add or update a garment, at the repository's root:

```
npm run add-garment -- <handle> [--export <file>] [--fresh] [--pictures] [--no-seed]
```

It runs the editor's `npm run add:garment` in `packages/editor` with the same arguments (the 3D model, templates, pictures and the registry `packages/editor/samples/garments.json`), then the backend's `npm run seed` (the store product: name, description, sizes, prices, SKUs, team orders or not, size chart and pictures), with the database in `backend/.env`. `--no-seed` skips the seed. A step that fails stops the command and says which. Commit the files it changed.

The seed reads every sheet here, so `npm run seed` alone also puts every garment in the store. A garment whose sheet has a mistake, or that is not in the registry yet, is not seeded: the seed names the garment and the field, seeds the rest of the store and exits with an error. The seed never changes a value the store already has (an admin may have changed it): it creates the product, or fills in what is missing, and warns about a name, description, team-order mark, size list or price in the store that differs from the sheet.

The wide leg trousers' size chart is a placeholder from the designer's sample: size M measured in inches, graded by a fixed step per size, stored in cm (inches times 2.54).
