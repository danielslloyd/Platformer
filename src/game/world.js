// World rendering: parallax backdrop + tile layers. Shared with the editor.

import { TILE, VIEW_W, VIEW_H } from '../shared/constants.js';
import { getAsset } from '../shared/art.js';

export function drawParallax(g, level, camX, camY, viewW = VIEW_W, viewH = VIEW_H) {
  for (const layer of level.parallax || []) {
    const stripW = layer.width || 512;
    const stripH = layer.height || viewH;
    const c = getAsset(layer.asset, stripW, stripH);
    if (layer.factor === 0) { // fixed sky
      g.drawImage(c, 0, 0, viewW, viewH);
      continue;
    }
    const y = viewH - stripH - (camY * (layer.yFactor ?? layer.factor * 0.4)) * -1;
    let x = -((camX * layer.factor) % stripW);
    for (; x < viewW; x += stripW) g.drawImage(c, x, Math.min(y, viewH - stripH));
  }
}

export function drawTileLayer(g, level, layerName, camX, camY, viewW = VIEW_W, viewH = VIEW_H, alpha = 1) {
  const arr = level.layers[layerName];
  if (!arr) return;
  const x0 = Math.max(0, Math.floor(camX / TILE)), x1 = Math.min(level.width - 1, Math.ceil((camX + viewW) / TILE));
  const y0 = Math.max(0, Math.floor(camY / TILE)), y1 = Math.min(level.height - 1, Math.ceil((camY + viewH) / TILE));
  if (alpha < 1) { g.save(); g.globalAlpha = alpha; }
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const id = arr[ty * level.width + tx];
      if (!id) continue;
      const entry = level.palette[id];
      if (!entry) continue;
      g.drawImage(getAsset(entry.asset, TILE, TILE), Math.round(tx * TILE - camX), Math.round(ty * TILE - camY));
    }
  }
  if (alpha < 1) g.restore();
}
