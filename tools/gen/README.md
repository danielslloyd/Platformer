# AI asset generation harness

Placeholder art is procedural (drawn in `src/shared/art.js`). This pipeline
replaces placeholders with model-generated PNGs, asset by asset, without any
code changes — the game and editor resolve every asset through the manifest.

## The loop

```
editor "Generate" tab            tools/gen/generate.mjs                     game/editor
┌──────────────────────┐   ┌────────────────────────────────────────┐   ┌──────────────┐
│ pick asset → build   │   │ 1. prompt.mjs: prompt from styleguide  │   │ manifest now │
│ prompt from style    │──▶│ 2. adapters/<X>.mjs: image model call  │──▶│ points at    │
│ guide → export       │   │ 3. review.mjs: Claude vision scoring   │   │ generated/   │
│ requests.json        │   │ 4. write PNG + update manifest.json    │   │ PNG          │
└──────────────────────┘   └────────────────────────────────────────┘   └──────────────┘
```

1. **Queue requests.** In the editor's *Assets* tab click *"✨ Queue for AI
   generation"* on any asset (or describe a brand-new one in the *Generate*
   tab). The prompt is assembled from `data/assets/styleguide.json`: global
   style rules + the era's palette, mood, and motifs + per-kind rules
   (tileability, transparency, silhouette). Export the queue over
   `data/assets/requests.json`.

2. **Generate.**
   ```sh
   node tools/gen/generate.mjs                 # stub adapter, no API key needed
   GEN_ADAPTER=openai OPENAI_API_KEY=… node tools/gen/generate.mjs
   ```

3. **Review (optional but recommended).** Add `--review` with
   `ANTHROPIC_API_KEY` set and a Claude vision model scores every result
   against the brief (subject, palette, readability, tileability) and
   accepts/rejects it. Rejected images are kept as `*.rejected.png` for
   inspection; accepted ones are wired into `data/assets/manifest.json`
   automatically.
   ```sh
   GEN_ADAPTER=openai OPENAI_API_KEY=… ANTHROPIC_API_KEY=… \
     node tools/gen/generate.mjs --review
   ```
   `REVIEW_MODEL` overrides the reviewer (default `claude-sonnet-5`).

4. **Iterate fast in the browser.** You don't need the pipeline to *try* art:
   the editor's Assets tab can import any PNG as a local override
   (localStorage) that takes effect immediately in the game — handy for
   testing a generated sheet before committing it.

## Writing an adapter

An adapter is one file in `tools/gen/adapters/` exporting:

```js
export async function generate(req, prompt) {
  // req: { assetId, kind, era, size:[w,h], desc }
  return { png: Buffer }                    // a finished PNG…
  // or { rgba: Buffer, width, height }     // …or raw pixels (encoded for you)
}
```

Select it with `GEN_ADAPTER=<name>`. Included:

| adapter  | needs                | notes |
|----------|----------------------|-------|
| `stub`   | nothing              | deterministic placeholder; exercises the whole pipeline offline |
| `openai` | `OPENAI_API_KEY`     | gpt-image-1, transparent background PNG |

Good candidates to add: Stable Diffusion (local, via a ComfyUI/A1111 HTTP
endpoint — best for pixel-art LoRAs), Gemini image models, or a
sprite-sheet-specialised service. Keep the contract identical.

## Practical prompting notes for pixel art

- Ask for output *larger* than target and downscale with nearest-neighbour;
  most diffusion models can't hit 32×32 natively.
- Tiles: generate a 4×4 repeated preview and crop the centre cell — models
  keep edges seamless far more reliably that way.
- Characters: request "full body, neutral pose, transparent background,
  strong silhouette"; animation frames are best made by editing one accepted
  base sprite, not by re-rolling.
- The vision-review pass is cheap insurance: it catches palette drift and
  unreadable silhouettes long before you notice them in-game.
