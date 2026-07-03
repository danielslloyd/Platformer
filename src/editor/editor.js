// Level editor: tile painting, entity placement, level file management.
// The Assets and Generate tabs are in assetManager.js / gen.js.

import { TILE, KIND, ERAS } from '../shared/constants.js';
import { initAssets, getAsset, getManifest } from '../shared/art.js';
import { blankLevel, builtinLevelIds, loadLevel, LAYERS } from '../shared/level.js';
import { drawParallax, drawTileLayer } from '../game/world.js';
import { ENTITY_DEFS } from '../game/entities.js';
import { initAssetsTab } from './assetManager.js';
import { initGenTab } from './gen.js';

const $ = s => document.querySelector(s);
const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); Object.assign(e, attrs); e.innerHTML = html; return e; };

// ---------------------------------------------------------------------------
export const ed = {
  level: null,
  cam: { x: 0, y: 0, zoom: 1 },
  tool: 'paint',            // paint | erase | rect | entity | select
  layer: 'main',
  tileId: 1,
  entityType: 'npc',
  selected: null,           // selected entity (select tool)
  undo: [],
  dirty: true,
};

const canvas = $('#ed');
const g = canvas.getContext('2d');
g.imageSmoothingEnabled = false;

boot();

async function boot() {
  await initAssets();
  const saved = localStorage.getItem('platformer.editor.autosave');
  if (saved) { try { ed.level = JSON.parse(saved); } catch { } }
  if (!ed.level) ed.level = await loadLevel('neolithic-valley').catch(() => blankLevel());
  buildToolbar();
  buildLevelTab();
  initAssetsTab($('#tab-assets'));
  initGenTab($('#tab-gen'));
  initTabs();
  initCanvas();
  requestAnimationFrame(frame);
}

function autosave() {
  localStorage.setItem('platformer.editor.autosave', JSON.stringify(ed.level));
}
function pushUndo() {
  ed.undo.push(JSON.stringify({ layers: ed.level.layers, entities: ed.level.entities }));
  if (ed.undo.length > 40) ed.undo.shift();
}
function popUndo() {
  const s = ed.undo.pop();
  if (!s) return;
  const { layers, entities } = JSON.parse(s);
  ed.level.layers = layers; ed.level.entities = entities;
  ed.selected = null; refreshInspector(); autosave();
}

// ---------------------------------------------------------------------------
// Tabs
function initTabs() {
  for (const b of document.querySelectorAll('#tabs button')) {
    b.onclick = () => {
      document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('active', x === b));
      document.querySelectorAll('.tabbody').forEach(x => x.classList.toggle('active', x.dataset.tab === b.dataset.tab));
    };
  }
}

// ---------------------------------------------------------------------------
// Toolbar (tools + zoom)
function buildToolbar() {
  const bar = $('#toolbar');
  bar.innerHTML = '';
  const tools = [['paint', '✏ Paint'], ['erase', '⌫ Erase'], ['rect', '▭ Rect fill'], ['entity', '⚑ Entity'], ['select', '↖ Select']];
  for (const [id, label] of tools) {
    const b = el('button', { className: 'ebtn' + (ed.tool === id ? ' active' : '') }, label);
    b.onclick = () => { ed.tool = id; ed.selected = null; refreshInspector(); buildToolbar(); };
    bar.appendChild(b);
  }
  bar.appendChild(el('div', { className: 'sep' }));
  for (const l of LAYERS) {
    const b = el('button', { className: 'ebtn' + (ed.layer === l ? ' active' : '') }, `layer: ${l}`);
    b.onclick = () => { ed.layer = l; buildToolbar(); };
    bar.appendChild(b);
  }
  bar.appendChild(el('div', { className: 'sep' }));
  for (const [label, dz] of [['−', -1], ['+', 1]]) {
    const b = el('button', { className: 'ebtn' }, `zoom ${label}`);
    b.onclick = () => setZoom(ed.cam.zoom * (dz > 0 ? 1.5 : 1 / 1.5));
    bar.appendChild(b);
  }
  const undoB = el('button', { className: 'ebtn' }, '↶ Undo (Ctrl+Z)');
  undoB.onclick = popUndo;
  bar.appendChild(undoB);
  const play = el('button', { className: 'ebtn primary' }, '▶ Playtest');
  play.onclick = playtest;
  bar.appendChild(play);
}
function setZoom(z) { ed.cam.zoom = Math.max(0.25, Math.min(3, z)); }

