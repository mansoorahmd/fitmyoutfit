# 018: One command to add a garment

Date: 19 Dec 2026. Decided by the founder (the way) and the coordinator (the shape).

## Context

The wide leg trousers (T1) were the first garment made in Style3D and put on the website. It took three worker jobs and hand-written entries in three folders: the editor's samples, the backend's seed and the storefront's list of designer products. The founder asked for a way to add 3D garments to the store.

## Decision

A garment is **one folder** (`garments/<handle>/`: the Style3D export and a short sheet of store facts) and **one command** puts it in the store and the designer. The format is in [docs/contracts/garment-pipeline.md](../contracts/garment-pipeline.md).

- The sheet holds store facts only (name, prices, sizes, team order or not). The 3D details are worked out from the export into the editor's source record and tuned there.
- The editor writes a registry, `packages/editor/samples/garments.json`. The backend seed and the storefront read it; neither keeps its own list of these garments.
- The command is run by a developer (the coordinator, on the founder's request). The result is committed like any other change.
- Three parts, one worker at a time: AG1 editor, AG2 backend and the root command, AG3 storefront.

## Alternatives

- **An "Add garment" page in the store's admin**, where the founder uploads the file himself. Offered and not chosen now: roughly twice the work (file storage, processing on the server, an admin screen, the storefront reading garments from the backend). It would sit on top of this pipeline, so nothing here is wasted if it comes later.
- **Keep adding each garment by hand.** Three worker jobs per garment.

## Consequences

- The garments stay files in the repository: adding one is a commit, and a deployed store needs a new build to show it. Good enough while the store is on localhost; the admin page is the answer when it is not.
- The automatic placements and print areas are placeholders. A garment that carries names and numbers needs a person to look at where they land.
- The pattern pieces in Style3D must be named sensibly (front, back, sleeve, cuff, collar, waistband): the colour zones come from those names.
- The jersey and the T-shirt keep their hand-written entries.
- The raw Style3D exports are not committed (large); the source record names the file's SHA-256.
