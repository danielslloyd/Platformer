#!/usr/bin/env node
// Generates the built-in levels into data/levels/*.json.
// Levels are authored here as code (fill/line helpers) so they can be
// regenerated and tweaked easily; the editor can then refine them by hand.
//
// Usage: node tools/buildLevels.mjs

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// -- tiny level-authoring kit ------------------------------------------------
function blank(id, name, era, width, height, palette, parallax, next) {
  const layers = { bg: fill0(width * height), main: fill0(width * height), fg: fill0(width * height) };
  return { id, name, era, width, height, tileSize: 32, palette, layers, parallax, entities: [], next };
}
const fill0 = n => new Array(n).fill(0);
const set = (L, layer, x, y, t) => { if (x >= 0 && y >= 0 && x < L.width && y < L.height) L.layers[layer][y * L.width + x] = t; };
const rect = (L, layer, x0, y0, x1, y1, t) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(L, layer, x, y, t); };
const col = (L, layer, x, y0, y1, t) => rect(L, layer, x, y0, x, y1, t);
const row = (L, layer, y, x0, x1, t) => rect(L, layer, x0, y, x1, y, t);
const ent = (L, e) => L.entities.push(e);
const px = t => t * 32;

// =============================================================================
// LEVEL 1 — Neolithic: Valley of the First Farmers
//
// Two bands: the valley floor (village, pits, portal) and the cliff ledges
// above, which double back left over the village. The rope at the far right
// links them; the rope needs the Elder's quiz, the boulders need the
// Toolmaker's axe.
// =============================================================================
function buildNeolithic() {
  const P = {
    1: { asset: 'neolithic.ground', kind: 'solid' },
    2: { asset: 'neolithic.dirt', kind: 'solid' },
    3: { asset: 'neolithic.rock', kind: 'solid' },
    4: { asset: 'neolithic.wood', kind: 'oneway' },
    5: { asset: 'neolithic.ladder', kind: 'ladder' },
    6: { asset: 'neolithic.rope', kind: 'rope' },
    7: { asset: 'neolithic.stakes', kind: 'hazard' },
    8: { asset: 'neolithic.boulder', kind: 'breakable' },
  };
  const parallax = [
    { asset: 'neolithic.sky', factor: 0, width: 512, height: 540 },
    { asset: 'neolithic.hills', factor: 0.25, yFactor: 0.08, width: 512, height: 300 },
  ];
  const L = blank('neolithic-valley', 'Valley of the First Farmers', 'neolithic', 120, 34, P, parallax, 'sumer-bazaar');

  const FLOOR = 29; // top surface row of the valley floor
  row(L, 'main', FLOOR, 0, 119, 1);
  rect(L, 'main', 0, FLOOR + 1, 119, 33, 2);

  // stake pits (2 deep, escapable, Pitfall-style)
  for (const [a, b] of [[30, 33], [63, 66]]) {
    row(L, 'main', FLOOR, a, b, 0);
    row(L, 'main', FLOOR + 1, a, b, 7);
    // dirt already below at FLOOR+2..
    row(L, 'main', FLOOR + 1, a, b, 7);
    row(L, 'main', FLOOR + 2, a, b, 2);
  }

  // fragment A perch: step block + log platform above the floor
  rect(L, 'main', 43, FLOOR - 2, 43, FLOOR - 1, 3);
  row(L, 'main', 25, 45, 48, 4);

  // the scouts' rope up the cliff (col 70), threaded through ledge L1
  col(L, 'main', 70, 12, FLOOR - 1, 6);

  // upper cliff ledges (rock, 2 thick), doubling back to the left
  const ledge = (x0, x1, top) => rect(L, 'main', x0, top, x1, top + 1, 3);
  ledge(60, 76, 14); set(L, 'main', 70, 14, 6); set(L, 'main', 70, 15, 6); // hole for the rope
  ledge(52, 57, 15);
  ledge(44, 49, 14);
  ledge(36, 41, 13);
  ledge(26, 32, 14);
  ledge(14, 23, 14);
  ledge(5, 11, 15);
  // toolmaker's cave: wall, ceiling, and a boulder plug guarding fragment C
  col(L, 'main', 4, 9, 14, 3);
  row(L, 'main', 11, 4, 9, 3);
  col(L, 'main', 8, 12, 14, 8);

  // boulder wall sealing the portal glade on the valley floor
  col(L, 'main', 100, FLOOR - 3, FLOOR - 1, 8);
  col(L, 'main', 100, FLOOR - 7, FLOOR - 4, 3);

  // --- entities ---
  ent(L, { type: 'player_start', x: px(2), y: px(27) });
  ent(L, { type: 'sign', x: px(4), y: px(FLOOR) - 28, text: 'Longhouse Valley. The Elder teaches by the fire — speak with her (walk close and press <b>E</b>). Our scouts cached map pieces on the cliffs and beyond the cracked stone.' });
  ent(L, { type: 'decor', asset: 'neolithic.hut', x: px(6), y: px(FLOOR) - 96, w: 96, h: 96 });
  ent(L, { type: 'decor', asset: 'neolithic.hut', x: px(13), y: px(FLOOR) - 96, w: 96, h: 96 });
  ent(L, { type: 'decor', asset: 'neolithic.campfire', x: px(11), y: px(FLOOR) - 48, w: 48, h: 48 });
  ent(L, { type: 'npc', name: 'Elder Anara', asset: 'neolithic.elder', quiz: 'neolithic.elder', grants: 'rope_climb', x: px(10), y: px(FLOOR) - 48, line: 'The rope answers a steady hand. Climb where the scouts climbed — and mind the stake pits.' });
  ent(L, { type: 'fragment', index: 0, x: px(46), y: px(24) });
  ent(L, { type: 'checkpoint', x: px(58), y: px(FLOOR) - 32 });
  ent(L, { type: 'sign', x: px(68), y: px(FLOOR) - 28, text: 'The scouts’ rope. Only the rope-wise may climb. The cliff path doubles back over the village.' });
  ent(L, { type: 'npc', name: 'Odo the Toolmaker', asset: 'neolithic.toolmaker', quiz: 'neolithic.toolmaker', grants: 'stone_axe', x: px(18), y: px(14) - 48, line: 'A good axe is patience made sharp. Cracked stone hides old things — my cave behind me, and the glade wall below.' });
  ent(L, { type: 'checkpoint', x: px(29), y: px(14) - 32 });
  ent(L, { type: 'fragment', index: 1, x: px(38), y: px(12) });
  ent(L, { type: 'fragment', index: 2, x: px(6), y: px(14) });
  ent(L, { type: 'sign', x: px(96), y: px(FLOOR) - 28, text: 'Beyond this cracked stone, the river bends. The portal stone stands at the ford.' });
  ent(L, { type: 'portal', x: px(105), y: px(FLOOR) - 96, w: 64, h: 96, requires: 'map' });

  return L;
}