function playtest() {
  if (!ed.level.entities.some(e => e.type === 'player_start')) return alert('Place a player_start entity first (Entity tool).');
  localStorage.setItem('platformer.customLevel', JSON.stringify(ed.level));
  autosave();
  window.open('game.html?level=__custom__', '_blank');
}

// ---------------------------------------------------------------------------
// Level tab
function buildLevelTab() {
  const t = $('#tab-level');
  t.innerHTML = '';

  // -- file ops
  const file = el('fieldset', {}, '<legend>File</legend>');
  const row1 = el('div', { className: 'btnrow' });
  row1.append(
    btn('New', async () => { if (confirm('Start a blank level?')) { pushUndo(); ed.level = blankLevel(80, 30, { palette: eraPalette('neolithic') }); afterLevelChange(); } }),
    btn('Export JSON', exportLevel),
    btn('Import JSON', importLevel),
    btn('▶ Playtest', playtest, 'primary'),
  );
  file.appendChild(row1);
  file.appendChild(el('label', { className: 'field' }, 'Open built-in level'));
  const openRow = el('div', { className: 'btnrow' });
  const sel = el('select');
  for (const id of builtinLevelIds()) sel.appendChild(el('option', { value: id }, id));
  openRow.append(sel, btn('Open', async () => { ed.level = await loadLevel(sel.value); afterLevelChange(); }));
  file.appendChild(openRow);
  t.appendChild(file);

  // -- level properties
  const props = el('fieldset', {}, '<legend>Level properties</legend>');
  props.append(
    field('Name', 'text', ed.level.name, v => { ed.level.name = v; autosave(); }),
    field('Id', 'text', ed.level.id, v => { ed.level.id = v; autosave(); }),
    labelSel('Era', ERAS.map(e => e.id), ed.level.era, v => { ed.level.era = v; autosave(); }),
    labelSel('Next level (portal)', ['(none)', ...builtinLevelIds()], ed.level.next || '(none)', v => { ed.level.next = v === '(none)' ? null : v; autosave(); }),
    field('Width (tiles)', 'number', ed.level.width, v => resize(+v, ed.level.height)),
    field('Height (tiles)', 'number', ed.level.height, v => resize(ed.level.width, +v)),
  );
  t.appendChild(props);

  // -- tile palette
  const tiles = el('fieldset', {}, '<legend>Tile palette</legend>');
  const pal = el('div', { id: 'tilePalette' });
  tiles.appendChild(pal);
  renderTilePalette(pal);
  tiles.appendChild(el('label', { className: 'field' }, 'Add tile from asset'));
  const assetSel = el('select');
  for (const a of getManifest().assets.filter(a => ['tile'].includes(a.kind))) assetSel.appendChild(el('option', { value: a.id }, a.id));
  const kindSel = el('select');
  for (const k of Object.values(KIND)) kindSel.appendChild(el('option', { value: k }, k));
  const addRow = el('div', { className: 'btnrow' });
  addRow.append(assetSel, kindSel, btn('Add', () => {
    const id = 1 + Math.max(0, ...Object.keys(ed.level.palette).map(Number));
    ed.level.palette[id] = { asset: assetSel.value, kind: kindSel.value };
    ed.tileId = id; renderTilePalette(pal); autosave();
  }));
  tiles.appendChild(addRow);
  t.appendChild(tiles);

  // -- entities
  const ents = el('fieldset', {}, '<legend>Entities</legend>');
  ents.appendChild(el('label', { className: 'field' }, 'Type to place (Entity tool)'));
  const eSel = el('select');
  for (const k of Object.keys(ENTITY_DEFS)) eSel.appendChild(el('option', { value: k }, k));
  eSel.value = ed.entityType;
  eSel.onchange = () => ed.entityType = eSel.value;
  ents.appendChild(eSel);
  ents.appendChild(el('div', { id: 'inspector' }));
  t.appendChild(ents);

  refreshInspector();
}

