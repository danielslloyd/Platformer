// Level entities: NPCs, map fragments, portals, checkpoints, signs, decor.

import { getAsset } from '../shared/art.js';
import { fragmentsOf, isAssembled } from './state.js';
import { FRAGMENTS_PER_ERA } from '../shared/constants.js';

export const ENTITY_DEFS = {
  player_start: { w: 20, h: 28, editorColor: '#4ade80' },
  npc:          { w: 32, h: 48, editorColor: '#60a5fa', props: ['name', 'asset', 'quiz', 'grants', 'line'] },
  fragment:     { w: 24, h: 24, editorColor: '#facc15', props: ['index'] },
  portal:       { w: 64, h: 96, editorColor: '#c084fc', props: ['requires'] },
  checkpoint:   { w: 32, h: 32, editorColor: '#f87171', props: [] },
  sign:         { w: 28, h: 28, editorColor: '#a8a29e', props: ['text'] },
  decor:        { w: 64, h: 64, editorColor: '#94a3b8', props: ['asset', 'w', 'h'] },
};

export class Entities {
  constructor(level) {
    this.level = level;
    this.list = level.entities.map(e => ({ ...ENTITY_DEFS[e.type], ...e, t: Math.random() * 10 }));
  }

  update(dt, player) {
    for (const e of this.list) {
      e.t += dt;
      if (e.type === 'fragment' && !e.collected) {
        if (!fragmentsOf(this.level.era).includes(e.index) && overlaps(player, e)) e.hit = true;
        if (fragmentsOf(this.level.era).includes(e.index)) e.collected = true;
      }
      if (e.type === 'checkpoint' && overlaps(player, e) && !e.active) {
        for (const o of this.list) if (o.type === 'checkpoint') o.active = false;
        e.active = true;
        player.setSpawn(e.x, e.y - 4);
      }
    }
  }

  // Nearest interactable (npc / portal / sign) within reach of the player.
  nearInteractable(player) {
    let best = null, bestD = 56;
    for (const e of this.list) {
      if (!['npc', 'portal', 'sign'].includes(e.type)) continue;
      const d = Math.hypot((e.x + e.w / 2) - (player.x + player.w / 2), (e.y + e.h / 2) - (player.y + player.h / 2));
      if (d < bestD) { best = e; bestD = d; }
    }
    return best;
  }

  takeCollected() {
    const hits = this.list.filter(e => e.hit && !e.collected);
    for (const e of hits) { e.collected = true; e.hit = false; }
    return hits;
  }

  draw(g, camX, camY, viewW, viewH) {
    const era = this.level.era;
    for (const e of this.list) {
      const x = Math.round(e.x - camX), y = Math.round(e.y - camY);
      if (x + (e.w || 32) < -64 || x > viewW + 64 || y + (e.h || 32) < -64 || y > viewH + 64) continue;
      switch (e.type) {
        case 'decor':
          g.drawImage(getAsset(e.asset, e.w || 64, e.h || 64), x, y); break;
        case 'npc': {
          const bob = Math.sin(e.t * 2) * 2;
          g.drawImage(getAsset(e.asset || `${era}.elder`, 32, 48), x, y + bob);
          break;
        }
        case 'fragment':
          if (!e.collected) {
            const bob = Math.sin(e.t * 3) * 4;
            g.save(); g.shadowColor = '#ffe9a3'; g.shadowBlur = 12;
            g.drawImage(getAsset('fragment', 24, 24), x, y + bob);
            g.restore();
          }
          break;
        case 'portal': {
          const ready = portalReady(this.level, e);
          g.save(); g.globalAlpha = ready ? 0.85 + Math.sin(e.t * 4) * 0.15 : 0.25;
          g.drawImage(getAsset('portal', e.w, e.h), x, y);
          g.restore();
          break;
        }
        case 'checkpoint':
          g.drawImage(getAsset('checkpoint', 32, 32), x, y);
          if (e.active) { g.fillStyle = '#ffd25e'; g.fillRect(x + 14, y + 2, 10, 7); }
          break;
        case 'sign':
          g.fillStyle = '#8a6b42'; g.fillRect(x + 12, y + 12, 4, 16);
          g.fillStyle = '#c9a15c'; g.fillRect(x, y, 28, 14);
          g.fillStyle = '#5c4429'; g.fillRect(x + 4, y + 4, 20, 2); g.fillRect(x + 4, y + 8, 14, 2);
          break;
      }
    }
  }
}

export function portalReady(level, e) {
  if ((e.requires || 'map') === 'map') return isAssembled(level.era);
  return true;
}
export function allFragmentsFound(level) {
  return fragmentsOf(level.era).length >= FRAGMENTS_PER_ERA;
}

function overlaps(a, b) {
  const bw = b.w || 32, bh = b.h || 32;
  return a.x < b.x + bw && a.x + a.w > b.x && a.y < b.y + bh && a.y + a.h > b.y;
}
