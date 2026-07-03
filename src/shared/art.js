// Procedural placeholder art + asset runtime.
//
// Every visual in the game is an *asset* identified by an id like
// "sumer.brick". The manifest (data/assets/manifest.json) describes each
// asset; its `source` is either:
//   { type: "procedural", key } -> drawn at runtime by a function below
//   { type: "image", src | dataURL } -> a real image (hand-made or AI-generated)
//
// The editor's asset manager can override any asset with an imported image
// (stored in localStorage under "platformer.assetOverlay"), so placeholder
// art can be swapped for generated art without touching code.

const cache = new Map();
let manifest = { assets: [] };
let overlay = {};
const images = new Map(); // id -> HTMLImageElement (loaded)

export async function initAssets(manifestUrl = 'data/assets/manifest.json') {
  const res = await fetch(manifestUrl);
  manifest = await res.json();
  try { overlay = JSON.parse(localStorage.getItem('platformer.assetOverlay') || '{}'); } catch { overlay = {}; }
  // Preload any image-backed assets.
  const jobs = [];
  for (const a of manifest.assets) {
    const src = overlay[a.id]?.dataURL || (a.source.type === 'image' ? a.source.src : null);
    if (src) jobs.push(loadImage(a.id, src));
  }
  for (const [id, o] of Object.entries(overlay)) {
    if (!manifest.assets.find(a => a.id === id) && o.dataURL) jobs.push(loadImage(id, o.dataURL));
  }
  await Promise.allSettled(jobs);
  return manifest;
}

export function getManifest() { return manifest; }
export function getOverlay() { return overlay; }

export function setOverride(id, dataURL) {
  overlay[id] = { dataURL };
  localStorage.setItem('platformer.assetOverlay', JSON.stringify(overlay));
  cache.delete(id);
  return loadImage(id, dataURL);
}
export function clearOverride(id) {
  delete overlay[id];
  localStorage.setItem('platformer.assetOverlay', JSON.stringify(overlay));
  images.delete(id); cache.delete(id);
}

function loadImage(id, src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => { images.set(id, img); cache.delete(id); resolve(img); };
    img.onerror = reject;
    img.src = src;
  });
}

// Returns a canvas for an asset id, sized w x h (defaults from manifest).
export function getAsset(id, w, h) {
  const entry = manifest.assets.find(a => a.id === id);
  w = w || entry?.size?.[0] || 32;
  h = h || entry?.size?.[1] || 32;
  const key = `${id}@${w}x${h}`;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const img = images.get(id);
  if (img) {
    g.drawImage(img, 0, 0, w, h);
  } else {
    const fn = ART[entry?.source?.key || id];
    if (fn) fn(g, w, h);
    else { g.fillStyle = '#f0f'; g.fillRect(0, 0, w, h); g.fillStyle = '#000'; g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2); }
  }
  cache.set(key, c);
  return c;
}

// ---------------------------------------------------------------------------
// Procedural drawing. Chunky 8xN virtual-pixel style for a retro feel.
// ---------------------------------------------------------------------------

function px(g, w) { const u = w / 8; return (x, y, pw, ph, c) => { g.fillStyle = c; g.fillRect(x * u, y * u, pw * u, ph * u); }; }
function noise(g, w, h, colors, n, seed = 7) {
  let s = seed;
  const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < n; i++) { g.fillStyle = colors[(rnd() * colors.length) | 0]; g.fillRect((rnd() * w) | 0, (rnd() * h) | 0, 2 + rnd() * 3, 2 + rnd() * 3); }
}
function vgrad(g, w, h, stops) {
  const gr = g.createLinearGradient(0, 0, 0, h);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}