function eraPalette(era) {
  // sensible starter palette for a new level
  const base = era === 'sumer'
    ? [['sumer.street', 'solid'], ['sumer.brick', 'solid'], ['sumer.awning', 'oneway'], ['sumer.ladder', 'ladder'], ['sumer.rope', 'rope'], ['sumer.firepot', 'hazard'], ['sumer.crate', 'breakable']]
    : [['neolithic.ground', 'solid'], ['neolithic.dirt', 'solid'], ['neolithic.rock', 'solid'], ['neolithic.wood', 'oneway'], ['neolithic.ladder', 'ladder'], ['neolithic.rope', 'rope'], ['neolithic.stakes', 'hazard'], ['neolithic.boulder', 'breakable']];
  const p = {};
  base.forEach(([asset, kind], i) => p[i + 1] = { asset, kind });
  return p;
}

function renderTilePalette(pal) {
  pal.innerHTML = '';
  const eraser = el('div', { className: 'tile-swatch' + (ed.tileId === 0 ? ' sel' : ''), title: 'eraser (0)' }, '<div class="kind">empty</div>');
  eraser.onclick = () => { ed.tileId = 0; renderTilePalette(pal); };
  pal.appendChild(eraser);
  for (const [id, e] of Object.entries(ed.level.palette)) {
    const d = el('div', { className: 'tile-swatch' + (+id === ed.tileId ? ' sel' : ''), title: `${id}: ${e.asset} (${e.kind})` });
    d.style.backgroundImage = `url(${getAsset(e.asset, TILE, TILE).toDataURL()})`;
    d.appendChild(el('div', { className: 'kind' }, e.kind));
    d.onclick = () => { ed.tileId = +id; ed.tool = ed.tool === 'erase' ? 'paint' : ed.tool; renderTilePalette(pal); buildToolbar(); };
    pal.appendChild(d);
  }
}

function resize(w, h) {
  if (!w || !h || w < 10 || h < 10) return;
  pushUndo();
  const L = ed.level, old = L.layers;
  const nl = {};
  for (const layer of LAYERS) {
    nl[layer] = new Array(w * h).fill(0);
    for (let y = 0; y < Math.min(h, L.height); y++)
      for (let x = 0; x < Math.min(w, L.width); x++)
        nl[layer][y * w + x] = old[layer][y * L.width + x];
  }
  L.width = w; L.height = h; L.layers = nl;
  autosave();
}

function exportLevel() {
  const blob = new Blob([JSON.stringify(ed.level)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: `${ed.level.id || 'level'}.json` });
  a.click();
}
function importLevel() {
  const inp = el('input', { type: 'file', accept: '.json' });
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    ed.level = JSON.parse(await f.text());
    afterLevelChange();
  };
  inp.click();
}
function afterLevelChange() {
  ed.selected = null; ed.undo = []; ed.cam.x = ed.cam.y = 0;
  autosave(); buildLevelTab();
}

// ---------------------------------------------------------------------------
// Entity inspector
export function refreshInspector() {
  const box = $('#inspector');
  if (!box) return;
  if (!ed.selected) { box.innerHTML = '<div class="note">Select tool + click an entity to edit it. Drag to move. Press Delete to remove.</div>'; return; }
  const e = ed.selected;
  box.innerHTML = `<div class="note" style="color:#ffd25e">selected: ${e.type}</div>`;
  box.appendChild(field('x', 'number', Math.round(e.x), v => { e.x = +v; autosave(); }));
  box.appendChild(field('y', 'number', Math.round(e.y), v => { e.y = +v; autosave(); }));
  for (const p of (ENTITY_DEFS[e.type]?.props || [])) {
    const cur = e[p] ?? '';
    if (p === 'text' || p === 'line') box.appendChild(areaField(p, cur, v => { e[p] = v; autosave(); }));
    else box.appendChild(field(p, typeof cur === 'number' ? 'number' : 'text', cur, v => { e[p] = (p === 'index' || p === 'w' || p === 'h') ? +v : v; autosave(); }));
  }
  const del = btn('Delete entity', () => {
    pushUndo();
    ed.level.entities.splice(ed.level.entities.indexOf(e), 1);
    ed.selected = null; refreshInspector(); autosave();
  }, 'danger');
  box.appendChild(del);
}

