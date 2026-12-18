# @fitmyoutfit/editor

The 3D design editor for the store. It is a standalone React + Three.js package: no Medusa, no Next.js. The storefront embeds it; a future platform could reuse it.

**A design is data, not an image.** A design is a versioned JSON document. Previews, proof renders and production files are all generated from it, so it never holds flattened pixels.

Status: step E4b (the team list, second part: pasting, the player chip, the Done panel's team section; see "Step E4b" below) on top of step E4a (the team list in the Players tab, first part; see "Step E4a: the team list" below) on top of E3g and E3d (the finish after the designer's review, `docs/design/07-editor-review.md`) on top of E3c; see "Step E3d: what changed" below. Before it, step E3a-2 done: the interface a coach uses (`EditorShell`, see "The interface" below), phone first, on top of step E3a-1 (the engine for it). On top of E1 (vector pattern pieces drawn onto the 3D model, orbit camera, colour per zone) and E2 (text in Latin, Arabic and Urdu, jersey numbers, logo uploads with checks, dragging, resizing, rotating, ordering, undo and redo): team colours, roles on items, placement presets in the product data, shapes, templates with thumbnails, text outlines, the palette with families and the CIEDE2000 colour-code match, readability, long-name reports and undo labels. The document format is `schemaVersion` **3** (see "Format version 3" below); a version 2 design is upgraded by `upgradeDesign`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Demo page at http://localhost:5173 (this computer only) |
| `npm run dev:lan` | The same, but also reachable from other devices on your network, for example a phone on the same Wi-Fi. Opt-in, because it exposes the dev server |
| `npm run build` | Library build to `dist/` (ES modules, a CommonJS build of the `design` entry, and `.d.ts` files), then checks the entry points, including real consumer projects (see below) |
| `npm run build:demo` | Builds the demo page to `dist-demo/` (not part of the library) |
| `npm run lint` / `typecheck` / `test` | ESLint, `tsc --noEmit`, Vitest (runs once) |
| `npm run generate:schema` | Rewrites `schema/*.json` from the zod schemas |
| `npm run generate:model` | Rewrites the placeholder GLB from `scripts/generate-placeholder-jersey.ts` (run with `tsx`), built from the pattern pieces in the product definition |
| `npm run generate:templates` | Rewrites the sample templates (`samples/templates/<product>/`) from `scripts/make-sample-templates.ts`, measuring body heights on the committed models |
| `node scripts/audit/editor-audit.mjs` | The page audits of the review's rules (section 4), against a running demo; see "Step E3d: what changed" |
| `node scripts/render-pictures.mjs` | Renders the product pictures of our garments (`samples/pictures/products/`: six of the tops, two of the trousers) in a headless Chrome from a running demo, all or `--only trousers`; see "Product pictures of our own garments (G5)" |
| `npm run process:stand-in -- <source.glb>` | Rewrites a stand-in model and its product definition from its downloaded source file (the jersey or the T-shirt, picked by the file's SHA-256); see "Stand-in models" |
| `npm run process:model -- <source.glb>` | The same route for our own Style3D exports: the match jerseys (see "Match jerseys and the body") and the wide leg trousers (see "Wide leg trousers (T1)") |
| `npm run process:body -- <avatar.glb>` | Rewrites `samples/models/body-male.glb` from the Style3D avatar by its source record |
| `npm run add:garment -- <handle> [--export <file>] [--fresh] [--pictures]` | Adds a garment made in Style3D from its sheet and export, in one command; see "Adding a garment (AG1)" |

To run the demo on another port: `npm run dev -w packages/editor -- --port 5184 --strictPort` from the repository root. The demo shows **the interface a coach uses** (`EditorShell`, below) on the stand-in football jersey (`?product=stand-in-tshirt` or `?product=placeholder-jersey` for the others), saving the design on the device (it offers "Continue your last design?" on return). The model's credit line is on the stage (a licence duty). Everything for developers (the engine's plain controls of E2 and E3a-1, the design JSON, the texture, the flat pattern, the font licences, the product switch) is on the developer page: add `?dev=1`.

## Using it

```ts
// The React component (loads React, Three.js, react-three-fiber)
import { DesignCanvas } from "@fitmyoutfit/editor";

// Only the document functions and types (zod is the only import: no React, no Three.js).
// Use this on the server, for example in the backend, to validate designs.
import { createDesign, validateDesign, setZoneColor } from "@fitmyoutfit/editor/design";

// The JSON Schema files
import designSchema from "@fitmyoutfit/editor/design.schema.json";
```

```tsx
<DesignCanvas design={design} product={product} style={{ height: 480 }} />
// Optional: textureSize (default 2048), onTextureDrawn({ size, pieces, fills, layers, missingImages, drawMs }), onError,
// selectedLayerId, onSelectLayer(id), onLayerDrag({ phase, layerId, pieceId, position }),
// assetUrl(asset) => url, fonts (default document.fonts), onFontStatus({ loading, missing, failed }),
// touchSlopMm (default 8),
// E3a-2: viewInsets { top, right, bottom, left } (CSS px a panel covers: the garment is framed in the rest),
// reducedMotion, onCameraChange({ side, canZoomIn, canZoomOut }), onUserTurn(phase, moved),
// pickZones + onZoneTap({ pieceId, zoneId, shapeGroup }), highlight { zoneId | shapeGroup, alpha },
// onLoadProgress({ loaded, total, fraction }), onModelReady(model), onContextLost, onContextRestored,
// errorFallback (shown instead of the developer message when the model fails),
// ref: { showSide(side, { animate }), focusOn(layerId | null, { zoom }), zoomIn(), zoomOut(), resetView(), turnBy(degrees), getSide() }
```

Most hosts do not use `DesignCanvas` directly any more: they mount `EditorShell` (next section).

A full editor (the demo is one) keeps the design in `useDesignHistory`, applies every edit through the design functions, and passes `onLayerDrag` events to `begin`, `preview` and `end`. See "Layers on the model" below.

Drag (one finger) turns the garment, wheel or pinch zooms. There is no panning: the camera always looks at the garment's centre, the zoom stops between 0.45 and 1.6 times the distance at which the whole garment fits the view (whatever the screen's shape), and the view stays between 50 degrees above and 22 degrees below the garment's middle. So the garment cannot be lost off screen.

Two kinds of consumer, both supported:

- **The root entry (`@fitmyoutfit/editor`, the React component)** is ES module only and is meant for bundlers: Next.js and Vite. In Next.js, render `DesignCanvas` from a client component. Nothing in the package touches `window` or `document` when imported, so importing it on the server is safe.
- **The `/design` entry** works from **both ES modules and CommonJS**, with TypeScript `"moduleResolution": "Node16"`, `"NodeNext"` or `"Bundler"`. The Medusa backend (a CommonJS project on Node16 resolution) can `require("@fitmyoutfit/editor/design")` or `import` it, on Node 20 and 22, and get correct types.

How that works, because it is easy to break: `exports["./design"]` has an `import` branch (`dist/design.js`, declarations in `dist/types/`) and a `require` branch (`dist/cjs/design.cjs`, declarations in `dist/cjs/types/`). The package is `"type": "module"`, so TypeScript reads every `.d.ts` in it as an ES module and rejects it from a CommonJS file. `dist/cjs/package.json` (`{"type": "commonjs"}`) makes the CommonJS copy of the declarations read as CommonJS. Relative imports in the source carry a `.js` extension (`from "./schema.js"`) so the emitted declarations resolve under Node16. Keep writing them that way.

`npm run build` ends with `scripts/check-entrypoints.mjs`. It packs the package as it would be published and installs it into a throw-away project (under `node_modules/.cache/`), then checks:

- a CommonJS project with `"module": "Node16"` type-checks an import of `createDesign`, `validateDesign` and `DesignDocument`, compiles it and runs it; and a plain `require()` of the entry;
- an ES module project with `"module": "NodeNext"` does the same;
- a `Bundler` project type-checks both entries.

It runs on the Node version that runs the build. To check Node 20, run the build or `node scripts/check-entrypoints.mjs` under Node 20. A regression in `exports`, in the declarations or in the CommonJS build fails the build.

### Peer dependencies

`react` and `react-dom` are peer dependencies at `^19.0.0` (React 18 is not supported). `three` is `>=0.170.0`. `@react-three/fiber`, `@react-three/drei` and `zod` are normal dependencies.

Heads-up: `@react-three/fiber` 9 itself declares `react >=19 <19.4`. Our own range is wider (`^19.0.0`), so when React 19.4 or later is released, npm will print a peer-dependency warning from `@react-three/fiber`, not from this package. That is expected: either wait for a `@react-three/fiber` release that widens the range, or pin React to 19.3.x in the app. Re-check this when upgrading React.

## The interface (steps E3a-2 and E3b)

`EditorShell` (`src/ui/`) is the editor a coach uses, built to `docs/design/06-editor.md`: phone first, team first, one red button ("Done"). It is a React component on the root entry; it imports nothing from the storefront or Medusa. Everything comes in as props, so the store mounts it on its own route and fills its slots.

```tsx
import { EditorShell, createDesign, applyTemplate } from "@fitmyoutfit/editor";

<div style={{ height: "100dvh" }}>
  <EditorShell
    product={product}            // the product definition (data)
    palette={palette}            // the print-tested palette (data)
    fonts={fontCatalog}          // the font catalogue (data); the host declares the font faces
    templates={templates}        // the product's templates (none: no Design tab)
    initialDesign={design}       // a new design (first template applied) or one brought back
    showStartCard                // a new design only: team colours and name first (7.2)
    productName="Jersey"         // the top bar and the stage's description
    assets={{ upload, url, fileName }}  // the host's asset storage (logo uploads)
    onDesignChange={(design, { started }) => autosave.schedule(design)}
    saveState={saveState}        // "saving" | "saved" | "failed" | null: the top bar says so
    onDone={(design) => ...}     // the Done panel's "Save and go back": save, then back to the product page
    onClose={() => history.back()}  // asked first only when the last save failed
    slots={{ brand, price, primaryAction, share, account, credit, creditShort }}  // the host's own components
    wording={{ frame: { done: "..." } }}  // replace any sentence (translations, confirmed copy)
    // optional: showHint, fontSet, textureSize, flatView, injectStyles (default true), draftQuality,
    //           onTiming, onGestureTiming, logTimings, className, style
  />
</div>
```

