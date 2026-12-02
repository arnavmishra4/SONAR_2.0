# SONAR 2.0 Site — Design

Date: 2026-12-02 · Status: draft for approval

## Intent
A personal showcase site for SONAR 2.0, a project that hunts for hidden archaeological sites under the Amazon canopy using airborne LiDAR, Sentinel-2 and river data, a self-supervised ResUNet autoencoder, and an anomaly ensemble (Isolation Forest, K-Means, similarity to known sites, meta-learner). The owner wants "the coolest project website ever". It's not meant as a résumé fact sheet. It should be a cinematic experience that people remember and share, and visitors should then be able to **use** the results themselves across all the surveyed areas.

The working demo (`demo/index.html` + `demo/main.js`, the third iteration) is the approved look and story. This build turns it into a real site and adds the explorer.

## Goals
1. **Scroll story** — the 11-beat story from the demo, kept as is in look and order:
   Orbit → Descent (clouds, foreground leaves) → Survey flight (aircraft, laser fan, pulses, zig-zag trail, 3 swaths) → Point cloud → Classification (canopy sparks, surface rebuild ring) → Bare earth → Fusion (7 real layers peel one by one) → Patches (grid sweep) → The model (real score towers) → Discovery (beacon on the real top patch, score 0.95) → Outro (map of all 7 areas, link to the explorer).
2. **Explorer** — a second page where a visitor can:
   - switch between all 7 real surveyed areas (AOI_0000, 0001, 0003, 0004, 0006, 0007, 0008), each with its own real 3D terrain;
   - orbit, zoom and pan the terrain;
   - toggle what's draped on it: satellite colour, bare earth with contours, each of the 7 data layers, model score heat, and 3D score towers;
   - click any flagged patch to open a panel showing: patch id, model score, lat/lon, its rank across all 7 areas, and seven small thumbnails of that patch's layers;
   - jump to the area's top candidates from a list;
   - see an overview map of all 7 areas at their real positions, and use it to switch area;
   - share a link that reopens the same area, patch and layer (URL hash).
3. Every number and label on the site comes from the repo's real data. No invented claims.

## Non-goals
- Running the model live, uploads, accounts, analytics, a CMS.
- Using areas beyond the 7 in `demo_data.json`.
- Any backend. It's a static site only.

## Anti-goals (a failure even if it works)
- Showing statistics the repo doesn't support (the README's "127 sites / 15 confirmed / 78% precision" figures must never appear).
- Calling flagged patches "sites" or "discoveries confirmed". Say "flagged", "score", or "candidate".
- First load heavier than about 15 MB, or a story that stutters on a recent laptop.
- Personal names in page content other than the GitHub/portfolio links that already exist.

## Constraints
- **Data source:** public repo `arnavmishra4/SONAR-2.0` (`Test_data/Test Dataset/AOI_*/…`, `demo_data.json`). Per area: LiDAR DTM (1 m, about 1000×900 px), Sentinel-2 B03/B04/B08, NDVI, NDWI, flow accumulation, flow direction. Per patch: model confidence. Patches are 64×64 px with a 32 px stride.
- **Model-score caveat:** only patches listed as anomalies (score ≥ 0.5) appear in `demo_data.json`. Unflagged patches have no score, and the UI must show them as "not flagged", never as "0".
- **Hosting:** static files, deployable to GitHub Pages. No push or deploy without the owner's go-ahead.
- **Palette and type:** as in the demo (near-black green, emerald `#3DFFB4` scan light, amber `#FFB547` for scores; Space Grotesk / Inter / JetBrains Mono).

## Approaches considered
1. **Vite + vanilla JS modules + Three.js (chosen).** The demo is already vanilla Three.js with hand-written shaders. Splitting it into modules and adding a second page is the shortest path, and it gives a real build (pinned dependencies, minified, hashed assets).
2. **React Three Fiber.** Nicer UI state for the explorer panels, but it means rewriting all the demo's scene code into React components and adding a framework the story doesn't need.
3. **Single giant HTML file (the demo as is).** Zero tooling, but the explorer would push it past what one file can sensibly hold, and dependency versions come from a CDN at runtime.

## Decided how
- **Stack:** Vite (multi-page: `index.html` story, `explore.html` explorer), plain ES modules, `three` from npm (pinned), Three's `OrbitControls` for the explorer. No other runtime dependencies.
- **Shared modules:** data loading for one area; terrain mesh and shader (smooth heightmap normals, contours, layer drape, score heat, patch grid, top-patch outline); score towers; colour constants. Both pages use the same terrain code, so the explorer looks like the story.
- **Data pipeline:** a committed Python script `scripts/prepare_data.py` downloads the raw files for all 7 areas and writes, per area, into `public/data/<AOI>/`:
  - `height_f16.bin`: half-float heights, normalised 0–1
  - `layersA.png`: slope, roughness, NDVI
  - `layersB.png`: NDWI, flow accumulation, flow direction
  - `satellite.png`
  - `heat.png`: per 32 m cell, the max score
  - `meta.json`: size, bounds, relief in metres, every flagged patch with id, bounds, score, lat/lon and global rank, plus the top candidates

  It also writes `public/data/index.json` with all areas' bounds and counts. This is the same processing the demo used, extended to every area. Each area is loaded only when it's opened.
- **Story keeps the demo's mechanics:** tall sections with pinned copy, a scroll-mapped beat value, camera keyframes, and bloom without colour conversion. The outro gets an "Explore all 7 areas →" button linking to `explore.html`.
- **Performance:**
  - Point counts scale with the device.
  - An adaptive step drops pixel ratio, then point count, if frames stay under about 45 fps.
  - Bloom is off on mobile.
  - `prefers-reduced-motion` gets static camera cuts and no particle motion.
- **Mobile:** the story works at phone width. The explorer panels collapse to a bottom sheet, and touch orbit works.

## Calls made after review (owner can override)
- **Reference processing:** `scripts/demo_prep_reference.py` is the exact script that produced the demo's `assets/a8/` files. Port its formulas as they are:
  - slope = gradient magnitude;
  - roughness = |DTM − 8× down-up-sampled DTM|;
  - satellite colour = R from B04, G from B03 + B08 (NIR), B from B03, with gamma 1.15;
  - `heat.png` = per 32 px cell, max score × 255.

  Store candidate `v` as a plain row fraction (north = 0) and drop the demo's flip-and-correct step.
- **Layer scaling:** each area is scaled on its own (1–99th percentile), so every area looks its best and AOI_0008 matches the demo. Model scores are never rescaled: they're absolute 0–1 everywhere, so heat and towers compare across areas. The explorer's layer legend says "colours scaled per area".
- **URL and sharing:** relative asset paths (Vite `base: './'`), so the site works at any address (a Pages subpath, the user site, or a custom domain). The share link copies `location.href` with the hash. No social preview card until a final address is chosen.

## Left to the builder
- Module layout and file names beyond what's named above.
- Exact UI layout and wording of the explorer panels, within the palette and the honesty rules.
- How the adaptive-quality step is implemented.
- How patch thumbnails are cut (canvas crops of the layer textures are fine).
- How to smoke-test (at minimum: the data script checks its outputs, and every page loads with no console errors).
