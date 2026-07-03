#!/usr/bin/env node
// Asset generation pipeline.
//
//   node tools/gen/generate.mjs [--review] [--force] [requests.json]
//
// For each pending request in data/assets/requests.json:
//   1. build a prompt from the era style guide (or use the one saved by the editor)
//   2. call the image adapter (GEN_ADAPTER=stub|openai, default stub)
//   3. optionally have Claude vision-review the result (--review + ANTHROPIC_API_KEY)
//   4. write data/assets/generated/<assetId>.png
//   5. point the manifest entry's source at the PNG (creating the entry if new)
//   6. mark the request done (or 'rejected' if the review failed it)
//
// Rejected assets stay on disk as <assetId>.rejected.png so you can inspect them.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPrompt } from './prompt.mjs';
import { encodePNG } from './png.mjs';
import { reviewAsset } from './review.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const doReview = args.includes('--review');
const force = args.includes('--force');
const reqPath = args.find(a => !a.startsWith('--')) || join(root, 'data/assets/requests.json');
const manifestPath = join(root, 'data/assets/manifest.json');
const outDir = join(root, 'data/assets/generated');
mkdirSync(outDir, { recursive: true });

const adapterName = process.env.GEN_ADAPTER || 'stub';
const { generate } = await import(`./adapters/${adapterName}.mjs`);
const styleGuide = JSON.parse(readFileSync(join(root, 'data/assets/styleguide.json'), 'utf8'));
const queue = JSON.parse(readFileSync(reqPath, 'utf8'));
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

let changed = false;
for (const req of queue.requests) {
  if (req.status === 'done' && !force) continue;
  console.log(`\n▸ ${req.assetId} (${req.kind}, ${req.era}, ${req.size.join('x')}) via ${adapterName}`);
  try {
    const prompt = req.prompt || buildPrompt(req, styleGuide);
    const out = await generate(req, prompt);
    const png = out.png || encodePNG(out.rgba, out.width, out.height);

    let review = null;
    if (doReview) {
      review = await reviewAsset(png, req, styleGuide);
      if (review) {
        console.log(`  review: overall ${review.overall}/10 — ${review.notes}`);
        req.review = review;
      } else console.log('  review skipped (no ANTHROPIC_API_KEY)');
    }
    const accepted = !review || review.accept;
    const file = `${req.assetId.replaceAll('.', '-')}${accepted ? '' : '.rejected'}.png`;
    writeFileSync(join(outDir, file), png);
    console.log(`  wrote data/assets/generated/${file}`);

    if (accepted) {
      let entry = manifest.assets.find(a => a.id === req.assetId);
      if (!entry) {
        entry = { id: req.assetId, kind: req.kind, era: req.era, size: req.size, tags: ['generated'], desc: req.desc };
        manifest.assets.push(entry);
      }
      entry.source = { type: 'image', src: `data/assets/generated/${file}` };
      req.status = 'done';
    } else req.status = 'rejected';
  } catch (err) {
    console.error(`  FAILED: ${err.message}`);
    req.status = 'error';
    req.error = err.message;
  }
  changed = true;
}

if (changed) {
  writeFileSync(reqPath, JSON.stringify(queue, null, 2));
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log('\nUpdated requests.json and manifest.json');
} else {
  console.log('Nothing to do (all requests done; use --force to regenerate).');
}
