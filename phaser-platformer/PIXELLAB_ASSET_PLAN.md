# PixelLab Asset Generation Plan

## Status / caveat

This plan was drafted without live access to `api.pixellab.ai/mcp/docs` — this
sandbox's network policy blocks that host outright (confirmed via the agent
proxy status endpoint: `connect_rejected`, "gateway answered 403 to CONNECT").
Tool names below (`pixflux`, `bitforge`, `rotate`, `animate-with-skeleton`,
`inpaint`) are PixelLab's known API surface from training knowledge, not a
live read of the current MCP schema. Before running any of this for real,
open the docs (or connect the PixelLab MCP server somewhere with network
access, e.g. Claude Desktop) and confirm exact tool/parameter names — the
plan's structure holds either way, only the call shapes might shift slightly.

## Target style

"Semi-realistic pixel art" — natural proportions (not chibi/big-head),
restrained/earthy palette rather than saturated cartoon colors, soft
painterly shading with dithering instead of flat 2-3 tone cel-shading, fine
linework instead of thick uniform black outlines, no photoreal noise/gradients.

Reference wording to reuse in every prompt:
- **Positive**: "semi-realistic pixel art character, natural body proportions,
  soft painterly shading, subtle dithering, muted natural palette, fine
  linework, restrained detail"
- **Negative**: "flat cartoon shading, thick black outline, chibi, big head,
  cel-shaded, 3d render, photorealistic, oversaturated, blurry"

This wording, plus one locked settings preset (outline / shading / detail /
view / canvas size), *is* the reusable style — it's what gets fed into every
generation call below.

## Phase 0 — Confirm the tool surface

Open the real MCP docs and map this plan's assumed tools to whatever's
actually there. Expected candidates:
- Text-to-image from scratch → **pixflux**-style endpoint
- Style-conditioned generation (image reference + text) → **bitforge**-style
  endpoint — this is the one the whole "reusable set" idea depends on
- Multi-directional generation from one reference → **rotate**
- Frame-sequence generation (walk/idle) → **animate-with-skeleton** /
  **animate-with-text**
- Local edits (recolor a region, fix a defect) → **inpaint**

## Phase 1 — Style bible (anchor reference)

1. Generate 5-10 candidates with the text-to-image tool at the final target
   resolution. Decide resolution now — either keep 32x32 to match the
   current `0x72-industrial-player-32px-extruded.png` frames, or upgrade to
   48x48/64x64 for more detail (bigger one-time decision, changes `Player.ts`
   physics box scale too).
2. Pick 1-2 winners as **style anchors**. Save them under
   `src/assets/style-anchors/` with a JSON sidecar recording the exact prompt,
   negative prompt, seed, and every generation setting used.
3. Lock the settings preset (outline style, shading level, detail level, view
   = side, canvas size) that produced the anchor. Every future call reuses
   this preset unchanged — it's what keeps 50+ characters looking like one
   set instead of 50 unrelated images.

## Phase 2 — Trait table (the "randomization" axes)

Randomize *content*, not *style*. Define orthogonal axes and keep them in a
simple CSV/JSON table that drives batch generation:

| Axis | Examples |
|---|---|
| Base build | human, golem/robot, beast-morph, elemental, spectral |
| Texture/material | skin, scales, fur, chitin, brushed metal, patched cloth, crystal, stone |
| Palette family | hue tied to character/team, value range shared across the whole set |
| Accessory/silhouette | hood, mask, hat, none — small silhouette deltas |

For this game specifically, the three existing characters map naturally onto
material themes tied to their abilities:
- **Time Reverser (blue)** → glass/crystal texture, faceted highlights
- **Hypnotist (purple)** → smoky/iridescent, shifting sheen
- **Time Slower (gold)** → gilded metal, engraved plating

Each trait-table row = one character to generate; each row is a text
description assembled from the axes, not a hand-written one-off prompt.

## Phase 3 — Batch generation (style-locked, seed-varied)

For every row: call the style-conditioned tool with
- style reference = the Phase 1 anchor image(s)
- `style_strength` around 50-70% (high enough to inherit outline/shading/
  proportions, low enough to let texture/silhouette vary)
- description = assembled from the trait row
- a fresh seed per character
- the same locked view/canvas/outline/shading/detail settings as the anchor

Script this against the REST API directly (not one MCP call at a time) so it
can run unattended over the whole trait table. Save each output with a
structured filename plus a JSON sidecar of `{seed, prompt, style_strength,
traits}` — reproducibility and cheap re-rolls depend on this.

## Phase 4 — Curation / pilot batch

Randomized generation will produce some off-model outputs. Run a pilot batch
of 5-10 first, eyeball the reject rate, and tune `style_strength` or anchor
choice before committing to the full-size run. Rejects get a re-roll (new
seed, same everything else), not a manual repaint.

## Phase 5 — Directional coverage (defer)

`Player.ts` only ever flips the sprite on X — no extra directions needed
today. If the game later adds aiming or a top-down section, run the `rotate`
tool against a finished character to backfill directions without
regenerating the design from scratch.

## Phase 6 — Animation

Generate the frame sets the code actually consumes: **Idle (4 frames)** and
**Run (8 frames)**, matching `createAnimations()` in `Player.ts`, at the same
canvas size as the anchor. Drive it off the finished character image so
motion stays consistent with the linework/shading. Worth adding a dedicated
Jump/Fall pose while at it — the code currently just freezes on run-frame
index 10 (`this.setTexture(key.spritesheet.player, 10)`), which is a cheap
placeholder, not a real airborne pose.

## Phase 7 — Packing & integration

Match the existing loader pattern:
- `src/assets/spritesheets/<name>.png` + export in
  `src/assets/spritesheets/index.ts`
- Frame size / Idle-Run indices consistent with current `createAnimations()`
  so `Player.ts` doesn't need logic changes — just a new texture key per
  character
- If staying at 32x32, run new sheets through the same extrusion/packing
  step used for `0x72-industrial-player-32px-extruded.png` (1px bleed
  padding) before wiring them in

## Phase 8 — Scale up

Once Phases 4/6/7 are proven end-to-end on 1-2 characters, widen the trait
table to the full target set size and run the batch script unattended, then
do one final curation pass.

## What this session can't do

Actual PixelLab generation calls require network access to `api.pixellab.ai`,
which this sandbox doesn't have. This plan, the trait-table schema, and the
integration/packing steps can all be prepared here; the generation and
curation passes need to happen wherever the PixelLab MCP server (or API key)
actually has network access.
