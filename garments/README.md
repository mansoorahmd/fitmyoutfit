# Garments

One folder per garment made in Style3D: `garments/<handle>/` with the Style3D export (a `.glb`, not committed) and the sheet `garment.json`.

The sheet's fields, how to export from Style3D and what the command makes are in [docs/contracts/garment-pipeline.md](../docs/contracts/garment-pipeline.md).

To add or update a garment (in `packages/editor`):

```
npm run add:garment -- <handle>
```