// ---------------------------------------------------------------------------
// Canvas interaction
let mouse = { x: 0, y: 0, down: false, button: 0, panStart: null, rectStart: null, dragEnt: null };

function initCanvas() {
  const wrap = $('#canvasWrap');
  const fit = () => { canvas.width = wrap.clientWidth; canvas.height = wrap.clientHeight; g.imageSmoothingEnabled = false; };
  new ResizeObserver(fit).observe(wrap);
  fit();

  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onwheel = e => {
    e.preventDefault();
    if (e.ctrlKey) setZoom(ed.cam.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
    else { ed.cam.x += e.deltaX / ed.cam.zoom; ed.cam.y += e.deltaY / ed.cam.zoom; clampCam(); }
  };
  canvas.onmousedown = e => {
    mouse.down = true; mouse.button = e.button;
    const [wx, wy] = toWorld(e);
    if (e.button === 1 || spaceHeld) { mouse.panStart = { x: e.clientX, y: e.clientY, cx: ed.cam.x, cy: ed.cam.y }; return; }
    if (ed.tool === 'paint' || ed.tool === 'erase' || (ed.tool === 'rect' && e.button === 2)) { pushUndo(); paintAt(wx, wy, e.button === 2 || ed.tool === 'erase' ? 0 : ed.tileId); }
    else if (ed.tool === 'rect') { pushUndo(); mouse.rectStart = [wx, wy]; }
    else if (ed.tool === 'entity') placeEntity(wx, wy);
    else if (ed.tool === 'select') {
      ed.selected = entityAt(wx, wy);
      if (ed.selected) { pushUndo(); mouse.dragEnt = { dx: wx - ed.selected.x, dy: wy - ed.selected.y }; }
      refreshInspector();
    }
  };
  canvas.onmousemove = e => {
    const [wx, wy] = toWorld(e);
    mouse.x = wx; mouse.y = wy;
    if (mouse.panStart) {
      ed.cam.x = mouse.panStart.cx - (e.clientX - mouse.panStart.x) / ed.cam.zoom;
      ed.cam.y = mouse.panStart.cy - (e.clientY - mouse.panStart.y) / ed.cam.zoom;
      clampCam(); return;
    }
    if (!mouse.down) return;
    if ((ed.tool === 'paint' || ed.tool === 'erase') && !mouse.rectStart) paintAt(wx, wy, mouse.button === 2 || ed.tool === 'erase' ? 0 : ed.tileId);
    if (ed.tool === 'select' && mouse.dragEnt && ed.selected) {
      ed.selected.x = Math.round((wx - mouse.dragEnt.dx) / 8) * 8;
      ed.selected.y = Math.round((wy - mouse.dragEnt.dy) / 8) * 8;
      refreshInspector();
    }
  };
  addEventListener('mouseup', () => {
    if (mouse.rectStart) {
      const [x0, y0] = mouse.rectStart;
      fillRect(x0, y0, mouse.x, mouse.y, mouse.button === 2 ? 0 : ed.tileId);
      mouse.rectStart = null;
    }
    if (mouse.dragEnt) { mouse.dragEnt = null; autosave(); }
    mouse.down = false; mouse.panStart = null;
  });
  addEventListener('keydown', e => {
    if (e.code === 'Space') { spaceHeld = true; e.preventDefault(); }
    if (e.key === 'Delete' && ed.selected) { pushUndo(); ed.level.entities.splice(ed.level.entities.indexOf(ed.selected), 1); ed.selected = null; refreshInspector(); autosave(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { popUndo(); e.preventDefault(); }
  });
  addEventListener('keyup', e => { if (e.code === 'Space') spaceHeld = false; });
}
let spaceHeld = false;

function toWorld(e) {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left) / ed.cam.zoom + ed.cam.x, (e.clientY - r.top) / ed.cam.zoom + ed.cam.y];
}
function clampCam() {
  ed.cam.x = Math.max(-200, Math.min(ed.level.width * TILE - 100, ed.cam.x));
  ed.cam.y = Math.max(-200, Math.min(ed.level.height * TILE - 100, ed.cam.y));
}
function paintAt(wx, wy, id) {
  const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
  if (tx < 0 || ty < 0 || tx >= ed.level.width || ty >= ed.level.height) return;
  ed.level.layers[ed.layer][ty * ed.level.width + tx] = id;
  autosave();
}
function fillRect(x0, y0, x1, y1, id) {
  const [a, b] = [Math.floor(Math.min(x0, x1) / TILE), Math.floor(Math.max(x0, x1) / TILE)];
  const [c, d] = [Math.floor(Math.min(y0, y1) / TILE), Math.floor(Math.max(y0, y1) / TILE)];
  for (let ty = c; ty <= d; ty++) for (let tx = a; tx <= b; tx++) {
    if (tx < 0 || ty < 0 || tx >= ed.level.width || ty >= ed.level.height) continue;
    ed.level.layers[ed.layer][ty * ed.level.width + tx] = id;
  }
  autosave();
}
function placeEntity(wx, wy) {
  pushUndo();
  const def = ENTITY_DEFS[ed.entityType] || {};
  const e = { type: ed.entityType, x: Math.round(wx / 8) * 8, y: Math.round(wy / 8) * 8 };
  if (ed.entityType === 'npc') Object.assign(e, { name: 'New NPC', asset: `${ed.level.era}.elder`, quiz: '', grants: '', line: '…' });
  if (ed.entityType === 'fragment') e.index = 0;
  if (ed.entityType === 'portal') Object.assign(e, { requires: 'map', w: 64, h: 96 });
  if (ed.entityType === 'sign') e.text = 'New sign';
  if (ed.entityType === 'decor') Object.assign(e, { asset: `${ed.level.era === 'sumer' ? 'sumer.palm' : 'neolithic.hut'}`, w: 80, h: 96 });
  ed.level.entities.push(e);
  ed.selected = e; ed.tool = 'select'; buildToolbar(); refreshInspector(); autosave();
}
function entityAt(wx, wy) {
  let best = null;
  for (const e of ed.level.entities) {
    const w = e.w || ENTITY_DEFS[e.type]?.w || 32, h = e.h || ENTITY_DEFS[e.type]?.h || 32;
    if (wx >= e.x && wx <= e.x + w && wy >= e.y && wy <= e.y + h) best = e;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Render loop
function frame() {
  const { zoom } = ed.cam;
  const vw = canvas.width / zoom, vh = canvas.height / zoom;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#0d0a14'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.setTransform(zoom, 0, 0, zoom, 0, 0);

  drawParallax(g, ed.level, Math.max(0, ed.cam.x), Math.max(0, ed.cam.y), vw, vh);
  // world border
  g.strokeStyle = '#5a4a78'; g.lineWidth = 2 / zoom;
  g.strokeRect(-ed.cam.x, -ed.cam.y, ed.level.width * TILE, ed.level.height * TILE);

  for (const l of LAYERS) drawTileLayer(g, ed.level, l, ed.cam.x, ed.cam.y, vw, vh, l === ed.layer ? 1 : 0.45);

  // entities
  for (const e of ed.level.entities) {
    const def = ENTITY_DEFS[e.type] || {};
    const w = e.w || def.w || 32, h = e.h || def.h || 32;
    const x = e.x - ed.cam.x, y = e.y - ed.cam.y;
    if (e.type === 'decor' && e.asset) g.drawImage(getAsset(e.asset, w, h), x, y);
    if (e.type === 'npc' && e.asset) g.drawImage(getAsset(e.asset, 32, 48), x, y);
    if (e.type === 'fragment') g.drawImage(getAsset('fragment', 24, 24), x, y);
    if (e.type === 'portal') g.drawImage(getAsset('portal', w, h), x, y);
    g.strokeStyle = def.editorColor || '#fff'; g.lineWidth = 1.5 / zoom;
    g.strokeRect(x, y, w, h);
    if (e === ed.selected) { g.strokeStyle = '#ffd25e'; g.lineWidth = 3 / zoom; g.strokeRect(x - 3, y - 3, w + 6, h + 6); }
    g.fillStyle = def.editorColor || '#fff'; g.font = `${11 / zoom}px system-ui`;
    g.fillText(e.type === 'npc' ? (e.name || 'npc') : e.type, x, y - 4 / zoom);
  }

  // grid
  if (zoom >= 0.5) {
    g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1 / zoom;
    const x0 = Math.max(0, Math.floor(ed.cam.x / TILE)), x1 = Math.min(ed.level.width, Math.ceil((ed.cam.x + vw) / TILE));
    const y0 = Math.max(0, Math.floor(ed.cam.y / TILE)), y1 = Math.min(ed.level.height, Math.ceil((ed.cam.y + vh) / TILE));
    g.beginPath();
    for (let x = x0; x <= x1; x++) { g.moveTo(x * TILE - ed.cam.x, y0 * TILE - ed.cam.y); g.lineTo(x * TILE - ed.cam.x, y1 * TILE - ed.cam.y); }
    for (let y = y0; y <= y1; y++) { g.moveTo(x0 * TILE - ed.cam.x, y * TILE - ed.cam.y); g.lineTo(x1 * TILE - ed.cam.x, y * TILE - ed.cam.y); }
    g.stroke();
  }

  // hover cell / rect preview
  const tx = Math.floor(mouse.x / TILE), ty = Math.floor(mouse.y / TILE);
  if (mouse.rectStart) {
    g.strokeStyle = '#ffd25e'; g.lineWidth = 2 / zoom;
    const [sx, sy] = mouse.rectStart;
    g.strokeRect(Math.floor(Math.min(sx, mouse.x) / TILE) * TILE - ed.cam.x, Math.floor(Math.min(sy, mouse.y) / TILE) * TILE - ed.cam.y,
      (Math.abs(Math.floor(mouse.x / TILE) - Math.floor(sx / TILE)) + 1) * TILE, (Math.abs(Math.floor(mouse.y / TILE) - Math.floor(sy / TILE)) + 1) * TILE);
  } else if (['paint', 'erase', 'rect'].includes(ed.tool)) {
    g.strokeStyle = '#ffd25e'; g.lineWidth = 2 / zoom;
    g.strokeRect(tx * TILE - ed.cam.x, ty * TILE - ed.cam.y, TILE, TILE);
  }

  $('#status').innerHTML = `<span>${ed.level.id} — ${ed.level.width}×${ed.level.height}</span><span>tile ${tx},${ty}</span><span>tool: ${ed.tool} on ${ed.layer}</span><span>zoom ${(zoom * 100) | 0}%</span><span>space/middle-drag to pan, wheel to scroll, ctrl+wheel to zoom</span>`;
  requestAnimationFrame(frame);
}

// small form helpers -------------------------------------------------------
function btn(label, fn, cls = '') { const b = el('button', { className: `ebtn ${cls}` }, label); b.onclick = fn; return b; }
function field(label, type, value, oninput) {
  const w = el('div');
  w.appendChild(el('label', { className: 'field' }, label));
  const i = el('input', { type, value });
  i.oninput = () => oninput(i.value);
  w.appendChild(i);
  return w;
}
function areaField(label, value, oninput) {
  const w = el('div');
  w.appendChild(el('label', { className: 'field' }, label));
  const i = el('textarea', { rows: 3, value });
  i.oninput = () => oninput(i.value);
  w.appendChild(i);
  return w;
}
function labelSel(label, options, value, onchange) {
  const w = el('div');
  w.appendChild(el('label', { className: 'field' }, label));
  const s = el('select');
  for (const o of options) s.appendChild(el('option', { value: o }, o));
  s.value = value;
  s.onchange = () => onchange(s.value);
  w.appendChild(s);
  return w;
}
export { btn, field, areaField, labelSel, el };
