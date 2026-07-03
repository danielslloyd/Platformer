// Smooth-follow camera clamped to the world.

import { VIEW_W, VIEW_H } from '../shared/constants.js';

export class Camera {
  constructor(worldW, worldH) {
    this.x = 0; this.y = 0;
    this.worldW = worldW; this.worldH = worldH;
    this.lookahead = 60;
  }
  follow(target, dt) {
    const aim = target.facing ? this.lookahead * target.facing : 0;
    const tx = target.x + target.w / 2 + aim - VIEW_W / 2;
    const ty = target.y + target.h / 2 - VIEW_H * 0.58;
    const k = 1 - Math.pow(0.001, dt); // exponential smoothing
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k * 1.4;
    this.x = Math.max(0, Math.min(this.worldW - VIEW_W, this.x));
    this.y = Math.max(0, Math.min(this.worldH - VIEW_H, this.y));
  }
  snap(target) {
    this.x = Math.max(0, Math.min(this.worldW - VIEW_W, target.x - VIEW_W / 2));
    this.y = Math.max(0, Math.min(this.worldH - VIEW_H, target.y - VIEW_H / 2));
  }
}