// =============================================================================
// LEVEL 2 — Sumer: The Bazaar of Uruk
//
// Two bands: the bazaar street (stalls, fire pots, NPCs) and the rooftops,
// reached by ladder at the far right, doubling back left over the street.
// The ziggurat at the far right holds the portal.
// =============================================================================
function buildSumer() {
  const P = {
    1: { asset: 'sumer.street', kind: 'solid' },
    2: { asset: 'sumer.brick', kind: 'solid' },
    3: { asset: 'sumer.awning', kind: 'oneway' },
    4: { asset: 'sumer.ladder', kind: 'ladder' },
    5: { asset: 'sumer.rope', kind: 'rope' },
    6: { asset: 'sumer.firepot', kind: 'hazard' },
    7: { asset: 'sumer.crate', kind: 'breakable' },
  };
  const parallax = [
    { asset: 'sumer.sky', factor: 0, width: 512, height: 540 },
    { asset: 'sumer.skyline', factor: 0.22, yFactor: 0.07, width: 680, height: 300 },
  ];
  const L = blank('sumer-bazaar', 'The Bazaar of Uruk', 'sumer', 140, 36, P, parallax, null);

  const ST = 31; // street surface row
  row(L, 'main', ST, 0, 139, 1);
  rect(L, 'main', 0, ST + 1, 139, 35, 2);

  // rooftop run (roofs 2 thick), right to left; facades painted in bg
  const roof = (x0, x1, top) => {
    rect(L, 'main', x0, top, x1, top + 1, 2);
    rect(L, 'bg', x0, top + 2, x1, ST - 1, 2);
  };
  roof(104, 117, 19); // B1 — ladder building
  roof(92, 99, 18);
  roof(82, 88, 19);
  roof(68, 74, 19);
  roof(58, 64, 17);   // fragment B
  roof(46, 54, 19);
  roof(34, 42, 18);
  roof(22, 30, 16);
  roof(10, 16, 13);   // watchtower — fragment C

  col(L, 'main', 118, 17, ST - 1, 4);          // ladder to the roofs
  row(L, 'main', 15, 18, 19, 3);               // awning step up to the tower
  rect(L, 'main', 41, 22, 42, 23, 2);          // balcony ledge (fragment A)

  // street furniture
  row(L, 'main', 26, 18, 20, 3);               // stall awnings (one-way)
  row(L, 'main', 26, 38, 40, 3);
  row(L, 'main', 26, 62, 64, 3);
  col(L, 'main', 37, ST - 3, ST - 1, 7);       // crate stack up to the awnings
  set(L, 'main', 90, ST - 1, 7); set(L, 'main', 91, ST - 1, 7); // loose crates
  set(L, 'main', 33, ST - 1, 6);               // fire pots
  set(L, 'main', 70, ST - 1, 6);
  set(L, 'main', 71, 18, 6);                   // fire pot on a roof

  // the ziggurat (stepped tiers, portal on the crown)
  rect(L, 'main', 122, 28, 139, 30, 2);
  rect(L, 'main', 126, 24, 139, 27, 2);
  rect(L, 'main', 130, 20, 139, 23, 2);
  rect(L, 'main', 133, 16, 139, 19, 2);
  rect(L, 'main', 136, 12, 139, 15, 2);

  // --- entities ---
  ent(L, { type: 'player_start', x: px(2), y: px(29) });
  ent(L, { type: 'sign', x: px(4), y: px(ST) - 28, text: 'The Bazaar of Uruk. The scribe examines students by the tablet-house; the merchant pays in secrets. The roofs run like a second street — for those who can reach them.' });
  ent(L, { type: 'decor', asset: 'sumer.palm', x: px(8), y: px(ST) - 112, w: 80, h: 112 });
  ent(L, { type: 'npc', name: 'Enheduanna the Scribe', asset: 'sumer.scribe', quiz: 'sumer.scribe', grants: 'double_jump', x: px(12), y: px(ST) - 48, line: 'A scribe’s mind climbs before the body does. The tablet pieces were scattered — one above the awnings, two on the roofs.' });
  ent(L, { type: 'decor', asset: 'sumer.stall', x: px(18), y: px(ST) - 80, w: 96, h: 80 });
  ent(L, { type: 'decor', asset: 'sumer.stall', x: px(62), y: px(ST) - 80, w: 96, h: 80 });
  ent(L, { type: 'decor', asset: 'sumer.stall', x: px(86), y: px(ST) - 80, w: 96, h: 80 });
  ent(L, { type: 'decor', asset: 'sumer.palm', x: px(76), y: px(ST) - 112, w: 80, h: 112 });
  ent(L, { type: 'npc', name: 'Puzur the Merchant', asset: 'sumer.merchant', quiz: 'sumer.merchant', grants: 'cart_dash', x: px(56), y: px(ST) - 48, line: 'Speed is profit! Dash breaks crates, crates hide bargains. Mind the fire pots.' });
  ent(L, { type: 'fragment', index: 0, x: px(41), y: px(21) });
  ent(L, { type: 'checkpoint', x: px(50), y: px(ST) - 32 });
  ent(L, { type: 'sign', x: px(114), y: px(ST) - 28, text: 'Ladder of the roof-runners. The rooftop road doubles back over the bazaar, west to the old watchtower.' });
  ent(L, { type: 'checkpoint', x: px(110), y: px(19) - 32 });
  ent(L, { type: 'fragment', index: 1, x: px(60), y: px(16) });
  ent(L, { type: 'fragment', index: 2, x: px(12), y: px(12) });
  ent(L, { type: 'sign', x: px(120), y: px(ST) - 28, text: 'The ziggurat of Uruk. Its crown touches the sky-road. Only a whole map opens the way onward.' });
  ent(L, { type: 'portal', x: px(137), y: px(12) - 96, w: 64, h: 96, requires: 'map' });

  return L;
}

// -----------------------------------------------------------------------------
const outDir = join(root, 'data', 'levels');
mkdirSync(outDir, { recursive: true });
for (const L of [buildNeolithic(), buildSumer()]) {
  const file = join(outDir, `${L.id}.json`);
  writeFileSync(file, JSON.stringify(L));
  console.log(`wrote ${file} (${L.width}x${L.height}, ${L.entities.length} entities)`);
}