- **Size and layouts.** The shell fills its container and picks its layout from its own size (06-editor.md 3.1): **compact** (width under 1024 px, height 500 px or more: six tabs in a dock at the bottom, a bottom panel with a normal height of at most 232 px and an expanded height, the stage at least 288 px tall at 360 x 640), **short** (a phone in landscape: a rail on the right, a 320 px side panel), **wide** (1024 px and up: a rail on the left and a 360 px panel that is always open). The garment is always framed in the free area above or beside the panel (`viewInsets`), between the credit line and the view buttons. Give the page `interactive-widget=resizes-content` in its viewport meta, so the layout shrinks when the phone keyboard opens (the demo's `index.html` does).
- **Host slots.** `brand` (top left, wide), `price` (before Done on wide screens, and in the Done panel: the store's regional price line), `primaryAction` (the Done panel's main button, "Add to team order" once team orders exist; a node, or a function of the design; without it the panel offers "Save and go back", which calls `onDone`), `share` (top bar on wide screens and the Done panel; hidden until given, 9.3), `account` (later), `credit` (the model's credit on one line at the top edge of the stage, never over the garment; required for a CC BY model) and `creditShort` (its short form for a narrow stage, with a button that opens the full credit).
- **The Done panel** (9.2, 9.3; `DonePanel.tsx`): "Done" opens it (a native modal `<dialog>`: from the bottom on a phone at the panel's expanded height, 400 px on the right on a desktop, the garment framed in the rest). It shows the kit in one line, the things to check (every open warning, naming its item: hard to read, cut off at the seam, may print blurry, prints as a box; each with Show, which closes the panel, selects the item and turns the camera to it), the price slot and the main action. Warnings never block. While it is open the top bar's Done is inactive with a check, so the panel's button is the one red button. The proof pictures are E5.
- **Tools.** Design (template cards drawn from the model in the team's colours, tap to try, one undo step), Colours (parts and the template's shapes as chips, tap the kit to choose a part with a flash, team colours with swap and edit, recent colours, families, "Match a colour code"), Team (the team name, where, style), Players (the sample player, the switches, style, digits, coach-grade number errors, "Long names get smaller to fit"), Logos (the drop zone and picker, the checks' refusals in the coach's words, the usual places, a card per logo with Replace, Remove, Where and a size stepper, the box warning with Keep it, the blurry warning with Make it sharp) and Text (free lines with font, colour, outline, size and Start, Centre, End alignment whose icons turn round for right-to-left text). Readability warnings name their item ("Number on the back is hard to read on Navy.") with a one-tap fix, in Team and Players.
- **Selection and handles** (5; `SelectionOverlay.tsx`, `SelectedItem.tsx`, `OnThisKit.tsx`). Tap an item on the model to select it; with a mouse, press and drag in one go; on touch a drag that starts on an unselected item turns the garment (`dragOnlySelected: "touch"`, `react/press-policy.ts`). The selected item's box is drawn over the canvas as SVG, following the cloth, with four corner handles (resize evenly) and a turn handle (snaps at 0, 15, 45 and 90 degrees; Alt: free), 44 px hit areas; when it faces away, "Turn to edit" turns the garment to it. While placing, the print area's edges and the snapping guides are drawn along the cloth; snapping (centre line, presets, other items' centres and edges; 6 mm or 8 px) is held off with Alt or the "Snap to guides" switch. The contextual bar (name, Delete, Duplicate for logos and text, More: Bring forward, Send back, Edit; Done) sits at the top of the stage on a phone, never over the item (`contextBarPlacement` moves it to the bottom of the free area when the item reaches into its band), and heads the panel on a desktop. Fine-tune (closed by default) and the keys (arrows 1 mm, Shift 10; `[` `]` 10%; with Shift 15 degrees; Delete; Esc) do everything without dragging. "On this kit" (the stage's button, top right) lists every item top first with its place, a warning badge and a menu; a row selects the item, turns the camera and opens its tool; the design's shapes are listed as locked. Inside a tool, `useEditor()` gives `selectedId` and `select(id, { turn, openTool })`.
- **States.** The shell renders at once; tools are inactive until the model and the design's fonts are ready ("Almost ready…"); the model's download shows a silhouette and a percentage, "Still loading…" after 8 s, a failure with "Try again" and "Use the flat view" after 30 s without progress or on an error. Without WebGL 2 (or after the 3D context is lost twice) the flat view shows the front, back and sleeves as cut, and every tool still works. Undo and redo (top bar, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y) are announced in the status line, naming what changed ("Undone: Body front colour", "Logo position").
- **Accessibility.** Tabs are a tablist (arrows move, Enter opens); panels are labelled regions; Back and Esc close a phone panel; the stage is an image with a description of the kit in words, arrows turn it and + and - zoom; focus rings on every control; reduced motion turns every animation into a cut (camera, panel, flash).
- **Wording.** Every sentence is in `src/ui/content.ts` (`EDITOR_WORDING`), grouped as section 14 of the specification and marked DRAFT WORDING; new sentences are marked NEW. Components hold none (a test checks). `mergeWording` merges a host's replacements.
- **Tokens and the stylesheet.** The package ships its stylesheet as `EDITOR_CSS`; the shell puts it in the page (React hoists the style tag) unless `injectStyles={false}`. Every colour and font reads the store's CSS variables first, with fallbacks: `--c-surface`, `--c-surface-alt`, `--c-ink`, `--c-ink-muted`, `--c-inverse`, `--c-on-inverse`, `--c-on-inverse-muted`, `--c-primary`, `--c-primary-hover`, `--c-border`, `--c-border-strong`, `--c-success`, `--c-error`, `--c-error-surface`, `--c-success-surface`, `--c-focus`, and the editor's own `--c-stage-top`, `--c-stage-bottom`, `--c-stage-deep-top`, `--c-stage-deep-bottom`, `--c-stage-shadow`, `--c-warning`, `--c-warning-surface`, `--c-overlay-control`; fonts `--font-heading` (Barlow Condensed), `--font-body` (Inter), `--font-arabic` (Noto Sans Arabic). The package does not load the interface fonts; the host does (the demo page loads Barlow Condensed and Inter, see "Fonts"). Everything is scoped under `.fmo-editor`, with logical properties, so a right-to-left interface later is a translation.
- **Dialogs for the host.** `ResumePrompt` ("Continue your last design?") and `DoneNotice` (a short confirmation a host can show after "Save and go back"; the demo does, standing in for the product page), in the editor's look and wording.

### The canvas's selection API (N9, N10, N11)

`DesignCanvas` (the engine component the shell wraps) takes, besides the E2 props:

- `dragOnlySelected` ("touch" by default; true or false for every pointer) and `onSelectLayer(id | null)` (a tap on empty fabric or the stage gives null).
- `onSelectionGeometry(geometry | null)`: the selected item on the screen, recomputed only when the camera or the item changed, and only while something is selected: `{ layerId, centre, corners, cornerSources, outline, top, turn, angle, facing, mirrored, pxPerMm, guides, width, height }` in CSS px from the canvas's top left. It comes from the **UV-to-surface lookup** (`src/texture/surface-lookup.ts`, pure): the model's triangles indexed once by UV (a 128 x 128 grid; 13 to 40 ms for the jersey's 103,000 triangles on a desktop), a lookup from a UV point to the 3D point, normal and tangents, and `projectItem` with the camera's view-projection matrix. Corners off the cut shape or across a seam are placed on the tangent plane at the item's centre (`cornerSources: "plane"`): there the handle sits a little off the cloth where the garment curves away. Occlusion (a sleeve in front of a side panel) is not tested, only facing (75 degrees).
- `guides`: lines on pieces (`{ pieceId, from, to, kind: "guide" | "area" }`) projected along the cloth into the geometry.
- `outlineSelected` (default true): false leaves the selection outline out of the texture (the shell draws handles instead, so selecting costs no repaint).
- `gesture`, `draftQuality` ("auto", "always", "never") and `onGestureTiming`: while an item is moved, resized or turned, frames are timed; after two slow frames in three (over 33 ms) the texture is drawn at half size without mipmaps until the gesture ends, then once at full size (`src/react/draft-quality.ts`). Each gesture reports its frame times, whether a draft was drawn, and the time back to full quality. During a drag the ray to the model is cast once per frame.
- `LayerDragEvent` carries `free` (Alt held) and `pxPerMm` (for the snapping reach).

The design-level helpers are on the `/design` entry: `printAreaOf`, `clampIntoArea`, `clampToPrintArea`, `maxScaleInArea`, `isClipped`, `moveInside` (print-area.ts); `snapPosition`, `snapLines`, `snapReachMm`, `printAreaLines` (snapping.ts); `nudgeLayer`, `scaleLayerBy`, `rotateLayerBy`, `rotateLayerTo`, `centreLayer`, `duplicateLayer`, `canDuplicate`, `bringForward`, `sendBack` (item-edits.ts). The interface's own rules are in `src/ui`: `checks.ts` (`itemChecks`, `designChecks`: the Done panel's summary), `logos.ts` (the usual places, size words, `makeLogoSharp`, `replaceLogoAsset`), `selection.ts` (`toolForLayer`, `contextBarPlacement`), `handles.ts` (the gesture maths).

### Saving on the device (N19)

Optional helpers on the root entry (`src/storage/device-store.ts`); the host decides to use them (the demo does; the store will save to accounts later):

```ts
const kv = await openIndexedDbStore().catch(() => createMemoryKeyValueStore()); // refused (private browsing): memory, and "Not saved"
const designs = new DeviceDesignStore(kv);
const assets = createDeviceAssetStore(designs);             // { upload, url, fileName, restore }: logo files kept as blobs
const saved = await designs.loadDesign(product);           // the last design for this product, upgraded and validated, or null
if (saved) await assets.restore(designAssetIds(saved.design)); // object URLs for its logos before showing it
const autosave = createAutosave({ save: (d) => designs.saveDesign(product.id, d), onState: setSaveState }); // 1 s after the last change
// "Start again": await designs.clearDesign(product.id) (also removes logo files no saved design uses)
// Other tabs: watchOtherTabs(product.id, () => showReloadNotice())
```

### The camera and the cards

- `src/react/camera.ts` (`frameInFreeArea`, `sideFromAzimuth`, `zoomedDistance`, `tweenOrbit`, `mayMoveCamera`, `focusOffsetY`) and `src/react/camera-rig.ts` (`CameraRig`): plain maths and a plain object the canvas owns. Turns take 350 ms (ease in and out), re-framing 200 ms; with reduced motion they cut. The interface moves the camera only in answer to the coach's own action, never while a finger or the mouse is down on the stage, and not within 1.5 s of the coach turning the garment by hand (06-editor.md 6.3).
- `src/react/model-loader.ts` (`loadModel`): the GLB is downloaded once per URL with byte progress and parsed by three's GLTFLoader (no WebGL needed). A failed load is forgotten, so "Try again" loads afresh.
- **Template cards** (`src/texture/garment-view.ts`, `drawTemplateCard`): `renderGarmentView` rasterises the loaded model's triangles once per product (about 0.1 s for the stand-in jersey on a desktop, in software, no WebGL) into a small buffer of UV, light and inside-or-outside per sample; `composeGarmentView` then paints any design onto it by looking up the design's texture drawn at 512 px. So a card shows a jersey with its sleeves and collar, shaded as the model is, instead of the flat front piece (which, for the stand-in jersey's front that wraps round under the side panels, read like a dress). A card costs a texture drawing (512 px) and a lookup per pixel: 8 to 50 ms each on a desktop in this repository's measurements, over the specification's 5 ms budget; cards are drawn one per task, lazily as they scroll in, and a card whose picture would not change is not drawn again. `drawTemplateThumbnail` (the flat front) stays for tests.
- **The zone flash** (`src/texture/zone-highlight.ts`): a light veil over the part and a white band with an ink line along its edge, drawn into the texture (editor only, never for proofs) for 600 ms, or still for 1.5 s with reduced motion.
- **The flat view** (`FlatView.tsx`): when 3D cannot run, the garment's front and back as the design cards draw them (the same software render of the model's triangles, at the view's size; no WebGL), stacked on a tall phone and side by side on a wide stage, the inside of the neck without prints. Tapping an item selects it (a hit test through the view's UVs); moving is by the presets and fine-tune. Until the model's geometry has been read, the pieces are drawn flat as cut (`flatViewProduct`).

## Step E3c: what changed

- **One print-area rule** (`fitLayerToArea`, `design/print-area.ts`): an item's whole turned box is inside its piece's print area. If it cannot fit at its size it is scaled down (box and font size together) to the largest size that fits, then moved in; the shrink is reported (`collectFitNotices`) and the status line says "Made smaller so it fits where it prints." It also keeps an item at least the product's **smallest size for its kind** (`minItemSize` in the product definition: placeholder data, the shorter side of the box: text 10 mm, numbers 25 mm, logos and clipart 15 mm; 5 mm without it). Every edit that can change an item's place, size or turn goes through it: dragging, the corner and turn handles, nudges, size and turn steps, "Centre on the shirt", duplicate, the "Where" chips (`placeAtPreset`), size steps (`setSizeStep`), new role slots, new logos, logo replacement and "Make it sharp", applying a template (`fitDesignToAreas`), and a design the editor opens (restored or upgraded). `limitScale` keeps a resize between the minimum and the area.
- **Print areas cover only visible cloth.** The stand-ins' areas are measured on the committed models by `scripts/measure-print-areas.ts` (read-only): inside the piece's cut outline (never under the jersey's side panels), facing the piece's side within 75 degrees, symmetric about the centre line. The values are in the source records and the product definitions, changed together (the generator cannot run without the downloaded source models; it copies `printAreas`, `minItemSize` and `placementOrder` from the records). The jersey's "Name on back" box is 318 mm wide so it fits its area. The `.glb` files are unchanged.
- **Where new items go** is product data: `placementOrder` (`logo`, `text`) lists the presets a new logo or line of text takes first (the first free one); presets not listed follow in the order of `placements`. A kit carries at most one logo per place that takes logos (`logoLimit`); several files dropped at once are added in turn.
- **Gestures end through one path** (`ui/item-gestures.ts`): release commits; a system cancel, lost pointer capture, the handle disappearing (the item turned away), the tab hidden, the window blurred or a second finger cancel; choosing another tool, item or the Done panel commits. Each clears the print-area lines, the guides and the placing state. A press and release that travels less than 4 CSS px (`DRAG_SLOP_PX`) is never a move nor an undo step. The one-time hint's room is kept after the hint goes, so dismissing it never re-frames the garment.
- **The readability fix always passes** (`readabilityRemedy`, `applyReadabilityRemedy`, `makeReadable`): team colours first (letters, then outline), then the palette's best (white or black). The button says what it does ("Use white letters", "Add white outline"); for letters whose colour the coach chose, it keeps them and adds an outline. Whenever a design is applied (the start card's colours, a template, a team-colour change or swap), every name, number and text slot that would fail gets a readable colour, except colours the coach chose in this session (kept in memory only: after a reload, a later design switch may recolour them).
- **Phone photos**: a JPEG's EXIF orientation is read (`exifOrientation`, `uprightSize`); a turned photo is accepted and referenced at the size it is seen at.
- **Text fields** refuse emoji and picture symbols (`design/typed-text.ts`: `hasPictographs`, `stripPictographs`, `singleLine`, `checkTypedText`); a saved design holding them shows "Remove them", and the Done panel lists it. Tabs and line breaks become single spaces.
- **Files on the device**: the upload checks' findings are kept with the file (`SavedAsset.notes`), so "prints as a box" survives a reload; a file no design state in the undo and redo history refers to is deleted, its object URL revoked and its cached image dropped (`assetsNoLongerUsed`, the host's `assets.release`); when a saved design is restored the files it does not use are deleted (`pruneAssets`); a restored design whose logo file is missing is told to the coach (`assets.missing`), its card offers "Add it again" and "Remove", and the Done panel lists it. A full device storage gets its own sentence and "Try again".
- **Speed** (S1): picking on the model goes through a bounding-volume hierarchy (`react/pick-bvh.ts`, built when the browser is idle); the previews of a drag, resize or turn are drawn by the canvas outside React (`DesignCanvasHandle.preview`) and committed once on release; readability remembers what lies under each sample; template cards apply the template and draw when the browser is idle; palette swatches and icons are memoised.
- Undo labels name what changed ("Undone: Body front colour", "Logo position", "Logo replaced").

## Step E3d: what changed

The finish after the designer's review of the running editor (`docs/design/07-editor-review.md`, findings R1 to R40, rules 4.1 to 4.11).

- **The stylesheet's tokens** (`src/ui/styles.ts`). Type: `--fmo-type-panel-title` (20/26, 22/28 on a desktop), `-section` (700 15/20), `-label` (600 14/20), `-body` (400 15/21), `-button` (600 15/20), `-primary` (700 18/18, heading face), `-tab` (500 14/20), `-chip` (400 14/20), `-small` (400 13/18), `-credit` (400 11/16); every `font` the stylesheet sets is one of them or a named exception (a test lists them). The panel grid: `--fmo-panel-pad` (16 px) for every panel, the start card, the Done panel and the help box; the panel body's scrollbar gutter is stable and its width (`--fmo-gutter`, measured by `ui/finish.ts`) comes out of the end padding, so content ends 16 px in whether or not a panel scrolls. Floating controls on the stage share one look (`--fmo-float-fill`, `--fmo-float-line`, `--fmo-float-shadow`). The element reset is `:where(...) button` so it never outranks a component class (R8). The fallbacks equal the store's tokens (03-direction). Spacing: 4, 8, 12, 16, 24 only. Rows of swatches and chips wrap on desktops and in landscape; on phones they scroll with no bar and fade at the end.
- **A phone's panel ends on a whole row** (`ui/finish.ts` `snapDelta`, used by `ToolPanel` for every tool): at its resting height the foot lands in the gap before a row, never through one. The foot's fade (shown when the content goes on below) is 16 px; a row that would end inside it gets that much air (the panel grows, up to 72 px where the stage can spare it), and where growing is not possible or too dear the foot ends at the next row's top. Tested in `ui/panel-snap.test.ts`; checked at 390 x 844 and 360 x 640 on the Colours tool.
- **Tests** (`vitest.config.ts`): a test may take 60 s and a hook 120 s (the heavy model and raster tests pass alone in seconds but went over the 5 s default on a busy machine).
- **The start card** has one left edge (the step number inline, D1); the pick order is on the swatches; a first tap on an item closes it as Skip and opens the item's tool (R1). E3g: the Accent row is closed behind one line ("Add an accent colour") that opens it in place, unless the kit already has an accent; on a desktop's start card the swatches are 30 px, so the two rows, the name and both buttons fit a 1420 x 612 or 1366 x 768 window without scrolling.
- **The selection box** (`ui/selection-box.ts`): four straight lines between the item's projected corners, outset 8 px, at least 44 px a side; handles on its corners; the turn handle on a stem above, or below, or at the end side when it would touch another item, the top row, the view row or "On this kit"; guides never through the item; the overlay is clipped to the free stage. A warning badge sits only on unselected items, as a button named by its warning ("Needs a look: ...") that selects the item; the selected item's warning heads its panel with its fix (R15, `SelectedWarnings`).
- **The stage's framing rule** (`react/camera.ts`, `garmentFitDistance`): at rest the garment fills about 0.78 of the free stage (the stage without the credit line, the hint or bar row and the view row; the stage publishes the camera's insets as `data-free` for audits); an upright phone with nothing open binds on the width. Zooming in aims at the selected item, or at the height under the pointer (`CameraRig.setItem`, `aimAtPointer`, `aimVectorFor`), and stops where the item's box and handles still fit (`itemFitDistance`); a selected item shorter than 120 px (phones) or 160 px (desktops) is zoomed in on and given back when let go. Closest zoom: 0.35 of the fitting distance.
- **Phones and landscape**: one sheet at a time (Done closes the tool panel and gives it back, `sheetUnderDone`); the Done sheet is as tall as its content; in landscape the Done panel covers the tool panel and the rail and scrolls as one with the main action in view; the stage's contextual bar ends before a side panel; the hint goes at the first selection, tool change or after 8 s and never shares the top row.
- **Items that cover each other** (`ui/overlap.ts`): the item drawn above another on its piece, whose box overlaps it, gets "covers the team name" with "Move it clear" (moved up or down inside its area, or made smaller).
- **Dialogs** keep the focus on their safe action (`data-dialog-focus`): "Continue" in "Continue your last design?", the main action in the Done panel.
- **The bundle**: `scripts/minify-editor-css.ts` (a Vite plugin in the demo and library builds) takes the comments and indentation out of the stylesheet string.
- **Page audits** (`scripts/audit/`, read-only, no packages): with the demo running (`npm run dev -w packages/editor -- --port 5184 --strictPort`), `node packages/editor/scripts/audit/editor-audit.mjs --url=http://localhost:5184 --out=<folder> [--product=stand-in-tshirt] [--sizes=360x640m,390x844m,820x1180m,844x390m,1366x768,1920x1000] [--shots]` opens its own headless Chrome (`CHROME` overrides the path; `--no-gpu` uses SwiftShader) and walks, at each size, the start card, the rest framing, every tool, the number and the team name selected, and the Done panel. In each state it checks the panel grid (4.1: every full-width block on the content's edges, the title and the header icon's glyph too), the spacing scale (4.2), the type tokens (4.3), the selection box (4.5: four points, handles on its corners, off the item and off the stage's controls), the framing (4.6: the garment painted against a magenta stage and read back; R5's 120 px on the small phone; R22's item size), what sits on the stage (4.7: no two controls overlap, one message in the top row) and native controls (4.8: no sideways scrolling on desktops and in landscape, the panel's bar at most 8 px). It writes `audit-<product>-<size>.json` per size and prints each broken rule; exit code 1 when one is broken, 2 when a page could not be audited. The rules the stylesheet itself can be held to are unit tests (`src/ui/rules.test.ts`).

## Step E3f: what changed

The editor made easier for a customer who is not technical (the founder's third round of use).

- **Colours as a heading with its swatches under it** (`ui/ColourRows.tsx`, `ui/ColoursTool.tsx`). Nothing is chosen first. The team colours are three rows, "Main colour", "Second colour", "Accent colour" (optional, with "None"), on the start card and in "Edit team colours"; a colour another row already uses is dimmed and cannot be picked (its name says which row has it). The Colours tool is one row per part of the kit (and per group of a template's shapes): the part's name and the colour it has, the team's colours first, then the common ones; "All colours" opens the rest and "Match a colour code" in that row. On phones a row is one line that swipes with an end fade; on desktops the swatches wrap. The start card's main button sits under the scrolling colours and name, so it stays in view.
- **Click the model** (`react/hover.ts`, `ui/PartPopover.tsx`, `ui/HoverMarks.tsx`). With a mouse, the item under the pointer gets a thin outline of its box (drawn over the canvas from its projected corners) and a part of the garment is marked softly on the model with a small label of its name by the pointer; the pointer is a hand. The part is drawn into a 512 px second texture on the cloth's emissive channel, only when what is under the pointer changes (`HoverTracker`); the garment's own texture is not redrawn and a move over the same thing asks for no frame. A click or tap on a part, from any tool, opens its row: a popover by the click on desktops (`partTapAction`; Escape or a click elsewhere closes it), the Colours tool on that part's row on phones and in landscape, the part marked on the model. A click on an item selects it as before.
- **Turning and sliding** (`react/press-policy.ts`, `react/camera-rig.ts`). A drag turns the model wherever it starts, unless it starts on the selected item or a handle: for a mouse too (before, a mouse press on an unselected item selected and dragged it at once; `dragOnlySelected: "touch"` still gives that to a host). Sliding: two fingers dragged together, the right button, or Shift + drag. The rig owns the slide (`CameraRig.panBy`, the orbit controls still do not pan), limited to half the garment's size from its centre (`clampPan`), and Reset brings it back; the shadow under the hem is hidden while the view is slid.

## Step E4a: the team list (first part)

The Players tab is the team list: the organizer enters every player's name, number and size inside the editor (founder, 17 Nov 2026; decision 012; no player link). Built to `docs/design/08-team-list.md`. **The first part** is the list, its lines, fast entry, the checks beside the line, the summary, the extras, saving and what the editor hands to its host. **The second part (pasting, the chip, the Done panel's team section) is "Step E4b" below; still not built: the locked list after signing (11.3).**

- **Where it lives** (`ui/PlayersTool.tsx`, `ui/TeamList.tsx`, `ui/TeamListLine.tsx`). The Players tab opens on the list; "Style ›" opens the old name-and-number style one level down with "‹ Back" ("Preview as" shows only while the list is empty). On a phone the list opens at the expanded height (506 px at 390 x 844, the stage 218 px) and the camera frames the back close-up of the name and number (`focusOn` the name item); with a list field focused the dock goes, the panel keeps `clamp(120, 32%, 200)` of the height for the stage and the line being typed stays above the keyboard; the summary bar becomes "Player 4 of 20 · 2 to fix", and the size strip sits on top of the keyboard. On a desktop the panel is 480 px wide in list view (the other tools stay 360), the summary block is open, and there is a column heading row.
- **The lines** (`team-list/lines.ts`, plain functions, tested): add, edit, remove, move up and down, sort (by number, name, size, as entered), the count (1 to 10) and the two flags ("No name on this shirt", "No number on this shirt") in the line menu, and the clean-up on leaving a field (trim, one space, NFC, the size in the product's spelling; nothing is capitalised or shortened). A line is the rules package's `RosterLine` with an id made by the editor, kept when a line is edited or moved.
- **Typing 20 players without leaving the keyboard** (`team-list/keys.ts`, one pure decision, tested). Enter goes Name, No., Size, the next line's Name; in the last Size it adds a line; in the first field of a new empty line it removes that line and ends typing. Shift+Enter goes back; the arrows move between lines in the same field; Alt+Up and Alt+Down move a line (Alt+Down opens the size list in the Size field); Esc closes the size list or puts the value back; Backspace in an empty line removes it; F8 and Shift+F8 are "Next to fix". `enterkeyhint="next"`, `inputmode="numeric"` for the number (a text field, never `type="number"`), `dir="auto"` on names, `autocorrect="off"`.
- **The size** is one field with two ways in: type it (`m`, `XXL`, `youth s`, `2x` become the product's size on leaving; the words come from the package and the host's `sizes`) or tap the strip on top of the keyboard (phone) or choose from the listbox (desktop). "Size chart" shows only when the host gives `openSizeChart`.
- **The checks beside the line** are `@fitmyoutfit/team-rules`' codes, worded in `ui/content.ts` (group `teamList`, draft wording) by `ui/team-list-words.ts`; a test reads the package's list of codes and fails when one has no wording. *When* a check shows is `team-list/checks.ts` (6.2): what more typing can fix shows at once; a missing value once the line is left; a duplicate number once its field is left; an unknown size once its field is left; everything after "Next to fix" or Done. A missing value is said inside the empty field, dashed ("Needs a size"); every other problem is a sentence under the line with a hidden "Problem:" for screen readers and `aria-invalid`. Not in the package, so not shown: a letter the name font lacks (`name-font-letter`); "Prints smaller to fit" is shown for the chosen line from the engine's own fit.
- **The shirt shows the chosen line** (7.1): `designWithPlayer` puts the line's name and number in every name and number item of the copy the stage draws; the design (and its sample player) is not written, the choice is not an undo step and does not save. A number that cannot print is not drawn; a character that cannot print is left out. With an empty list the shirt shows the sample player. Urdu and Arabic names are drawn right to left (the engine's own shaping); in messages the name is isolated so "(7)" stays after it.
- **One undo history** for the design and the list (`state/editor-history.ts`, `react/useEditorHistory.ts`): one step per field change, per removal, per move, per sort, per count or flag, labelled in words ("Undone: Size of Usman Tariq"). An added line and its first typed value are one step; an empty line added and removed again leaves none. Removing says "Removed Ali Raza" with an Undo button in the status line.
- **The summary** (8): players, pieces (a count of 2 is two pieces), pieces per size, lines to fix, "Only lines to fix" (fixed lines stay until the filter is turned off), mixed digit systems with the two buttons that convert every line in one step, and the region's minimum under the bar when the host gives one.
- **Designs without a number or a name** (9): the columns follow what the design prints; with only the number the name column says "Name (not printed)"; with neither, the list is one stepper per size with a total (lines without a name, split over the per-line limit) and "Add names for the bag labels". Numbers kept while numbers are off are not counted and a note says so.
- **Saved as the organizer goes** (11.1): `onChange(list, report)` after `debounceMs` (default 1 s) without changes; the demo keeps the list on the device in the same record as the design (`SavedDesign.teamList`, `DeviceDesignStore.saveDesign(..., { teamList })`) and "Continue your last design?" brings both back.
- **What the editor hands to its host** (`team-list/types.ts`, exported from the entry point), all optional: `<EditorShell teamList={{ initial, sizes, noun, minimum, limits, openSizeChart, onChange, debounceMs }} />`. In: the saved list (`SavedTeamList`: version 1, the product's id, which fields the design prints, the lines), the product's sizes (`TeamListSize`: code, label, group, words), the noun, the minimum (`{ pieces, region }`), the limits and the size chart action. Out: `onChange(SavedTeamList, TeamListReport)`; the report is the package's analysis (problems as codes with line id and field, notes, the summary, readiness), worked out and never saved. The limits are data with the package's defaults (100 lines, 1 to 10 of one shirt, 18 characters); none is a constant of the editor. The demo passes sample values (`?region=pk|uk|uae|us`, default the UK with a minimum of 10). The storefront does not use any of it yet and works unchanged.
- **The rules package** `@fitmyoutfit/team-rules` is the one home of the jersey number rule: `src/design/jersey-number.ts` and `jersey-number-rules.ts` are one-line re-exports kept at the old paths (the `design` entry exports them and a dozen files of this package import them from there). The package is plain TypeScript compiled by `tsc` into a git-ignored `dist`; this package's `dev`, `build`, `typecheck` and `test` scripts build it first when its `dist` is missing or older than its source (`scripts/ensure-rules.mjs`), so a fresh clone needs only `npm install`. The library build bundles it into `dist/` (both entries), so the `design` entry still imports only `zod` at run time; its declarations name the package, which is a normal dependency.
- **The cloth's micro-structure** (E3g fix, reworked in G3): it shows by the zoom in CSS pixels (`microAmount(cssPxPerMm(...))`, one amount for the whole garment, set from the camera's distance each frame), not by device pixels: the resting view and a mid zoom are smooth on a phone at 2 or 3 pixels to the pixel and on every desktop, and the structure comes in smoothly towards the closest zoom.
- **Tests**: `team-list/*.test.ts` (lines, checks, keys, hand-over, saving and the host, paste, csv, chip), `state/editor-history.test.ts`, `design/letter-case.test.ts`, `ui/team-list-words.test.ts`, `ui/team-list.test.tsx`, `ui/paste-view.test.tsx`, `ui/chip.test.tsx`, `ui/done-team.test.tsx`, `ui/team-list-leftovers.test.tsx`. The audits (`scripts/audit/`) walk the Players tab with a typed list (and, since E4b, the chip stepped, the whole-shirt toggle and the paste view with a pasted list) and check touch targets, contrast and that nothing is cut off.

## Step E4b: the team list (second part)

The second part of the team list (`docs/design/08-team-list.md`), on top of E4a: pasting a list and a CSV file, the player chip, the phone's list stage, the Done panel's team section, and what the first part left.

- **Pasting a list** (`ui/PasteView.tsx`, `team-list/paste.ts`, tested in `team-list/paste.test.ts` and `ui/paste-view.test.tsx`). Ways in: "Paste a list" on the toolbar, the empty state's second button, and a paste of text with a line break or a tab into any name, number or size field (a single line pastes as usual). **The editor does not read pasted text: `readPastedList` of `@fitmyoutfit/team-rules` does**, 300 ms after the text last changed; `paste.ts` turns what it read into the preview (a row per player, the reader's remarks, the list's own checks run against the lines already in the list when adding, "Not added" listed apart with an "Add" for a line that might be a player). Nothing changes in the list until "Add n players": the lines are added at the end (or replace the list, offered only when it has lines and never the default) as **one undo step** ("Undone: Pasted 20 players"), the first added line is chosen, and their problems show at once. A missing value found in a paste says "No size found. You can add it after." (W-TL43); every other problem is worded exactly as in the list. Over the line limit: the first lines that fit are added and the view says how many did not; Reading is a few milliseconds of text work (500 lines: well under a second even on a slow phone); what costs time is drawing: on the production build with 4x CPU slowdown, 100 pasted lines take about 1.2 s to read and show (the preview draws at most the lines that fit, 100) and 0.9 s to add to the list, and 500 lines about 1.1 s to read when the text arrives at once, as a real paste does (the test driver's own text insertion took 9 s, which is Chrome's, not ours). The Add button is stuck to the foot of the panel; the choice of add or replace sits under the count (a deviation from the drawing, which puts it above the button: the sticky area would take half of a phone's panel).
- **A CSV file** (`team-list/csv.ts`, `team-list/csv.test.ts`): "Choose a file" (`.csv`, `.tsv`, `.txt`) or a drop on the view, read with the browser's own file reading, no CSV library. UTF-8 (a byte-order mark is dropped), else UTF-16 (Excel's "Unicode Text", with or without a mark); another encoding (Excel's older "CSV" in a code page) gets "We can't read this file. In Excel choose Save As > CSV UTF-8, or copy the cells and paste them here." (W-TL42). A spreadsheet (`.xlsx`, `.xls`, or a zip or old Excel file by its bytes) gets the "copy the cells" hint (W-TL41); a picture or PDF "isn't a text file"; a file over `PASTE_LIMITS.maxFileBytes` (200 KB, with the other limits in `team-list/paste.ts`) is not read. The text goes to the same reader and the same preview as a paste; quoted commas are the reader's.
- **The player chip** (`ui/PlayerChip.tsx`, `team-list/chip.ts`, tests in `team-list/chip.test.ts` and `ui/chip.test.tsx`): number, then name (in capitals), with Previous and Next stepping through the team in list order (inactive at the ends), "Sample" before the sample player when the list is empty, "No name" for a spare shirt, "x2" for a count of 2, an alert mark in words for a line with a problem. The middle opens the list at that line from another tool, or scrolls the list to it. Page Up and Page Down on the stage do the same steps. Choosing is view state: no undo step, no save. A step is said politely in a hidden live region of the chip, not in the status line (the status line would take the chip's place for three seconds). At the top centre of the free stage it has the lowest priority (hint, status, banner, contextual bar and a selected item each replace it); hidden while the keyboard is open.
- **The phone's list stage** (3.2): in list view (`viewControlsFor` gives `"list"`) the sides and the zoom give way to a row with the chip and the **whole-shirt toggle** (`aria-pressed`: "Show the whole shirt" / "Zoom to name and number"), which goes back from the close-up of the name and number and into it again (Reset is no longer the only way). The stage reserves `CHIP_ROW` (52 px) for the row.
- **The Done panel's team section** (`ui/DonePanel.tsx`, `ui/team-list-words.ts` `doneTeamSection`, `ui/done-team.test.tsx`): "18 players · 19 jerseys · 2 to fix" with "Show" (closes the panel and opens the list at the first line to fix), "No players yet" with "Add players", "All ready", and the region's minimum note below it. Before M3 the main button stays "Save and go back"; the note under it now says "You can't order from here yet. Your design and team list are saved on this device." (draft wording, marked NEW: no "soon", no date, no price). With the host's `teamList.listRequiredToContinue` the main button is the next thing to do ("Add your players", "Fix n lines", "Add n more players"), with "Save and finish later" under it; ready, it is the host's own.
- **What the first part left**: the size listbox is in Youth and Adult groups; the line menu is a sheet in the panel area on phones (scrim, title, 48 px items) and a popover on a desktop; after a removal from the menu, focus goes to the same field of the line that took its place (`focusAfterRemoval`; on a phone with the keyboard closed the line itself takes focus, so the keyboard does not rise); **names print in capitals** (decision 012, Q-TL2): the optional `letterCase` on a player-name text item (`"as-typed"` is the only value written; absent means capitals), `drawnText` in `design/letter-case.ts` is what the drawing, the font loading, the stage's description and the chip use, only Latin letters change and the stored name never does; Style has "Letters: Capitals / As typed" (`setNameLetterCase`, one undo step). The design format is still version 3 (a new optional field; an older reader with a strict schema would refuse a design that has it).
- **Speed** (TL4, 100 ms): choosing a line no longer rebuilds the sentences of every line (`shownByLine`), and choosing a line or leaving a field you did not change changes no history (the undo gesture of a field opens on its first change), so the editor renders once for it. On the production build, with 4x CPU slowdown on this machine and 40 lines, choosing a line takes a median of 48 ms and a typed key 24 ms (the first part's build: 49 and 28); the demo's dev server reports about 130 ms and 80 ms because React's development build creates every element with debugging data, which no visitor runs.
- **The rules package** gained `PROBLEM_CODES` and `NOTE_CODES` (the lists as data; a test keeps them equal to what `checkRoster` returns, and the editor's wording test uses them instead of reading the package's source). The parity test with the editor's old jersey-number copy is gone; `src/design/jersey-number.ts` and `jersey-number-rules.ts` stay because the `design` entry exports them and a dozen files import them from there.
- **The signed list** (11.3, `teamList.locked = { signedOn, onChangeList }`): every field read-only, no menu, no add, no paste, no sort, a line at the top with the date and the host's "Change the list"; every change function of the shell refuses while it is set, and so do undo and redo (G4, QA20 B1: one history holds the design and the list, so while the list is signed nothing is undone or redone at all and the top bar's buttons are off; the host's `onChange` is never called for it). The demo shows it with `?signed=20%20Nov%202026`, and the Done panel's list-led main button with `?listRequired=1`.
- **The paste view shows the first player it read on the shirt** (`previewPlayer`), and the chosen line comes back when the view closes.
- **Not checked**: a real phone, Safari, Firefox and a screen reader (everything was run in headless Chrome only).

## The design document

One source of truth: the zod schemas in `src/design/schema.ts`. The TypeScript types are inferred from them (`DesignDocument`, `Layer`, ...) and the JSON Schema files in `schema/` are generated from them (`npm run generate:schema`). A test fails if a committed schema file is stale, and another runs the committed JSON Schema (with Ajv) and the code validator over the same documents to check they agree.

```jsonc
{
  "schemaVersion": 3,
  "product": { "id": "stand-in-jersey" },
  "palette": { "id": "placeholder-palette", "version": 1 },
  "teamColors": {
    "main": { "id": "placeholder-red", "hex": "#C8102E" },
    "second": { "id": "placeholder-royal", "hex": "#1F4E9C", "requested": "#1A5FB4" }
  },
  "teamName": "LAHORE LIONS",
  "samplePlayer": { "name": "محمد علی", "number": "٧" },
  "template": { "id": "hoops", "version": 1 },
  "zones": {
    "body_front": { "id": "placeholder-red", "hex": "#C8102E", "teamColor": "main" },
    "collar": { "id": "placeholder-white", "hex": "#FFFFFF" }
  },
  "fonts": [{ "id": "oswald-700", "family": "Oswald", "weight": 700, "style": "normal", "fallbackFontIds": ["noto-sans-arabic-700"] }],
  "shapes": [
    { "id": "shape-1", "kind": "shape", "group": "hoops", "pieceId": "front", "path": "M -40 512.3 L 0 512.3 L 10 512.1 ... Z",
      "fill": { "id": "placeholder-royal", "hex": "#1F4E9C", "teamColor": "second" }, "locked": true }
  ],
  "layers": [
    {
      "id": "player-name-1", "kind": "text", "role": "player-name", "preset": "back-name", "pieceId": "back",
      "position": { "x": 244, "y": 128 }, "size": { "width": 340, "height": 72.8 }, "rotation": 0,
      "value": "محمد علی", "direction": "auto", "fontId": "oswald-700", "fontSize": 52,
      "fill": { "id": "placeholder-royal", "hex": "#1F4E9C", "teamColor": "second" }, "align": "center",
      "outline": { "color": { "id": "placeholder-red", "hex": "#C8102E", "teamColor": "main" }, "width": 1.56 }
    },
    {
      "id": "crest", "kind": "logo", "role": "crest", "preset": "left-chest", "pieceId": "front",
      "position": { "x": 440, "y": 200 }, "size": { "width": 80, "height": 80 }, "rotation": 0,
      "asset": { "assetId": "upload-7f3a", "mediaType": "image/png", "width": 600, "height": 600 }
    }
  ]
}
```

Layer kinds: `text` and `number` (value, font, size, fill, alignment, optional outline), and `logo` and `clipart` (an `asset` reference). Every layer has a `role` and may name the placement `preset` it was put at (see "Format version 3"). Layers are listed bottom to top: later layers are drawn over earlier ones, and `moveLayer` changes the order.

- A `text` value is one line of Unicode text, 1 to 200 UTF-16 code units, in any script: Latin, Arabic and Urdu names and mixed text such as `Ali علي 10`. It is stored in **Unicode NFC**, so a name typed with a combining accent and the same name typed with the precomposed letter are the same string and compare equal with `===` (the roster checks will rely on that). `addLayer` and `updateLayer` normalise; `validateDesign` refuses text that is not NFC rather than changing it silently. No line breaks, tabs or other control characters, and not only spaces. Bidi marks (LRM, RLM, ALM) are allowed.
- A text layer's `direction` is `"auto"`, `"ltr"` or `"rtl"`. `"auto"` follows the text: the first strong letter decides (Unicode bidi rules P2 and P3), so `محمد علی` reads right to left and `Ali علي` left to right. Digits are never strong letters.
- `align` is `"start"`, `"center"` or `"end"`, **by reading direction**: start is the left edge of the box for left-to-right text and the right edge for right-to-left text.
- A `number` value is a jersey number: see "Jersey numbers" below. In short, a string of 1 or 2 digits worth 0 to 99, in English, Arabic or Urdu digits, one system per number, stored exactly as typed (`"7"`, `"07"`, `"٧"`).
- `rotation` is any finite number of degrees. It is stored as given, not wrapped to 0 to 360 (`725.5` stays `725.5`). A value that is not a finite number is rejected.
- `position` may lie outside the piece (negative, or beyond the piece size) and is accepted by the format. Dragging in the editor keeps the centre inside the piece's box; whatever reaches past the piece's outline is clipped when drawn.

### Format version 3 (step E3a): what changed

Decision 009-14: one clean version, and a plain function that upgrades version 2. What a design holds now, beyond version 2:

- `teamColors`: Main, Second and an optional Accent, each a palette colour (with the code the coach asked for in `requested` when it came from the colour-code match).
- Colours (zones, shapes, fills, outlines) may **follow a team colour** (`teamColor: "main"`). Such a colour always holds the team colour's `id` and `hex` (checked), so the document paints without a lookup and changing a team colour is one edit that rewrites every follower. A colour may also keep `requested`: the code typed by the coach, never printed; `id` and `hex` are always the palette colour (decision 009-6).
- `role` on every layer (N1): `team-name`, `player-name`, `player-number`, `crest`, `sponsor`, `text`, `graphic`; the kind limits the roles (a number is `player-number` or a fixed number with role `text`; logos and clipart are `crest`, `sponsor` or `graphic`).
- `teamName` and `samplePlayer` (name, number): **every team-name layer shows `teamName`, every player-name and player-number layer the sample player's** (checked). So the roster preview swaps two values (`designForPlayer`), and turning the team name off keeps its text. The team name and the player's name may be empty; a player-number layer needs a number.
- `preset` on a layer: the product's placement preset it was put at (checked against the product: it must exist, be on the layer's piece and take its role).
- `outline` on text and number layers: `{ color, width }`, width in mm (at most 20).
- `shapes`: stripes, hoops, a sash: `{ id, kind: "shape", group, pieceId, path, fill, locked }`, SVG path data in piece millimetres, drawn over the zones and under the layers, clipped to the piece; one id space with the layers. A shape that lies wholly outside its piece is refused.
- `template`: the template last applied (`{ id, version }`) or null.

Validation (`validateDesign(input, { product, palette })`) refuses, with readable paths: a role the kind cannot have, an unknown preset or one on another piece or for another role, a shape outside any piece, an off-palette colour or a palette colour with another code (when given the palette), a team-colour reference to a team colour the design has no (an Accent that is not set), a follower that does not hold its team colour, a role layer that does not show the design's value.

**Upgrading** (`upgradeDesign(input, options)`, `upgrade.ts`): a version 2 design gains team colours (Main from its first zone, Second from the first zone of another colour), an empty team name, no template, no shapes; text layers get the role `text` (guessing a team name from positions is what roles stop), logos `crest`, clipart `graphic`; number layers become `player-number` when they all show one number (which becomes the sample player's), otherwise fixed numbers (`text`). Nothing else changes, and `src/test/v2-paint.test.ts` checks that the three version 2 sample designs recorded in commit 95a6b32 paint the same pixels and the same text calls after the upgrade. `validateDesign` refuses a version 2 document and names `upgradeDesign`; version 1 stays refused.

### Format version 2 (step E2): what changed, and why old documents are refused

A version 1 document is refused with `format version 1 is not supported`; no migration exists because no version 1 design was ever saved in production, and a version 1 logo cannot be migrated (it did not record its pixel size). Changes:

- text layers: `align` is `start`, `center` or `end` (was `left`, `center`, `right`); a required `direction`; NFC, one line, not blank;
- fonts: optional `fallbackFontIds` (other fonts of the document, tried in order for characters the font lacks); `family` may not contain quotes, backslashes, semicolons, braces or angle brackets, because it goes into a CSS font string;
- asset references: required `width` and `height` in pixels (used for the DPI check); `image/webp` added; a `logo` takes PNG, JPEG or WebP only (customer uploads), `clipart` may also be SVG (our own curated files);
- product definitions kept their own `schemaVersion` 1 in E2; E3a made them version 2 (see "Product definitions are data").

### Pattern-piece coordinates

- A **pattern piece** is a flat 2D panel of the garment (front, back, a sleeve). Its size is in the product definition.
- Units are **millimetres**, at real garment scale, never screen pixels or UV values.
- The origin is the piece's **top-left corner**, X to the right, **Y down** (the same orientation as SVG and as glTF UVs).
- A layer's `position` is its **centre**. `size` is its unrotated box. `rotation` is in **degrees, clockwise**, about the centre.
- A product definition maps each piece to a mesh in the model and to a rectangle in the model's UV space (`uv`: x, y, width, height, glTF convention, origin top-left). Piece to UV is then a linear map: `u = uv.x + (px / piece.width) * uv.width`, and the same for V. The 3D view and the proof renders use that map; the stored numbers never change.
- `fontSize` is the em size in mm.

### Colours

A colour is `{ "id": "<palette colour id>", "hex": "#RRGGBB" }`: a palette reference plus the HEX copied from the palette when it was picked. HEX is always **upper case, 6 digits**. Storing the HEX makes the document renderable without the palette and keeps old designs readable if a palette later changes; the document-level `palette` (id and version) says which palette the ids belong to. Zones hold one colour each, keyed by zone id. Zones, text fills, outlines and shapes use the same colour shape, which in format version 3 may also say which team colour it follows (`teamColor`) and which code the coach asked for (`requested`, never printed).

### Assets and vectors

`logo` and `clipart` layers hold `asset: { assetId, mediaType, width, height }`, a reference to a file in asset storage and its pixel size. The image's bytes are never in the document (a test adds an uploaded logo and checks the JSON). SVG stays SVG; PNG, JPEG and WebP are kept as the original file. Nothing is rasterised or re-encoded into the document. A text layer stays text (value, font reference), not outlines.

### Functions (`@fitmyoutfit/editor/design`)

- `createDesign(product)`: empty design, every zone at its default colour.
- `validateDesign(input, { product? })`: returns `{ ok: true, value }` or `{ ok: false, errors: [{ path, message }] }`. **Never throws**: a value that cannot even be read (a throwing getter, a Proxy that throws) comes back as one error with an empty `path` and the message `a design could not be read (<reason>)`. With `product`, it also checks that zones and pattern pieces exist. Rules that need several parts of the document (unique ids, `fontId` listed in `fonts`) run only after the structure is valid.
- `validateProductDefinition(input)` (also never throws), `assertValidDesign(input)`.
- Edits, all immutable (they return a new document, never change the input, and throw `DesignError`, never a raw `TypeError`, with readable messages for invalid input, including a wrong argument such as `undefined` or `null`): `setZoneColor`, `addLayer`, `updateLayer`, `removeLayer`, `moveLayer(design, id, toIndex)` (0 is the bottom; clamped), `addFont` (its `fallbackFontIds` must already be in the document), `addCatalogFont(design, catalog, fontId)` (adds a catalogue font after its fallbacks). `updateLayer` replaces nested objects (`position`, `size`) whole and cannot change `id` or `kind`.
- New layers with first placements: `newTextLayer`, `newNumberLayer`, `newLogoLayer` (a logo starts as wide as prints sharp at the minimum DPI, at most 100 mm), `nextLayerId`.
- Text: `normalizeText`, `isNormalizedText`, `resolveTextDirection`, `firstStrongDirection`, `physicalAlign`.
- Placement in piece millimetres: `pieceAtMeshUv(product, meshName, uv)` (a hit on the model to a point on the mesh's piece), `layerAtPoint`, `isPointInLayer`, `layerCorners`, `startLayerDrag` and `dragPosition` (keeps the grab offset, ignores other pieces, keeps the centre in the piece), `scaleLayer` (box and font size together), `normalizeRotation`.
- Upload checks (see "Logo uploads"): `checkLogoFile`, `readImageHeader`, `sniffImageType`, `fileSizeIssue`, `analyseTransparency`, `logoLayerDpi`, `logoLayerWarnings`, `DEFAULT_UPLOAD_LIMITS`.
- Font catalogue: `validateFontCatalog`, `fontRefFromCatalog`, `fontCatalogSchema`.
  - A text or number layer must use a font listed in `design.fonts`: `addLayer` and `updateLayer` refuse an unknown `fontId`. Add the font first with `addFont`.
  - A number layer's value must follow the jersey number rule (below), in `validateDesign` and in `addLayer` and `updateLayer`, with the same readable message. Pass `{ jerseyNumberRules }` (next to `{ product }`) to use other rules than the default data.
  - Pass `{ product }` as the last argument (`addLayer(design, layer, { product })`, `updateLayer(design, id, patch, { product })`, `setZoneColor(design, zone, colour, { product })`) to also refuse a `pieceId` or zone that the product does not have, or a product that is not the one the design is for. Without it only the document is checked, because the document does not carry the product's pieces.
  - **Fonts that no layer uses any more stay in `fonts`** after `removeLayer` or after a layer switches font. They are harmless, the next layer can reuse them, and nothing removes data behind the caller's back. A later "tidy up" step (for example when saving) can drop them.
- A zone id may not be `__proto__`, `constructor` or `prototype`, and a `__proto__` key in a JSON document is a validation error rather than being dropped silently.
- `getDesignJsonSchema()`, `getProductJsonSchema()`, `getFontCatalogJsonSchema()`.
- Format version 3 and E3a (details in "Team colours, roles, templates and the palette"): `upgradeDesign`, `upgradeV2`; team colours `setTeamColor`, `swapTeamColors`, `setZoneTeamColor`, `setShapeGroupColor`, `teamColourValue`, `teamColourRoles`, `teamColourUses`, `mapDesignColours`; roles `setTeamName`, `setSamplePlayer`, `designForPlayer`, `setRoleValue`, `roleValue`, `findLayers`, `findRoleLayersOnSide`, `layerSide`, `setRoleSlot`, `isRoleSlotOn`, `newRoleLayer`, `placeAtPreset`, `setSizeStep`, `sizeStepOf`, `setOutline`, `outlineWidthMm`, `outlineStepOf`, `presetsForRole`, `requirePreset`; templates `validateTemplate`, `applyTemplate`, `resolveTemplateColour`; palette `validatePalette`, `nearestPaletteColour`, `matchColourCode`, `matchLevel`, `coloursCommonFirst`, `coloursByFamily`, `paletteColourRef`; colour maths `parseColourCode`, `hexToLab`, `ciede2000`, `colourDifference`, `contrastRatio`, `relativeLuminance`; readability `itemReadability`, `designReadability`, `backgroundAt`, `readabilityFix`, `outlineColourFor`.

The JSON Schema cannot check NFC, a visible character, font references or the number maximum; `validateDesign` does, and `json-schema.test.ts` lists each such difference.

## Jersey numbers

The founders' rule (S0-3c), held as data and applied by one set of plain functions. Since E4a the rule lives in one place, `@fitmyoutfit/team-rules` (`packages/team-rules`), which the backend's roster checks use too; `src/design/jersey-number.ts` and `jersey-number-rules.ts` only re-export it, so a number is judged the same way in the editor and at order time.

- A jersey number is a string of digits worth **0 to 99**. The longest allowed string follows from the maximum: **2 digits**, counting leading zeros, so `"007"` is invalid.
- Allowed digit systems: Western `0-9` (U+0030 to U+0039), Arabic-Indic `٠-٩` (U+0660 to U+0669) and Extended Arabic-Indic `۰-۹` (U+06F0 to U+06F9, the Urdu and Persian forms). **One number may not mix systems** (`"1٢"`, and `"٧۷"`, are invalid).
- Leading zeros are allowed and do not change the value: `"07"` and `"7"` are both 7. The string is kept exactly as typed; digits are never converted to another system.
- **The same number:** two numbers are the same when their values are equal, in any digit system and with or without leading zeros: `"7"`, `"07"`, `"٧"` and `"۷"`.
- Nothing else: no signs, spaces, decimal points, full-width digits (`"７"`). Nothing is trimmed or normalised: `" 7"` is invalid. Empty is invalid.

**The limits are data.** They live in the rules package (`jersey-number-rules.ts`, re-exported here) as `DEFAULT_JERSEY_NUMBER_RULES` (`{ maxValue: 99, digitSystems: [...] }`, each system being an id, a name and the code point of its zero). Every function below takes `rules` as an optional last argument and defaults to that data, so the backend can pass rules loaded from its own settings without a code change here. `checkJerseyNumberRules(rules)` returns a description of what is wrong with a rules object (or `null`); an unusable rules object makes the functions throw a `RangeError`.

```ts
import {
  checkJerseyNumber, jerseyNumberValue, isSameJerseyNumber, findDuplicateJerseyNumbers,
} from "@fitmyoutfit/editor/design"; // also from "@fitmyoutfit/editor"; no React or Three.js

checkJerseyNumber("٠٧");   // { ok: true, value: 7, digitSystem: "arabic-indic" }
checkJerseyNumber("100");  // { ok: false, error: '"100" has more than 2 digits (the largest jersey number is 99; leading zeros count)' }
checkJerseyNumber("1٢");   // { ok: false, error: '"1٢" mixes two digit systems (Western (0-9) and Arabic-Indic (٠-٩)); use one system only' }
jerseyNumberValue("07");   // 7  (null when invalid)
isSameJerseyNumber("7", "۷"); // true

// Roster check: one call over every player's number, as typed.
const { duplicates, invalid } = findDuplicateJerseyNumbers(players.map((p) => p.number));
// duplicates: [{ value: 7, indexes: [0, 3], numbers: ["7", "٧"] }]  (sorted by value; indexes are list positions)
// invalid:    [{ index: 5, entry: "100", error: "..." }]
```

- `checkJerseyNumber(input: unknown, rules?)` returns `{ ok: true, value, digitSystem }` or `{ ok: false, error }`. It accepts any input and never throws for a bad number; `error` is a readable phrase that starts with the quoted number (or says what type it got).
- `isValidJerseyNumber(input, rules?)`, `jerseyNumberValue(input, rules?)` (the value, or `null` when invalid), `jerseyNumberMaxLength(rules?)`.
- `isSameJerseyNumber(a, b, rules?)`: true only when both are valid and their values are equal. An invalid entry is never "the same" as anything.
- `findDuplicateJerseyNumbers(list, rules?)` returns `{ duplicates, invalid }`. **Invalid entries never crash it and never count as duplicates**, not even two identical invalid strings: they are listed in `invalid` (index, entry, reason) so the caller can show both problems. Without a list it throws a `TypeError`.
- The error wording may be improved over time. Test on `ok`, not on the text, in the backend.

### How the JSON Schema and the validation function divide the work

A JSON Schema cannot say "at most N" where N is data, so `schema/design.schema.json` checks the **structure** of a number layer's value only: one or more digits, all from one of the three digit systems (that pattern also rules out mixing). **The maximum (99) and the length that follows from it are enforced by `validateDesign` and the edit functions**, with the rules you pass in. This is stated in the schema's `description` for the value. So a document can pass the schema and still be rejected by `validateDesign` (`"100"`); never the other way round. Treat `validateDesign` as the rule and the schema as a structural pre-check for other tools. A test (`json-schema.test.ts`) lists exactly where the two differ.

Limit of "rules as data": rules can change the maximum or allow fewer digit systems. A digit system that is not one of the three in the default data is still refused by the schema's pattern, which is built from the default data. Adding a fourth system means adding it to the default data and regenerating the schema.

## Product definitions are data

A product definition (`samples/products/placeholder-jersey.json`, schema in `schema/product.schema.json`) lists the model file, the palette, the colour zones (id, name, default colour) and the **pattern pieces**. Each piece is vector data in its own millimetres:

```jsonc
{
  "id": "front", "name": "Front", "mesh": "front", "width": 560, "height": 700,
  "uv": { "x": 0.02, "y": 0.02, "width": 0.448, "height": 0.56 },
  "outline": "M 160 0 L 400 0 L 505 45 Q 535 80 540 160 L 560 700 L 0 700 L 20 160 Q 25 80 55 45 Z",
  "zone": "body",
  "regions": [
    { "zone": "yoke", "path": "M -10 -10 H 570 V 115 Q 280 175 -10 115 Z" },
    { "zone": "side_panels", "path": "M -10 230 L 92 230 L 70 710 L -10 710 Z M 570 230 L 468 230 L 490 710 L 570 710 Z" }
  ]
}
```

- `outline` is the cut shape: one closed SVG path inside the piece's box (0, 0) to (`width`, `height`). It is what production files will be cut from.
- `zone` fills the whole piece. `regions` are areas of other zones, drawn bottom to top. A region may reach past the outline (a band that runs to the edge); only the part inside the outline is garment.
- Paths use SVG path syntax with the commands **M, L, H, V, C, Q, Z** (absolute or relative). Arcs (`A`) and the smooth shorthands (`S`, `T`) are refused with a message: write arcs as cubic curves. One small parser (`src/design/svg-path.ts`) reads every path, so what is validated, drawn, hit-tested and used to build the placeholder model is the same shape.
- `mesh` is the name of the node in the model that carries the piece (the name Blender shows). Several pieces may share one mesh, each with its own UV island.
- `uv` is the piece's box in the model's UV space. It must have the piece's proportions (within 1%, or artwork would be stretched), and pieces may not overlap (the model has one texture).

`validateProductDefinition` checks all of that, plus that every zone a piece names exists and that every zone is drawn on some piece. The JSON Schema checks the structure and the characters of the paths only; its descriptions say so. A test lists where the two differ.

Product definitions are format **version 2** (step E3a), which adds:

- `teamColors`: the team colours a new design starts with;
- `views`: the pieces that show the front and the back (thumbnails, flat views);
- `placements`: named **placement presets** (N5), in the order the interface offers them: `{ id, name, pieceId, centre, maxSize, roles, side, fontSize }`: where a layer of one of `roles` goes, centred where on which piece, its largest box, the side the camera turns to, and the font size of text and numbers at the Medium size. Validation checks each centre lies inside its piece's outline. The stand-ins' presets are in their source records and generated into the product definitions; the placeholder's are written by hand. They replace the demo's old `demo/placements.ts`.
- `printArea` on a piece (optional, E3b, N6): `{ x, y, width, height }` in the piece's millimetres, where items may be printed. An item's whole turned box stays inside it after every edit (the print-area rule, E3c: made smaller when it cannot fit); without one, the piece's box is the limit. `minItemSize` and `placementOrder` (optional, E3c): see "Step E3c". Validation checks the area is inside the piece's box and every preset's centre is inside its piece's area. The middle of the area is the piece's centre line for snapping. The stand-ins' areas are **placeholders** (until the factories give theirs), kept in their source records (`printAreas`, copied by the generator) and in their product definitions; the `.glb` files are unchanged. An item can still cross the piece's cut shape inside its area (the area is a rectangle): the "clipped" check (`isClipped`) says so, and "Move it in" (`moveInside`) finds the nearest place where it fits. Capabilities by decoration method (4.9) are a later step.

A real model replaces the placeholder by changing this JSON and the GLB file; no code changes. The demo now shows such a model by default: `samples/products/stand-in-jersey.json` (see "Stand-in models").

### From the design to the model

`drawPatternTexture(ctx, product, design, { size })` (root entry, no Three.js; any 2D context) draws one square texture that covers the model's whole UV space: each piece's box at `uv * size` pixels, drawn with a transform from the piece's millimetres to those pixels, filled with its zone colour and then its regions. In the texture each piece fills its whole box plus a margin of `size / 128` pixels, so filtering at the seams never shows the background. Margins are drawn first for every piece, then every piece exactly, so a margin never covers a neighbour. With `mode: "flat"` it draws the pieces as cut instead (clipped to the outline, outline stroked), as in the demo's "Flat pattern pieces".

`DesignCanvas` keeps one 2D canvas and one `CanvasTexture` per model, puts the texture on the materials of the pieces' meshes (white, so the texture carries the colour), and redraws and re-uploads it whenever the design changes. The model is not reloaded. At 2048 x 2048 the texture costs 16 MiB of GPU memory, about 21 MiB with mipmaps. A redraw of the five pieces takes well under a millisecond of drawing; the upload follows on the next frame. The placeholder's front gets about 1.6 texture pixels per millimetre at that size, every piece of the stand-in jersey 1.58, of the stand-in T-shirt 1.9.

How the 3D view looks (cheap enough for a phone: no shadows, no environment map, one draw per mesh: the stand-in jersey is one mesh, the T-shirt one per piece):

- **Cloth shading** (`react/fabric.ts`): the garment's material stays a standard material (not metallic, both sides drawn, roughness 0.64: a broad soft highlight, neither plastic nor chalk) with a small shader patch. A model may carry baked ambient occlusion per vertex for both sides of the cloth (custom glTF attribute `_OCCLUSION`); folds, armpits, the hem and the collar are darkened by it (open cloth 1, fully occluded 0.38). Back faces are the **inside** of the garment: darker (0.62 where open, 0.3 in the folds), and coloured from a second, small texture (256 px, about 256 KB) drawn from the colour zones only, redrawn only when a zone colour changes. So no print shows mirrored through the neck opening.
- **Smooth sports polyester: the sheen and the micro-structure** (G3, `react/fabric-weave.ts`, `fabric.ts`; material and light only, no change to the models). E3g's 12 mm knit read as a sweater and is gone. The cloth is now smooth and even at the resting view and at a mid zoom: a smoother material than cotton (roughness 0.5, a soft broad highlight that follows the folds, neither plastic nor wet) and a soft sheen, colour x (1 - n.v)^3 x 0.3, added after the lights on the outside only, which lifts the edges in the cloth's own colour and adds nothing square-on, so the colour a customer picks shows true on the chest. Only at the closest zoom a very fine, shallow structure at about its real scale shows: a 32 x 32 tiling normal map, 4 KB, made by code (no image file), one tile covering 2.5 mm of cloth (`MICRO_TILE_MM`; the models' UVs are true millimetres, so the repeat per UV unit is the piece's millimetres over its UV width, over 2.5). Two structures: `interlock` (the default: tiny stitch legs, a column 1.25 mm wide) and `mesh` (a fine pinhole mesh, eyelets 2.5 mm apart), chosen per piece by the optional `surface` field of a piece in the product (pieces of one mesh show the first one's; the match jerseys use the default everywhere). Its depth is low on purpose (`microDepth` 0.6). It is off below 1.35 CSS pixels to the millimetre and complete from 1.8 (the resting view is 0.6 to 0.9, the closest zoom on the match jersey 1.9 to 2.9, phone to desktop), and per pixel the shader also fades it out where a tile is under five device pixels wide and removes it under three (`fwidth` of the tile coordinates): nothing shimmers or crawls when the garment turns or at a grazing angle. The hover mark still uses the emissive channel and is not touched.
- **Studio** (`react/studio.ts`): a sky light (0.8) and three directional lights that follow the camera, so every side is lit alike: a key from the front, above and a little to the right (2.6), a weaker fill from the left (0.55) and a rim from behind and above (1.3) that lifts the edges; a soft CSS gradient behind the canvas and a soft CSS shadow under the hem (override the background with `style.background`). Tone mapping is Khronos PBR Neutral, which keeps palette colours true under even light and rolls highlights off instead of clipping.

Pure helpers for the same mapping, on the `/design` entry: `pieceToUv`, `uvToPiece`, `pieceAtUv`, `zoneAtPiecePoint`, `zoneAtUv` (the zone under a tap on the model, from the hit's UV), `isInsidePiece`, `piecesByZone`, `pieceGeometry`; and on the root entry: `pieceTextureRect`, `pieceTextureScale`, `pieceToTexture`, `textureToPiece`.

## Match jerseys and the body (G3)

Our own match jerseys are the default product of the demo: `samples/products/match-jersey-vneck.json` and `match-jersey-round.json` (`?product=match-jersey-round`) with their models. They were made in Style3D Studio (9 sewn pattern pieces simulated on Style3D's male avatar, exported as GLB with the flat pattern as its UV layout) and go through the stand-ins' route: `npm run process:model -- <path to jersey.glb>` picks the source record `samples/models/match-jersey-<neck>.source.json` by the file's SHA-256 (the exports are in the git-ignored `build/style3d-preview/match-jersey-v2/`) and writes the model and the product, byte for byte the same on every run. Nine pieces, one mesh each (`front`, `back`, `sleeve_left`, `sleeve_right`, `side_panel_left`, `side_panel_right`, `collar`, `cuff_left`, `cuff_right`), one UV scale measured on the 3D surface (about 1081 mm per UV unit; the collar reads 3% and the cuffs 1% larger, as they are stretched on the body), outlines traced from the UV boundary, seams welded in one quantization frame so they stay closed, occlusion baked for both sides; 40,385 triangles and 674 KB (V-neck), 40,322 triangles and 673 KB (round neck). Colour zones: body front, body back, sleeves, side panels, collar, cuffs. Placements and print areas are placeholders in the source record. The garment keeps the avatar's frame (`output.keepPosition`) so the body lines up under it. The five sample templates have their own versions per product (`npm run generate:templates -- match-jersey-round`).

**V-neck and round neck.** The two products have the same piece ids, zone ids, placements and print areas, and the same frames for every piece except the collar (a round collar band is 492 mm long and 20 mm high, the V-neck's 545 x 22), apart from the sub-millimetre differences of a new simulation (outlines, UVs). A design made on one opens unchanged on the other; only items placed on the collar piece would not match (no sample template puts anything there). The front's print area, which starts 10 mm below the point of the V, is kept on the round neck for that reason (about 50 mm of printable cloth unused). A "neck" choice inside the editor would need a design field for the neck, a product with two models (or the product switch kept outside the editor), and the front's print area per neck: not built.

**The body.** A product may name a body model: `body: { url, format: "glb", frameAbove, frameBelow }` (optional; schema and validation in `design/schema.ts`; the T-shirt and the stand-in have none). It is only for looking at. `samples/models/body-male.glb` is made by `npm run process:body -- <avatar.glb>` (`scripts/process-body-model.ts`, plain functions in `scripts/model-prep/body.ts`, record `body-male.source.json`): the avatar's shoes, hair, scalp, body, face, teeth, lashes and eyes (tongue, tears and the eye's clear cover dropped, base-colour textures only, hair and scalp cut out rather than blended so they sort with the cloth), vertex data as integers: 902 KB, 35,192 triangles (the shorts cut included). In the canvas (`react/body-model.ts`, `BodyView` in `DesignCanvas.tsx`) it is loaded after the garment, in a scene object of its own that no ray hits: tapping, hovering, dragging, the pattern texture and the fabric never see it; a failed load shows no body and no error. It is lit by the same studio. The skin does not show through the cloth: the jersey was simulated on this avatar and stands off it, and nothing more was needed (checked front, back, three-quarter and at the closest zoom on the collar). The resting view is set by the product's data, not by the loaded model, so it does not move when the body arrives: the garment's box plus `frameAbove` metres (head and neck) and `frameBelow` metres under the hem, shown the way the garment was (`FRAME_FILL`); the closest zoom stays as close to the garment as without a body (`frameInFreeArea`'s `garmentSize`). The canvas prop `showBody` (default true) hides it; the view controls have a button to hide and show the person (G4; one more round button above the zoom, only for a product with a `body`; remembered for the browser session in `sessionStorage`; hidden where the zoom buttons are hidden), and with the person hidden the resting view is the garment alone, framed as it was before the body existed. **The briefs** (G4): the avatar's grey briefs are painted in its body texture and read as underwear below the hem, so `body-male.source.json` has `shorts` (`material`, `colour`, `roughness`, `minY`, `maxY`, `maxAbsX`): the script cuts the body mesh straight through its triangles at `minY` (`clipAtY`, `scripts/model-prep/body.ts`) and the band between `minY` and `maxY` within `maxAbsX` of the middle becomes a mesh of its own, `Mark_Shorts`, with a plain colour (dark navy, `#1c2230`) and no texture. Change the look by editing the record and running `npm run process:body`. **The avatar belongs to Style3D's program and its terms for showing it publicly are not checked: it is a development stand-in, to be cleared or replaced before any public deployment** (`samples/models/body-male.LICENSE.txt`, repeated in the source record). No credit line is shown for it.

## Adding a garment (AG1)

A garment made in Style3D comes into the editor with one command, run in `packages/editor` (the contract is `docs/contracts/garment-pipeline.md`):

1. Put the garment's folder in the repository: `garments/<handle>/garment.json` (the sheet: name, prices, team colours and the other store facts; `<handle>` is lower-case letters, digits and hyphens and must be the folder's name). The Style3D export goes in the same folder (it is git-ignored) or anywhere, named with `--export`. Export it as GLB in metres, Y up, front +Z, the garment alone, one surface per pattern piece, the flat pattern as one 0 to 1 UV layout, each piece its own mesh named after the piece.
2. Run `npm run add:garment -- <handle> [--export <file>]`. It checks the sheet (a mistake is refused with a message naming the field), then:
   - works out `samples/models/<handle>.source.json` from the export, when there is none: one piece per mesh with a tidy id (`front_L_front` becomes `front_left`), a colour zone per piece from its name (`scripts/add-garment/rules.ts`, a table: cuffs, waistband, collar, hood, sleeves, pockets, hem, placket; anything else is `body`), the front and back pieces (by the direction the cloth faces), placeholder placements, print areas and smallest sizes, `simplify` when the mesh is over 40,000 triangles, and the team colours from the sheet. **That file is the place to tune the 3D details by hand**: the command keeps it on every later run (`--fresh` works it out again, and makes the templates and the pictures again);
   - makes the model and the product definition (`samples/models/<handle>.glb`, `samples/products/<handle>.json`) with `scripts/process-stand-in-model.ts`, named the record with `--record`;
   - makes the templates `samples/templates/<handle>/` ("Plain", and "Contrast" when there is more than one zone) from the product definition (`scripts/generic-templates.ts`), when there are none;
   - makes the pictures when one is missing (or with `--pictures`): the chooser's `samples/pictures/<handle>.png` and the store's `samples/pictures/products/<handle>-front.webp` and `-back.webp`. It starts the demo on port 5186, renders in a headless Chrome and stops the demo again; a garment whose pictures exist under other names (the trousers' `trousers-*.webp`) keeps them;
   - writes the garment's entry in the registry `samples/garments.json` (the store and the designer read it). The demo's garment chooser and its picture page read it too, so a new garment needs no code.
3. A step that fails stops the command with exit code 1 and names the step. Running it again changes only what its inputs changed.

Look at the result in the demo (`npm run dev`, then `?product=<handle>`), then tune `samples/models/<handle>.source.json` (placements, print areas, zones, `simplify`) and run the command again: it makes the model and the definition from your record, and keeps the templates and the pictures until you ask for them with `--fresh` or `--pictures`.

## Wide leg trousers (T1)

Our own wide leg trousers are the first garment that is not a top: `samples/products/wide-leg-trousers.json` (product id `wide-leg-trousers`, name "Wide Leg Trousers") with `samples/models/wide-leg-trousers.glb`, made by the match jerseys' route: `npm run process:model -- <path to trousers.glb>` picks the record `samples/models/wide-leg-trousers.source.json` by the file's SHA-256 (the founder's Style3D export, in the git-ignored `build/style3d-preview/wide-leg-pants/web-export/`; woven cotton lawn, balloon legs gathered into a cuff, a flat band at the front, an elastic band at the back, side pockets; size M: waist 28 in relaxed, 46.5 stretched, length 40) and writes the model and the product, byte for byte the same on every run. The avatar export beside it (`trousers_on_avatar.glb`) is never used or copied.

- **Ten pieces**, one mesh each, from the source's ten meshes (one surface per piece, no thickness): `front_left`, `front_right` (459.1 x 941.9 mm), `back_left`, `back_right` (479.0 x 1030.3), `side_left`, `side_right` (the pocket side pieces, 58.0 x 166.2), `waistband_front` (356.0 x 38.0, flat), `waistband_back` (825.0 x 38.0, elastic) and `cuff_left`, `cuff_right` (406.0 x 25.0). The UV layout is measured against the 3D surface as for the jerseys: one scale, 1915.7 mm per UV unit, every island within 0.7% of it; 1.05 texture pixels per mm at 2048 (the pieces are large: the jerseys get 1.84; use `textureSize` 4096 where print detail matters, as the pictures page does). **Each outline agrees with the designer's DXF**: the traced outline of each piece, put on the DXF's piece (the DXF is in Y up, so the piece is flipped; found by trying the eight turns and mirrors and keeping the best), is within 0.86 mm of it at its worst (Hausdorff distance, in both directions, on points 0.5 mm apart; 0.01 to 0.11 mm on eight of the ten pieces, 0.86 mm on the two back panels), well inside 2 mm; widths and heights agree to 0.1 mm (`src/test/wide-leg-trousers.test.ts` holds the DXF sizes).
- **Fewer triangles** (`simplify` in the record, `model-prep/simplify.ts`): Style3D simulated on a mesh of 5 to 8 mm, 178,000 triangles in the outer surface. The processor now can merge triangles by quadric error inside each piece (edge collapse onto a neighbour: no vertex is moved or invented, every vertex of a piece's edge is kept, so the seams, the outline and the weld work unchanged; a collapse is refused if it would flip a triangle in 3D or in the flat layout or break the mesh into non-manifold). With `maxErrorMm: 3` the model has **37,243 triangles in 637 KB** (the jerseys: about 40,000 in 670 KB; the first, unsimplified try at 0.6 was 92,885 and 1.53 MB). The elastic back band is gathered: its area on the model is 7% under its flat pattern's in the source and 10% under after the simplification, which smooths its small ruffles (the test allows 12%). Measured against the full surface (every third vertex of the source), a vertex lies within 0.14 mm of the simplified surface on average, 0.68 mm at the 99th percentile and 2.4 mm at worst, so the resting view shows no difference (the garment is about 1 m high on a stage of 500 px). The records of the jerseys and the stand-ins have no `simplify` and no `orientation`: their outputs are byte for byte what they were (checked by running the processor on both jerseys' sources and `git status`).
- **Zones**: `body` (the four leg panels and the two pocket side pieces), `waistband` (both bands) and `cuffs` (both cuffs). All start as the palette's Cream (`placeholder-cream`, #F2EBD9, 2.1 away from the sample's #FBF4E4 by CIEDE2000, below the 2.3 that counts as a noticeable difference; the palette is a placeholder and not changed). The team colours are cream and navy, so a new text or logo is readable.
- **Alone, no body**: the product has no `body` and the garment is centred and stood on Y = 0 (no `keepPosition`). The cloth is double-sided and drawn from both sides as everywhere: seen through the waist or a cuff, the inside is the cloth's inner side, in the zone colour and darker (the canvas's back-face shading: 0.62 where open, 0.3 in folds; the baked occlusion is for both sides), never a hole or black.
- **No player name, no number**: the two placement presets are `left-thigh` and `right-thigh`, on the front of each leg's front panel, 380 mm below the waistband (below the pleats at the pocket and waist), taking `crest`, `sponsor`, `graphic`, `text` and `team-name`, at most 120 x 80 mm, in a print area of 340 x 420 mm per panel (placeholders). The mark follows the folds of a balloon leg; the centres were chosen by measuring how much the cloth's normal turns in a window. Nothing in the editor, the team list or `validateProductDefinition` needed to change for a product without name and number presets: the Players tab is the team list (sizes, and "Add names for the bag labels"), the name-and-number switches simply are not offered (`playerSwitches` returns none), and carrying a jersey design onto the trousers keeps the team name (at the thigh) and asks before leaving the player name, number and back text behind. What stays jersey-shaped is words: the editor's wording says "shirt" in about forty sentences ("Printed the same on every shirt"); the host overrides them with `wording`. The host passes `teamList.noun` ("trousers", "trousers") and `teamList.sizes` (the trousers' own sizes; the demo uses the default list).
- **Cloth look**: the product definition cannot ask for a matt woven look. A piece's `surface` is `interlock` or `mesh`, both knit micro-structures (and only at the closest zoom), and the fabric's roughness and sheen are the editor's, set for the polyester jerseys (roughness 0.72). Left as it is; a woven material is its own task.
- **Pictures**: `trousers-front.webp` and `trousers-back.webp` in `samples/pictures/products/`, and the chooser thumbnail `samples/pictures/wide-leg-trousers.png` (162 x 162, a crop of the editor's stage); see "Product pictures of our own garments (G5)".

## Stand-in models

The demo opens on our own match jersey (see "Match jerseys and the body" above); with `?product=stand-in-jersey` it shows `samples/models/stand-in-jersey.glb` with `samples/products/stand-in-jersey.json`, and `samples/models/stand-in-tshirt.glb` with `samples/products/stand-in-tshirt.json` on request. They are **stand-ins**: real garments so the editor can be judged on something that looks like clothing, until our own pattern-based models (from our pattern maker and 3D artist) arrive and replace them, again by changing only those files.

Both are made by one script from two source records (data): `samples/models/stand-in-jersey.source.json` and `samples/models/stand-in-tshirt.source.json` hold the source's URL, licence and SHA-256, how to read it, and the mapping from its geometry to our pattern pieces and colour zones. Download the source file (it is not in the repository), then from `packages/editor` run `npm run process:stand-in -- <path to the .glb>`. The script picks the record whose SHA-256 matches the file and refuses any other file. It reads the file as data only (its own strict GLB reader, `scripts/model-prep/glb.ts`) and rewrites the GLB and the product definition. Rerunning it on the T-shirt's source gives the committed files byte for byte.

### Stand-in football jersey

- **Where it comes from:** "Jersey Patterns 3D Free" by Wearable3D (https://sketchfab.com/Wearable3D), https://sketchfab.com/3d-models/jersey-patterns-3d-free-a6b7401510484ee1b375c02f97f14e86, licensed under **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/). CC BY asks for credit wherever the work is shown: the demo shows a credit line over the 3D view, the notice with what we changed is `samples/models/stand-in-jersey.LICENSE.txt`, and the credit is in the GLB's `asset.copyright`. A store page that shows this model needs the same credit.
- **What it is:** a short-sleeved V-neck football jersey with a collar band and stripe, cuffs and cuff stripes, and leaf-shaped side panels with four stripes each: 27 pattern pieces, 103,266 triangles, **one mesh (one draw call)**, 1.69 MB. Front 670.9 x 718.0 mm (it wraps round under the side panels), back 491.4 x 719.7 mm, sleeves 371.2 x 212.2 mm, side panels 151.5 x 330.4 mm. On the model: 103 cm round the chest 25 mm below the armholes (a men's M), back 72 cm from the neckline with the collar, sleeves 23 cm with the cuff.
- **Zones:** body front, body back, sleeves, side panels, collar, collar stripe, cuffs, cuff stripes, side stripes. Every zone is whole pieces (the trims are their own geometry), so no piece has regions. The thin strips of the main fabric between the trims (2.5 mm between cuff and cuff stripe, 2.6 mm in the collar, two strips between the side stripes) follow the sleeves, collar and side panels.
- **What the source is, found from the data** (the script prints this evidence):
  - Sketchfab merged everything per material into five meshes, in centimetres with Z up (a root node turns them to Y up). `Object_0` (98,890 triangles) is the cloth's **outer** layer: rays from it along its normals hit cloth 0.3% (front, back) to 64% (the strips under the arms, which hang close) of the time, against them always (the inner copy is 0.49 mm behind). `Object_1` is the inner copy (its triangles face the other way in UV; its rays hit cloth 95 to 100% along its normals, always against them). The trims' two layers in `Object_3` split the same way (outer 5 to 49%, inner 88 to 100%). `Object_2` (31,032 triangles) is the **edge strips** between the two: 3D area but no UV area. `Object_3` holds **both layers of the trims** in one mesh (14 islands each), `Object_4` their edge strips.
  - The UVs are a 0 to 1 layout of the sewing pattern, 13 islands of main fabric and 14 trims, not millimetres. Measured against the 3D surface (median of 3D edge length over UV edge length, per island), the layout uses **one scale, 1609.9 mm per UV unit**: front, back and side panels within 0.3% of it, sleeves +2.3 and +2.7% (stretched over the arms), so every piece is re-expressed in millimetres with it. Thin trims deviate more (collar stripe +9.6%: it is stretched round the neck) but do not decide.
  - The trims are **sewn in**, edge to edge with the main fabric, not laid on top: no kept surface has other cloth within 0.2 mm in front of or behind it (the script refuses a file where one has), so nothing flickers. Their islands' boxes overlap the sleeves' and side panels' boxes in the source layout (they are curved strips), so every piece gets its own area of the texture.
- **How it is made** (`input.uv: "normalised"`, pieces found by a UV point inside each island): keeps the outer layer of each island; turns Z-up centimetres into Y-up metres through the node transforms; measures the UV scale (`model-prep/scale.ts`); puts each piece in the editor's frame and traces its outline; packs the pieces at one scale (1.576 texture pixels per mm at 2048) with the skyline packer, which fits the thin strips 7% tighter than shelves; checks the orientation (front +Z, wearer's left +X) and that no surface lies on another; welds 1,650 seam vertex groups (moves up to 0.44 mm); bakes occlusion (about 2.5 minutes); joins all pieces into one mesh and stores the vertex data as integers with KHR_mesh_quantization (`model-prep/quantize.ts`, read by Three.js's GLTFLoader without a decoder): 16-bit positions (to 0.01 mm), 8-bit normals, 16-bit UVs. 2.55 MB as floats, 1.69 MB as integers.
- `src/test/stand-in-jersey.test.ts` checks the committed files: true millimetres (a 100 mm square on the front, a sleeve and the back, and 100 mm lines on a side panel, are 158 texture pixels and 95 to 105 mm along the cloth), one scale, the chest, UVs inside outlines, closed seams, no surface on another, no bleeding, every zone shown, size.

### Stand-in T-shirt

- **Where it comes from:** "Garment 3D" by Prashant Verma, https://github.com/prashant3285/garment, file `shirt.glb` ("GLB exported from CLO"), MIT License, Copyright (c) 2021 Prashant Verma. The licence notice, with what we changed, is `samples/models/stand-in-tshirt.LICENSE.txt`; the copyright is also in the GLB's `asset.copyright`.
- **What it is:** a short-sleeved V-neck T-shirt in A-pose, seven pattern pieces (front, back, two sleeves, three neck-band strips), one mesh each, 43,138 triangles, 1.06 MB. Front 520.4 x 712.6 mm, back 522.2 x 738.7 mm, sleeves 417.8 x 182.7 mm (about 103 cm round the chest: a size L).
- **Zones:** body front, body back, side panels (front and back, from the underarm down), sleeves, sleeve ends (a band along the hem) and the neck band.
- **How it is made** (pieces are whole source meshes, `sourceMesh`):
  - keeps the **outer** surface of each piece. CLO exports cloth with thickness: two layers a fabric's thickness apart plus an edge strip. Rays cast from each layer show which side faces open space (from the outer layer, 0 to 16% of rays along its normal hit cloth, against it 100%; from the inner layer 97 to 100% either way);
  - reads each flat piece from the UVs, which CLO writes in millimetres of the flat pattern, and traces its outline from the UV mesh's boundary (lines only, within 0.1 mm);
  - packs all pieces into one texture at **one scale** (1.903 pixels per mm at 2048, shelf packing), 2/128 of the texture apart so each piece's bleed has room;
  - sets every vertex's UV from its piece millimetres through the product definition, welds the seams (sewn vertices up to 0.5 mm apart), smooths normals across them and bakes occlusion for both sides (about 35 s);
  - writes one plain material, no textures, 16-bit indices, float vertex data.
- `src/test/stand-in-model.test.ts` checks the committed files.

The plain functions behind both are in `scripts/model-prep/` with unit tests: `glb.ts` (reading, node transforms, units), `shells.ts` (shells, layers and edge strips, finding an island by a UV point), `scale.ts` (the UV scale from the 3D surface), `frame.ts`, `outline.ts`, `regions.ts`, `packing.ts` (shelf and skyline), `mesh3d.ts` (rays, seams, normals, occlusion), `assemble.ts` (orientation, one mesh), `quantize.ts`. The outlines are the source pieces' **sewing lines** (no seam allowance). They are fine for placing artwork; production cut files will come from our own patterns.

## Placeholder model

The script-generated placeholder below stays as a second sample: the unit tests use its simple, known shapes, and the demo still shows it with `?product=placeholder-jersey`. Nothing shows it by default.

`samples/models/placeholder-jersey.glb` (about 190 KB) is generated by `scripts/generate-placeholder-jersey.ts` with `@gltf-transform/core`: procedural geometry, no third-party model or texture, so there is nothing to attribute. It is built **from the pattern pieces** in the product definition: each piece becomes one mesh named as its `mesh`, whose rows wrap the piece's outline round a simple body (each row of the flat piece becomes a ring or half ring as long as the row is wide, with points spread by arc length, so 1 mm on the piece is about 1 mm on the model). Every vertex's UV is its own point on the flat piece mapped into the piece's UV rectangle, so a point in piece coordinates lands at a known place on the garment. The model has one white material and no textures. Tests check that every mesh's UVs lie inside its own piece's outline and that every zone shows on the model.

## Layers on the model (step E2)

### How layers are drawn

`drawPatternTexture` draws the zones of every piece, then the design's layers bottom to top (`texture/layers.ts`), each in its piece's millimetre-to-pixel transform, translated to the layer's centre and turned by its rotation, and **clipped to the piece's outline**. The same function draws the flat view, so the demo's close-up and (later) proofs show exactly what the model shows.

The text layout rule, which proofs and production files must repeat:

- the line is drawn as text by the browser's text engine (it shapes Arabic and Urdu and orders mixed text inside the line by the Unicode bidi algorithm), with the paragraph direction this package resolves (`direction`, or the first strong letter for `auto`; number layers are always left to right);
- at `fontSize` mm per em, vertically centred on the box (CSS "middle" baseline), anchored at the box's start edge, centre or end edge by `align`;
- a line wider than the box is shrunk evenly to the box's width; it never wraps and is never stretched;
- the font stack is the layer's font, its `fallbackFontIds` in order, then `sans-serif` (`layerFont`);
- an **outline** (`outline.width` mm) is a stroke round the glyphs, twice the width wide with round joins, drawn under the fill, so `width` mm show outside the letters; the letters and their outline fit the box together, so the outline stays inside the box; when a long line is shrunk, the outline shrinks with it (it follows the size the letters are drawn at, E3a-2), but never below `MIN_OUTLINE_MM` (1 mm) or its own width when thinner (`fitLine`);
- `drawPatternTexture` reports for each text and number layer whether it was shrunk and by how much (`textFits`, also in `onTextureDrawn`): the interface says "long names get smaller" from it (N12).

**Shapes** are drawn with the zones, piece by piece, after the zone regions and before every layer, clipped as the regions are: to the outline in the flat view, to the piece's area plus its margin in the texture (so seams bleed in the shape's colour, and nothing reaches another piece).

Logos and clipart are drawn as large as fits inside the box, keeping the image's proportions, centred. An image not loaded yet is drawn as a grey placeholder and listed in `missingImages`. The selected layer can be outlined (`selectedLayerId`, editor view only; never for proofs).

`drawMs` measures recording the drawing calls; browsers may rasterise text later (at upload), so it understates the full cost. No phone measurement has been made yet (E5).

### Fonts

Fonts are data: `samples/fonts/placeholder-fonts.json` (schema `schema/font-catalog.schema.json`) lists three placeholder fonts, each with the scripts it covers, its fallbacks and its licence (SPDX id, copyright line, npm package):

| Font | Package | Licence | Use |
| --- | --- | --- | --- |
| Oswald 700 | `@fontsource/oswald` | OFL-1.1 | names (Latin); falls back to Noto Sans Arabic |
| Graduate 400 | `@fontsource/graduate` | OFL-1.1 | varsity numbers (Latin digits); falls back to Noto Sans Arabic |
| Noto Sans Arabic 700 | `@fontsource/noto-sans-arabic` | OFL-1.1 | Arabic, Urdu (and Latin) |

**The interface fonts of the demo page** (E3d, decision D4 of `docs/design/07-editor-review.md`): the demo page loads the store's two interface faces so the founder judges the real look. They are the host's, not the package's (decision 009: the host provides the interface fonts; the package names them in `--font-heading` and `--font-body` with system fallbacks). Only the Latin subset of the weights the stylesheet uses is imported (`demo/main.tsx`).

| Font | Package | Licence (checked in the package's `LICENSE` and upstream, 17 Nov 2026) | Weights in the demo |
| --- | --- | --- | --- |
| Barlow Condensed | `@fontsource/barlow-condensed` | OFL-1.1, "Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow)" (upstream `OFL.txt`) | 700 |
| Inter | `@fontsource/inter` | OFL-1.1, "Copyright (c) 2016 The Inter Project Authors (https://github.com/rsms/inter)" (upstream `LICENSE.txt`) | 400, 500, 600, 700 |

The editor does not ship font files: **the host declares the faces** (the demo imports `@fontsource/<name>/<weight>.css`; the packages are dev dependencies of this package for the demo). `DesignCanvas` then makes sure text never stays in a fallback silently: a `FontWatcher` asks the font set (`document.fonts` by default) to load each family of each layer for that layer's characters, redraws the texture when faces arrive or fail, and reports `{ loading, missing, failed }` through `onFontStatus`, where `missing` names a family no face was declared for. `loadDesignFonts(fontSet, design)` waits until nothing is loading, for proof renders.

### Logo uploads

The host supplies the upload function; the editor never knows where files go:

```ts
import { uploadLogo, newLogoLayer, addLayer } from "@fitmyoutfit/editor";

const result = await uploadLogo(file, {
  upload: async ({ bytes, mediaType, width, height, fileName }) => ({ assetId: await storage.put(bytes, mediaType) }),
  // limits: DEFAULT_UPLOAD_LIMITS (data), decode: decodeWithBrowser (default)
});
if (result.ok) design = addLayer(design, newLogoLayer(product, { id, pieceId, asset: result.asset }), { product });
// result.issues: [{ code, severity: "error" | "warning", message }] to show
```

`<DesignCanvas assetUrl={(asset) => url}>` then says where to load each asset's image from (with CORS: a cross-origin image without it would stop the texture from uploading). `createMemoryAssetStore()` plays the host in the demo and tests.

A JPEG with an EXIF Orientation of 5 to 8 (a phone photo held upright) is stored as it is and referenced at the size it is seen at: its header gives `orientation`, `uprightSize(header)` the turned size (E3c).

The checks (plain functions on the `/design` entry, no DOM, so the backend runs the same ones on the same bytes; limits in `DEFAULT_UPLOAD_LIMITS`, placeholders until the factories' print specifications arrive). **Errors block the upload, warnings do not.**

| Check | Rule | Limit (data) | Kind |
| --- | --- | --- | --- |
| File type | by the file's signature, never its name or declared type: PNG, JPEG, WebP. A GIF, PDF, HEIC, SVG or text file renamed to `.png` is refused and named | `acceptedTypes` | error |
| Damaged | header missing or cut short, no image data, or (in the browser) the file does not decode or decodes at another size than its header says | | error |
| File size | checked before the file is read | `maxFileBytes` 10 MB | error |
| Dimensions | longest side, total pixels, smallest side | `maxSidePx` 8000, `maxPixels` 40 M, `minSidePx` 16 | error |
| Animation | animated PNG or WebP (only one frame would print) | | error |
| Transparency | JPEG, or PNG/WebP without alpha (from the header); else the decoded pixels: fewer than 25% of the edge pixels transparent | `transparentAlphaMax` 16, `minTransparentEdgeShare` 0.25 | warning: "will print as a box" |
| Resolution | pixels per inch at the size the logo is placed (drawn) at; recalculated from the layer after every resize (`logoLayerWarnings`), from the design data alone | `minDpi` 150 | warning |

**SVG is not accepted for uploads.** A solid check (no scripts, no event attributes, no external or `javascript:` references, no `foreignObject`, no entity tricks, CSS `url()` and `@import`) needs a real XML parser and an allow-list sanitiser that behaves the same on the server; a hand-written pattern check would not be solid, and a strict allow-list would refuse most Illustrator and Inkscape exports anyway. Customers upload PNG, JPEG or WebP; curated clipart may still be SVG.

### Dragging on the model: pointer to piece millimetres

With `onLayerDrag`, a press on a layer drags it instead of turning the garment. A capture-phase listener on the canvas's parent sees the pointer before the orbit controls. The pointer is cast as a ray into the scene; the first hit gives the mesh and the UV at that point; `pieceAtMeshUv` finds the piece of that mesh whose UV rectangle holds the UV and turns it into the piece's millimetres (the inverse of the linear piece-to-UV map). `layerAtPoint` picks the topmost layer whose turned box (plus `touchSlopMm`) holds the point. During the drag the layer keeps its grab offset, moves only while the pointer is on its own piece, and its centre stays inside the piece's box. Moves are sent at most once per animation frame, between a `start` and an `end` (or `cancel`). A press while another pointer is down (orbit, pinch) is left to the orbit controls; a second finger during a drag cancels the drag (E3c). The ray is cast through a bounding-volume hierarchy of the mesh once it is built (E3c).

### Undo and redo

`state/history.ts` is a plain immutable history over any value: `commit` records a step; a gesture (`beginGesture`, `updateGesture` for every pointer move or slider value, `endGesture`) records **one** step from its start to its end, or none if nothing changed; `undo` and `redo` end an open gesture first; equal values (`sameJson` for designs) are never a step; at most `limit` (200) steps are kept. `useDesignHistory` wraps it for React. Selection is not part of the history (it is not part of the design). Every step can carry a **label key** (`commit(next, label)`, `beginGesture(h, label)`; the keys are `EDIT_LABELS`: "zone-colour", "template", "move" ...), and `undoLabel` and `redoLabel` say what the next undo or redo changes, so the interface can announce "Undone: Body colour" in its own words (N18).

## Team colours, roles, templates and the palette (step E3a)

All plain functions on the `/design` entry (no React, no Three.js), except the thumbnails (root entry, any 2D context).

**Team colours** (06-editor 4.2): `setTeamColor(design, role, colour | null)` sets Main, Second or Accent (null removes the Accent; what followed it keeps its colour) and recolours every follower; `swapTeamColors(design)` swaps Main and Second across the kit; `setZoneTeamColor`, `setShapeGroupColor` and `teamColourValue(design, role)` (a fill or outline that follows a team colour) make things follow. Each is one document change, so one undo step.

**Roles and presets** (4.5): `setTeamName`, `setSamplePlayer`; `designForPlayer(design, { name, number })` is the roster preview's swap (Latin, Arabic and Urdu names in NFC; English, Arabic or Urdu digits under the jersey number rule). `findLayers(design, { role, preset, pieceId, kind })` and `findRoleLayersOnSide(design, product, "player-number", "back")` answer "which item is the player's number on the back" from data. `setRoleSlot(design, role, preset, on, { product, fonts, style })` is a Players switch (on: a layer in the style of the role's layer already on the kit; off: removed, the value kept). `placeAtPreset` is a "Where" chip; `setSizeStep` (Small 0.8, Medium 1, Large 1.25 times the preset's font size) and `setOutline` (Thin 3%, Medium 5%, Thick 8% of the font size, at least 1 mm) are the style controls.

**Templates** (4.1, N2; `template.ts`, `samples/templates/<product>/`): a template gives every zone a team colour role or a fixed palette colour, carries shapes with colour roles and groups, and places the role slots at presets with their style (font and colour always; outline and size only if it sets them). `applyTemplate(design, template, { product, fonts, previous })` keeps the team colours, team name, logos and free text with their presets, the sample player, the coach's own slot switches and the style choices the template leaves open; it changes the zone colours, the shapes, the slots' positions and the fonts and colours the template sets. `previous` (the template the design has) lets it tell the coach's switches and outlines from the old template's. An Accent role falls back to Second (or the template's `accentFallback`) when the team has two colours.

The sample templates are **placeholders we drew** from generic sports shapes, generated by `scripts/make-sample-templates.ts`: the jersey has Classic, Hoops, Vertical stripes, Sash and Chevron; the T-shirt Plain, Contrast sides and Chest band. Hoops and the chest band are lines of **equal body height measured on the committed 3D model** (each piece's vertices give their piece millimetres and their height), so their edges meet at every seam, front to side panel to back; the gap between hoops is centred on the chest name's measured height. Since E3a-2 every one is readable in both sample colour sets (a test checks): Hoops and Vertical stripes carry a plain back panel (group `panel`) behind the player's name and number, Vertical stripes a plain chest band (group `band`) behind the team name, and the Sash puts the team name on the upper back (across the sash, half of it vanished).

**Thumbnails** (N13): `drawTemplateThumbnail` draws a template's front piece flat (kept for tests and flat views). The **cards** the interface shows are `drawTemplateCard` / `drawDesignView`: the garment as the 3D model shows it (see "The camera and the cards").

**Palette and the colour-code match** (4.3, N14): a palette (`samples/palettes/placeholder-palette.json`, `validatePalette`) lists colours with families, a `common` order for the start card, and `printTested`. The sample palette is 30 placeholder colours in the specification's seven families and says **not print-tested**. `matchColourCode(palette, input)` reads 3 or 6 hex digits (with or without `#`), finds the nearest palette colour by **CIEDE2000** (`colour.ts`, written by hand: sRGB to CIELAB with D65 as Bruce Lindbloom publishes it, and the formula checked against all 34 test pairs of Sharma, Wu and Dalal 2005), and returns the difference, the match level (`very-close` up to 2, `close` up to 6, `different` above, `DEFAULT_MATCH_THRESHOLDS`) and the value to apply: the palette colour, with `requested` beside it. An invalid code is refused with `code: "invalid-code"`.

**Readability** (N15): `itemReadability(product, design, layerId)` judges an item against **every colour under it** (E3a-2; E3a-1 looked only under its centre): its area is the layer box's width and the letters' height (`INK_HEIGHT_EM` of the font size, plus the outline), turned with the item and sampled about every 4 mm (`readabilityArea`, `readabilitySamples`, `backgroundsUnder`). It passes when the fill reaches 3:1 (`READABILITY_MIN_CONTRAST`) on every colour under it, or when the fill reaches it on none and the outline does on all (outlined letters); letters that show on one colour and vanish on another (a name across a sash) fail as `mixed`. `readabilityRemedy` gives the one-tap fix, which always passes when the palette is given (E3c): team colours first (letters, then an outline), then the palette's best colour (white or black); with `prefer: "outline"` (the coach chose the letters) an outline first. `makeReadable` applies it to every failing item when a design is applied. `outlineColourFor` picks a default outline colour that shows against both the letters and the garment.

## Deliberately left for later

- Dragging items in the flat view (selection by tapping and moving by presets and fine-tune work).
- Warning badges on the model for items that are not selected (the selected item's badge sits beside its handles; "On this kit" and the Done panel list them all).
- Occlusion for handles (an item hidden behind a sleeve still shows its handles if it faces the camera).
- The print-tested palette and the designer's templates (inputs from the founders and the graphic designer): the placeholders are data and are replaced by files only.
- Product capabilities by decoration method (4.9). The factories' real print areas.
- Font metrics for a maximum length per field (E4); the text layout above (shrink to the box) is where they plug in. Curved or arched text and multi-line text.
- Roster preview (E4): the swap exists (`designForPlayer`); the player list, previous and next, and the per-font maximum lengths do not.
- Proof renders (E5): draw with `drawPatternTexture` after `loadDesignFonts`, refuse when `missingImages` is not empty, and never pass `selectedLayerId`.
- SVG logo uploads (see "Logo uploads"); a malware scan of uploads (M4).
- Migrations other than version 2 to 3 (version 1 is refused with a clear message).
- Mirrored or rotated pieces in UV space, per-layer visibility or locking (shapes carry `locked`; layers do not).
- Saving, design versions ("every save creates a new version") and share links: backend concerns. `schemaVersion` is the format version only.
- Thinning the stand-in jersey's mesh (103,266 triangles; the simulation mesh is far denser than a phone needs) and compressing the T-shirt's (1.06 MB as floats; quantising it as the jersey's would save about a third). Thinning needs a mesh simplifier (meshoptimizer's, for example), which is a new dependency. Performance tuning for mid-range phones. The component renders on demand (`frameloop="demand"`) and caps the pixel ratio at 2, but no phone measurements have been made. If phones struggle, pass `textureSize={1024}` (a quarter of the memory).


## The team list after the review (G4)

What the reviewer of the team list (QA20) found, and what changed:

- **Undo and redo while the list is signed** do nothing (see "The signed list" above); tests run the shell in a DOM (`ui/shell-list.test.tsx`, flat view): a paste is one undo step, and typing, a multi-line paste, the line menu, moving a line, undo and redo are all refused while locked.
- **Field lengths**: Name 200, No. 8 (the package reads 40), Size 40 characters (`FIELD_MAX`, the package reader's limits).
- **The saved list is never dropped whole for one bad line.** `readSavedListWithNotes(saved, { productId, limits })` returns `{ lines, notes }`: it keeps the lines it can, cuts a text over its limit (`field-cut`), resets a value of the wrong type (`field-reset`: a fraction count, a flag that is not a boolean, a repeated id), leaves out a line that is not an object or is over the line limit (`line-left-out`, with its place in the saved list), and returns an empty list with a `not-usable` note for something that is not a list, another version or another product. `readSavedList` is the same without the notes. The shell tells the host once, when it opens: `teamList.onReadNotes(notes)`.
- **Numbers already taken** (a late joiner's add-on order): `teamList.taken = [{ number, source: "first-order" | "add-on", orderId?, name? }]` goes to the package's check, so `number-taken-first-order` and `number-taken-add-on` show beside the line like any problem (after its number field was left, or with "Next to fix" and Done).
- **The server's shapes**: the mappers are in `@fitmyoutfit/team-rules` (`lineToContract`, `linesFromContract`, `problemFromContract`, `analysisFromContract`, `summaryFromContract`, `limitsFromContract` and their pairs; see its README).
- **The Done panel** says "Your design has nothing to check." (not "Nothing to check. Your kit looks ready.") while the list has lines to fix or is short of the minimum.
- Smaller: "Paste a list" and "Sort" are 20 px apart; the player chip may be 272 px wide; the digit conversion uses the package's digit systems; names sort with a fixed locale (`Intl.Collator("en")`), not the browser's; Enter in the Size field of the last allowed line leaves the field; pasted text over 200,000 characters is cut and the paste view says so. **Not done: W-TL58** (a letter the font lacks): it needs the glyph coverage of each font (data in the font catalogue, or a probe in the browser), a problem code (the package's list of codes, which this round did not change) and wording.

## The garment chooser (G4)

Inside the designer the customer can change the garment: from the start card ("Garment: Jersey, V-neck", Change) and from the product's name in the top bar (a button with the garment's name on a desktop, an icon beside Redo on a phone). It opens a sheet like the Done panel (a phone's rises from the bottom, a desktop's is 400 px on the right): one card per garment, a chip for each member of a group, so the other neck of the jersey is one tap.

**The host's part (data and callbacks; the editor fetches nothing):**

```tsx
<EditorShell
  key={product.id}                       // the host starts the editor again on the new garment
  product={product} initialDesign={design} productName="Jersey"
  garments={[
    { id: "match-jersey-vneck", name: "Jersey, V-neck", group: "jersey", groupName: "Jersey", variant: "V-neck", picture: "/pictures/vneck.png", product: vneckDefinition },
    { id: "match-jersey-round", name: "Jersey, round neck", group: "jersey", groupName: "Jersey", variant: "Round neck", product: roundDefinition },
    { id: "stand-in-tshirt", name: "T-shirt", product: tshirtDefinition },
  ]}
  garmentId={product.id}                 // the one being designed (default: the product's id)
  onChooseGarment={(change) => { /* save the old design, load the new product, remount */ }}
  startNotice={notice}                   // change.notice, handed back to the new editor
/>
```

`garments` with fewer than two entries, or without `onChooseGarment`, offers nothing. `picture` is optional (without it the card shows the editor's shirt icon; the editor's own rendered thumbnail of another garment would need that garment's model loaded, so it is not used). `product` is optional: with it the editor works out what would be left behind and asks first; without it the host is called with the design as it is and carries it itself with `carryDesign`.

`onChooseGarment(change)` gets `{ garmentId, design, samePattern, leftBehind, teamList, notice }`: `design` is the design carried over to the new garment (`carryDesign`), `teamList` the list as it stands with the new product's id (and what the carried design prints), `notice` the editor's own sentence, `leftBehind` how many items had no place, `samePattern` whether everything was kept. The host saves the old garment's design first (it stays saved on the device, so choosing the old garment again brings it back), then gives the editor the new `product` and a design: **`samePattern`: `change.design` (everything is kept, whatever the new garment had saved); another garment: that garment's own saved design when it has one, else `change.design`**. `teamList.initial` is `change.teamList`. The demo (`demo/main.tsx`: `loadGarments`, `EditorPage`) is the example, with its three garments: the match jersey with its two necks, the football jersey stand-in and the T-shirt stand-in.

**What is kept** (`design/carry.ts`, plain functions on the design document, tested in `design/carry.test.ts`; the shell in `ui/shell-garment.test.tsx`):

- *Between the two necks* (the same piece ids, colour zones, placements and views; only the collar's outline differs: `sharesPattern`): everything, unchanged: zones, template, shapes, items, team and player values. The print-area rule runs once on the result; an item it had to move or shrink (on the collar, say) is counted in `adjusted` and the notice says how many.
- *Between different garments*: the team colours, team name, sample player, fonts, the colour of every zone the two garments share by id, and every item whose role has a placement on the new garment, put at it (its own placement when the new garment has it for that role, else a free placement for the role on the same side; `placeAtPreset` sizes it). The team list and its style come with it (`teamList`). The template and the pattern shapes (stripes, a sash) are the old garment's drawing and are not carried; the notice says so. An item with no place is returned in `leftBehind`; **the customer is asked before anything would be left behind** ("1 of your items has no place on the T-shirt: Logo on the left chest. They stay with your Jersey design, saved on this device. Choose the Jersey again to get them back."), with "Switch" and "Stay". One undo step across a garment change is not offered: the editor starts again on the new garment.
- The wording is in `content.ts` (`garment`), marked NEW, as drafts.

## The surface, the light and the audits (G4)

The match jersey's cloth is evenly lit: roughness 0.72 (it was 0.5, and its broad highlight read as a pale blotch on the upper chest and shoulder), the sky light 1.35 with a neutral ground (`react/studio.ts`), which also brings the colours back to the palette. The layout audit (`scripts/audit/editor-audit.mjs`) measures the garment for rule 4.6 by running it with the person hidden (the view control), and rule 4.6b holds the resting view with the person: the head is not cut off or under a row, and the hem (the garment's main colour, down the middle) is in view.

## Product pictures of our own garments (G5)

The store's product pages, product list and "Design your kit" page showed stand-in photos from another company's site. **The pictures in `samples/pictures/products/` replace them**: six of the tops, `jersey-vneck-front.webp`, `jersey-vneck-back.webp`, `jersey-round-front.webp`, `jersey-round-back.webp`, `tshirt-front.webp` and `tshirt-back.webp`, and (T1) two of the wide leg trousers, `trousers-front.webp` and `trousers-back.webp`. Each is 1200 x 1200, WebP with a **transparent background** (the store puts them on its own light grey), the garment alone (no person), centred, at most 200 KB. They are rendered from the editor's own 3D models with the designer's lights and fabric, so they show what the editor shows.

**One kit for all six:** the product's own template in navy (Main) and white (Second): `classic` on both match jerseys, `band` on the T-shirt. No team name and no logo on the front. On the back, the sample name `PLAYER` and number `10` in the product's default lettering (Oswald for the name, Graduate for the number, from the template's slots).  On the T-shirt the number is set at 165 mm instead of the preset's 215 (`numberSize` in `demo/pictures-layout.ts`): at 215 the stand-in T-shirt's back lets the 0 wrap over the side seam. The V-neck and the round neck differ in the collar. One camera and one scale for the whole set: the tallest render (a back view) fills 80% of the height, and the others keep their real relative size. The trousers (T1) are a third taller than the tops, so they are a set of their own (`set` in `demo/pictures-layout.ts`, `layoutPictureSets`): their back view fills 80% of the height and the tops' scale is untouched, so adding them did not change the six files. They are shown in the product's own colour (the cream the designer opens with), not the kit's navy and white: white bands on a navy body vanished on a white page. They have no template and no lettering (they have no name and number).

**To make them again** (needs Google Chrome on this computer, with a GPU or `--software`; no new package):

```sh
npm run dev -w packages/editor -- --port 5184 --strictPort      # the demo, in one terminal
node packages/editor/scripts/render-pictures.mjs --url http://localhost:5184
```

Flags: `--url` (the demo's address, default `http://localhost:5173`), `--chrome <path>` (default: the usual install places), `--out <folder>` (default `samples/pictures/products`), `--debug-port <n>` (Chrome's debugging port, default 9222) and `--software` (the software rasteriser instead of the GPU; slower, same lights). It takes about ten seconds and overwrites the eight files; `--only trousers` (a file-name prefix, comma-separated; the page takes `&only=trousers`) renders and writes only those, leaving the others as they are. The same page works by hand in a normal browser: open the demo with `?pictures=1`, wait for "Done", and save the pictures from the links.

How it works: `demo/pictures.tsx` (the page, loaded only for `?pictures=1`, so neither the library nor the editor page carries it) renders each garment with `DesignCanvas` (`showBody={false}`, 1800 px square, 4096 px texture), turns to the front and back, copies the canvas's pixels (the page asks the browser to keep the drawing buffer), crops by the transparent border, and places all six with one scale (`demo/pictures-layout.ts`, tested) into 1200 x 1200 canvases that the browser encodes as WebP (the canvas's own encoder, quality 0.92, lowered only if a file passes 200 KB). The script only drives Chrome (the DevTools protocol over Node's own WebSocket) and writes the files. A change to a product, a template or the lights means rendering the pictures again.