export const ART = {
  // ---- shared -------------------------------------------------------------
  'fragment': (g, w, h) => {
    const p = px(g, w);
    p(1, 1, 6, 6, '#d9c58a'); p(1, 1, 6, 1, '#efe3b8'); p(2, 6, 4, 1, '#a98f56');
    p(2, 2, 1, 3, '#6d4a22'); p(4, 3, 2, 1, '#6d4a22'); p(3, 5, 3, 1, '#6d4a22');
    g.strokeStyle = '#7a6233'; g.lineWidth = 2; g.strokeRect(2, 2, w - 4, h - 4);
  },
  'portal': (g, w, h) => {
    vgrad(g, w, h, [[0, '#20124d'], [1, '#4a1d7a']]);
    g.strokeStyle = '#c9a7ff'; g.lineWidth = 3;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - 4 - i * 6, h / 2 - 4 - i * 3, 0, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = '#fff'; g.fillRect(w / 2 - 2, h / 2 - 6, 4, 12);
  },
  'checkpoint': (g, w, h) => {
    const p = px(g, w);
    p(3, 1, 1, 7, '#8a6b42'); p(4, 1, 3, 2, '#c94f2e'); p(4, 3, 2, 1, '#a53c20');
  },
  'icon.rope': (g, w, h) => { g.strokeStyle = '#c9a15c'; g.lineWidth = 4; g.beginPath(); g.moveTo(w / 2, 2); g.bezierCurveTo(w * 0.2, h * 0.35, w * 0.8, h * 0.65, w / 2, h - 2); g.stroke(); },
  'icon.axe': (g, w, h) => { const p = px(g, w); p(4, 1, 1, 6, '#8a6b42'); p(2, 1, 2, 2, '#9aa3ad'); p(2, 2, 3, 1, '#7d8790'); },
  'icon.wings': (g, w, h) => { g.fillStyle = '#cfe8ff'; g.beginPath(); g.moveTo(w / 2, h * 0.7); g.quadraticCurveTo(2, h * 0.1, w * 0.15, h * 0.55); g.quadraticCurveTo(w / 2, h * 0.75, w * 0.85, h * 0.55); g.quadraticCurveTo(w - 2, h * 0.1, w / 2, h * 0.7); g.fill(); },
  'icon.dash': (g, w, h) => { g.fillStyle = '#ffd25e'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(4 + i * 8, 6); g.lineTo(12 + i * 8, h / 2); g.lineTo(4 + i * 8, h - 6); g.lineTo(8 + i * 8, h / 2); g.closePath(); g.fill(); } },

  // ---- neolithic ----------------------------------------------------------
  'neolithic.sky': (g, w, h) => vgrad(g, w, h, [[0, '#2b3a67'], [0.55, '#7a5c8a'], [0.8, '#d98e5f'], [1, '#e8b86d']]),
  'neolithic.hills': (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#3c4a3a';
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, h * 0.55 + Math.sin(x * 0.02) * h * 0.2 + Math.sin(x * 0.008 + 2) * h * 0.15);
    g.lineTo(w, h); g.fill();
    g.fillStyle = '#2d382c';
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, h * 0.8 + Math.sin(x * 0.03 + 5) * h * 0.12);
    g.lineTo(w, h); g.fill();
  },
  'neolithic.ground': (g, w, h) => { g.fillStyle = '#6d5236'; g.fillRect(0, 0, w, h); noise(g, w, h, ['#7c5e3e', '#5c4429', '#66503a'], 20); g.fillStyle = '#7ca24a'; g.fillRect(0, 0, w, 6); noise(g, w, 8, ['#8fb85c', '#6a8f3e'], 8, 3); },
  'neolithic.dirt': (g, w, h) => { g.fillStyle = '#5c4429'; g.fillRect(0, 0, w, h); noise(g, w, h, ['#6d5236', '#4c3820', '#63503c'], 18, 11); },
  'neolithic.rock': (g, w, h) => { g.fillStyle = '#7d7468'; g.fillRect(0, 0, w, h); noise(g, w, h, ['#8c8478', '#6b6357', '#948b7e'], 16, 5); g.strokeStyle = '#5f574c'; g.strokeRect(1, 1, w - 2, h - 2); },
  'neolithic.wood': (g, w, h) => { g.fillStyle = '#8a6b42'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#6d5232'; g.fillRect(0, h / 2 - 3, w, 3); g.fillStyle = '#75592f'; g.fillRect(6, 2, 3, h / 2 - 4); g.fillRect(20, 3, 3, h / 2 - 5); g.clearRect(0, h / 2, w, h / 2); },
  'neolithic.ladder': (g, w, h) => { g.fillStyle = '#8a6b42'; g.fillRect(5, 0, 4, h); g.fillRect(w - 9, 0, 4, h); for (let y = 4; y < h; y += 10) g.fillRect(5, y, w - 10, 4); },
  'neolithic.rope': (g, w, h) => { g.strokeStyle = '#c9a15c'; g.lineWidth = 4; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.strokeStyle = '#a37e40'; g.lineWidth = 2; for (let y = 2; y < h; y += 7) { g.beginPath(); g.moveTo(w / 2 - 3, y); g.lineTo(w / 2 + 3, y + 3); g.stroke(); } },
  'neolithic.stakes': (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#b5a289'; for (let x = 2; x < w; x += 8) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 3, h * 0.25); g.lineTo(x + 6, h); g.fill(); } },
  'neolithic.boulder': (g, w, h) => { g.fillStyle = '#8c8478'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 1, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#4c4438'; g.lineWidth = 2; g.beginPath(); g.moveTo(w * 0.3, h * 0.15); g.lineTo(w * 0.55, h * 0.5); g.lineTo(w * 0.35, h * 0.85); g.moveTo(w * 0.55, h * 0.5); g.lineTo(w * 0.8, h * 0.6); g.stroke(); },
  'neolithic.hut': (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#a98f56'; g.beginPath(); g.moveTo(w / 2, 2); g.lineTo(w - 2, h); g.lineTo(2, h); g.fill();
    g.strokeStyle = '#7a6233'; g.lineWidth = 2;
    for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(w / 2, 2); g.lineTo(2 + (w - 4) * i / 5, h); g.stroke(); }
    g.fillStyle = '#3a2c18'; g.fillRect(w / 2 - 6, h - 18, 12, 18);
  },
  'neolithic.campfire': (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#6d5236'; g.fillRect(4, h - 6, w - 8, 4); g.fillStyle = '#e8722c'; g.beginPath(); g.moveTo(w / 2, 4); g.quadraticCurveTo(w * 0.8, h * 0.6, w / 2, h - 6); g.quadraticCurveTo(w * 0.2, h * 0.6, w / 2, 4); g.fill(); g.fillStyle = '#ffd25e'; g.beginPath(); g.moveTo(w / 2, h * 0.4); g.quadraticCurveTo(w * 0.62, h * 0.7, w / 2, h - 7); g.quadraticCurveTo(w * 0.38, h * 0.7, w / 2, h * 0.4); g.fill(); },
  'neolithic.elder': npcDrawer('#b5a289', '#e0d5c0', '#5c4429'),
  'neolithic.toolmaker': npcDrawer('#8a6b42', '#3a2c18', '#c9a15c'),

  // ---- sumer ---------------------------------------------------------------
  'sumer.sky': (g, w, h) => vgrad(g, w, h, [[0, '#7ec6e8'], [0.6, '#cfe3d8'], [1, '#f2d8a0']]),
  'sumer.skyline': (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#c9a86f';
    // ziggurat silhouettes
    for (let base = 0; base < w; base += 220) {
      for (let s = 0; s < 4; s++) { const bw = 150 - s * 34, bh = h * 0.16; g.fillRect(base + (170 - bw) / 2, h - bh * (s + 1), bw, bh); }
    }
    g.fillStyle = '#b8955c';
    for (let x = 40; x < w; x += 90) g.fillRect(x, h * 0.6, 34, h * 0.4);
  },
  'sumer.street': (g, w, h) => { g.fillStyle = '#c9ab74'; g.fillRect(0, 0, w, h); noise(g, w, h, ['#d6b980', '#b8955c', '#c1a068'], 16, 9); g.strokeStyle = '#a3824c'; g.strokeRect(0, 0, w, 6); },
  'sumer.brick': (g, w, h) => {
    g.fillStyle = '#b8865c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8f6540'; g.lineWidth = 2;
    for (let y = 0; y < h; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); const off = (y / 8) % 2 ? 8 : 0; for (let x = off; x < w; x += 16) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 8); g.stroke(); } }
  },
  'sumer.awning': (g, w, h) => { g.clearRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = (x / 8) % 2 ? '#c94f2e' : '#efe3b8'; g.fillRect(x, 0, 8, 10); } g.fillStyle = '#8f6540'; g.fillRect(0, 10, w, 3); },
  'sumer.ladder': (g, w, h) => { g.fillStyle = '#a3824c'; g.fillRect(5, 0, 4, h); g.fillRect(w - 9, 0, 4, h); for (let y = 4; y < h; y += 10) g.fillRect(5, y, w - 10, 4); },
  'sumer.rope': (g, w, h) => ART['neolithic.rope'](g, w, h),
  'sumer.firepot': (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#8f5a3c'; g.beginPath(); g.moveTo(6, h * 0.55); g.quadraticCurveTo(w / 2, h + 4, w - 6, h * 0.55); g.lineTo(w - 8, h * 0.5); g.lineTo(8, h * 0.5); g.fill(); g.fillStyle = '#e8722c'; g.beginPath(); g.moveTo(w / 2, 2); g.quadraticCurveTo(w * 0.75, h * 0.35, w / 2, h * 0.52); g.quadraticCurveTo(w * 0.25, h * 0.35, w / 2, 2); g.fill(); g.fillStyle = '#ffd25e'; g.fillRect(w / 2 - 3, h * 0.25, 6, h * 0.25); },
  'sumer.crate': (g, w, h) => { g.fillStyle = '#c9a15c'; g.fillRect(1, 1, w - 2, h - 2); g.strokeStyle = '#8a6b42'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4); g.beginPath(); g.moveTo(3, 3); g.lineTo(w - 3, h - 3); g.moveTo(w - 3, 3); g.lineTo(3, h - 3); g.stroke(); },
  'sumer.stall': (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let x = 0; x < w; x += 10) { g.fillStyle = (x / 10) % 2 ? '#3e7c8a' : '#efe3b8'; g.fillRect(x, 0, 10, 12); }
    g.fillStyle = '#8a6b42'; g.fillRect(3, 12, 4, h - 12); g.fillRect(w - 7, 12, 4, h - 12);
    g.fillStyle = '#a3824c'; g.fillRect(3, h - 18, w - 6, 6);
    g.fillStyle = '#c94f2e'; g.beginPath(); g.arc(w * 0.3, h - 22, 5, 0, 7); g.fill();
    g.fillStyle = '#7ca24a'; g.beginPath(); g.arc(w * 0.6, h - 23, 5, 0, 7); g.fill();
  },
  'sumer.palm': (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#8a6b42'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, h); g.quadraticCurveTo(w * 0.6, h * 0.5, w * 0.55, h * 0.18); g.stroke();
    g.strokeStyle = '#4d8a3e'; g.lineWidth = 4;
    for (const a of [-2.6, -2, -1.2, -0.5, 0.2]) { g.beginPath(); g.moveTo(w * 0.55, h * 0.18); g.quadraticCurveTo(w * 0.55 + Math.cos(a) * 20, h * 0.18 + Math.sin(a) * 14 + 6, w * 0.55 + Math.cos(a) * 30, h * 0.18 + Math.sin(a) * 20 + 14); g.stroke(); }
  },
  'sumer.scribe': npcDrawer('#efe3b8', '#3a2c18', '#3e7c8a'),
  'sumer.merchant': npcDrawer('#c94f2e', '#3a2c18', '#efe3b8'),
};

// Simple standing figure: robeColor, hairColor, trimColor. 32x48.
function npcDrawer(robe, hair, trim) {
  return (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const u = w / 8;
    g.fillStyle = '#d9a173'; g.fillRect(2.5 * u, 0.5 * u, 3 * u, 3 * u);           // head
    g.fillStyle = hair; g.fillRect(2.5 * u, 0.2 * u, 3 * u, 1 * u);                // hair
    g.fillStyle = '#222'; g.fillRect(3 * u, 1.6 * u, 0.6 * u, 0.6 * u); g.fillRect(4.4 * u, 1.6 * u, 0.6 * u, 0.6 * u);
    g.fillStyle = robe; g.beginPath(); g.moveTo(2 * u, 3.6 * u); g.lineTo(6 * u, 3.6 * u); g.lineTo(7 * u, h - u); g.lineTo(u, h - u); g.fill(); // robe
    g.fillStyle = trim; g.fillRect(u, h - 1.6 * u, 6 * u, 0.7 * u); g.fillRect(3.6 * u, 3.6 * u, 0.8 * u, h - 5 * u);
  };
}
