// Player: movement, tile collision, climbing, abilities, damage.

import { TILE, KIND } from '../shared/constants.js';
import { tileAt, setTile } from '../shared/level.js';
import { hasAbility } from './state.js';

const GRAV = 1900, RUN = 260, ACCEL = 2600, FRICTION = 2200;
const JUMP = 590, CLIMB = 150, DASH_V = 560, DASH_T = 0.22;
const COYOTE = 0.09, BUFFER = 0.12;

export class Player {
  constructor(level, x, y) {
    this.level = level;
    this.x = x; this.y = y; this.w = 20; this.h = 28;
    this.vx = 0; this.vy = 0;
    this.facing = 1; this.onGround = false; this.climbing = false;
    this.coyote = 0; this.jumpBuf = 0; this.airJumps = 0;
    this.dashT = 0; this.dashCd = 0;
    this.hp = 3; this.maxHp = 3; this.invuln = 0;
    this.spawn = { x, y };
    this.anim = 0; this.dead = false;
    this.events = []; // strings the scene reacts to: 'hurt','died','broke'
  }

  setSpawn(x, y) { this.spawn = { x, y }; }

  respawn() {
    this.x = this.spawn.x; this.y = this.spawn.y;
    this.vx = this.vy = 0; this.hp = this.maxHp; this.invuln = 1.2;
    this.climbing = false; this.dashT = 0; this.dead = false;
  }

  hurt(n = 1, fromX = null) {
    if (this.invuln > 0 || this.dead) return;
    this.hp -= n; this.invuln = 1.2;
    this.vy = -320;
    this.vx = fromX == null ? -this.facing * 260 : (this.x < fromX ? -260 : 260);
    this.events.push('hurt');
    if (this.hp <= 0) { this.dead = true; this.events.push('died'); }
  }

  // -- tile queries ---------------------------------------------------------
  kindAtPx(px, py) {
    const id = tileAt(this.level, 'main', Math.floor(px / TILE), Math.floor(py / TILE));
    return id ? (this.level.palette[id]?.kind || null) : null;
  }
  overlapsKind(kind, inset = 4) {
    for (const [px, py] of this.corners(inset)) if (this.kindAtPx(px, py) === kind) return true;
    return false;
  }
  corners(inset = 0) {
    const { x, y, w, h } = this;
    return [[x + inset, y + inset], [x + w - inset, y + inset], [x + inset, y + h - inset], [x + w - inset, y + h - inset], [x + w / 2, y + h / 2]];
  }
  climbableHere() {
    const cx = this.x + this.w / 2, cy = this.y + this.h / 2;
    const k = this.kindAtPx(cx, cy);
    if (k === KIND.LADDER) return true;
    if (k === KIND.ROPE) return hasAbility('rope_climb') ? true : 'locked';
    return false;
  }

  update(dt, input) {
    if (this.dead) return;
    this.anim += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.coyote = Math.max(0, this.coyote - dt);
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    if (input.hit('jump')) this.jumpBuf = BUFFER;

    const dir = (input.held('right') ? 1 : 0) - (input.held('left') ? 1 : 0);
    if (dir) this.facing = dir;

    // --- climbing ---
    const climb = this.climbableHere();
    if (!this.climbing && climb === true && (input.held('up') || input.held('down'))) {
      this.climbing = true; this.vx = 0; this.vy = 0;
      // center on the climbable column
      this.x = Math.floor((this.x + this.w / 2) / TILE) * TILE + (TILE - this.w) / 2;
    }
    if (this.climbing) {
      if (climb !== true) this.climbing = false;
      else {
        this.vy = ((input.held('down') ? 1 : 0) - (input.held('up') ? 1 : 0)) * CLIMB;
        this.vx = dir * CLIMB * 0.7;
        if (this.jumpBuf > 0) { this.climbing = false; this.vy = -JUMP * 0.85; this.jumpBuf = 0; }
        this.move(dt);
        return;
      }
    }

    // --- dash ---
    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.facing * DASH_V; this.vy = 0;
      this.move(dt, true);
      if (this.dashT <= 0) this.dashCd = 0.5;
      return;
    }
    if (input.hit('dash') && hasAbility('cart_dash') && this.dashCd <= 0) {
      this.dashT = DASH_T; this.events.push('dash');
      return;
    }

    // --- horizontal ---
    if (dir) this.vx = clampMag(this.vx + dir * ACCEL * dt, RUN);
    else this.vx = approach(this.vx, 0, FRICTION * dt);

    // --- jumping / gravity ---
    if (this.onGround) { this.coyote = COYOTE; this.airJumps = hasAbility('double_jump') ? 1 : 0; }
    if (this.jumpBuf > 0) {
      if (this.coyote > 0) { this.vy = -JUMP; this.coyote = 0; this.jumpBuf = 0; this.events.push('jump'); }
      else if (this.airJumps > 0) { this.airJumps--; this.vy = -JUMP * 0.92; this.jumpBuf = 0; this.events.push('jump2'); }
    }
    if (!input.held('jump') && this.vy < -220) this.vy = -220; // variable jump height
    this.vy = Math.min(this.vy + GRAV * dt, 900);

    this.move(dt);

    // --- hazards ---
    if (this.invuln <= 0 && this.overlapsKind(KIND.HAZARD, 7)) this.hurt(1);
    if (this.y > this.level.height * TILE + 100) { this.hp = 0; this.dead = true; this.events.push('died'); }

    // --- axe strike (X) handled by scene via 'strike' event ---
    if (input.hit('action') && hasAbility('stone_axe')) this.strike();
  }

  strike() {
    // Break a breakable tile directly ahead (or below-ahead).
    const tx = Math.floor((this.x + this.w / 2 + this.facing * (this.w / 2 + 12)) / TILE);
    for (const ty of [Math.floor((this.y + this.h - 6) / TILE), Math.floor((this.y + 8) / TILE)]) {
      if (this.breakTile(tx, ty)) return;
    }
  }
  breakTile(tx, ty) {
    const id = tileAt(this.level, 'main', tx, ty);
    if (id && this.level.palette[id]?.kind === KIND.BREAKABLE) {
      setTile(this.level, 'main', tx, ty, 0);
      this.events.push('broke');
      return true;
    }
    return false;
  }

  // Axis-separated movement vs. solid/oneway/breakable tiles.
  move(dt, dashing = false) {
    const solidAt = (px, py, movingDown) => {
      const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
      const id = tileAt(this.level, 'main', tx, ty);
      if (!id) return false;
      const kind = this.level.palette[id]?.kind;
      if (kind === KIND.SOLID) return true;
      if (kind === KIND.BREAKABLE) {
        if (dashing) { this.breakTile(tx, ty); return false; }
        return true;
      }
      if (kind === KIND.ONEWAY && movingDown) {
        const top = ty * TILE;
        return this.y + this.h - this.vy * dt <= top + 1;
      }
      return false;
    };

    // X axis
    this.x += this.vx * dt;
    if (this.vx > 0) {
      const px = this.x + this.w;
      for (const py of [this.y + 2, this.y + this.h / 2, this.y + this.h - 2])
        if (solidAt(px, py, false)) { this.x = Math.floor(px / TILE) * TILE - this.w - 0.01; this.vx = 0; if (dashing) this.dashT = 0; break; }
    } else if (this.vx < 0) {
      const px = this.x;
      for (const py of [this.y + 2, this.y + this.h / 2, this.y + this.h - 2])
        if (solidAt(px, py, false)) { this.x = (Math.floor(px / TILE) + 1) * TILE + 0.01; this.vx = 0; if (dashing) this.dashT = 0; break; }
    }

    // Y axis
    this.y += this.vy * dt;
    this.onGround = false;
    if (this.vy >= 0) {
      const py = this.y + this.h;
      for (const px of [this.x + 2, this.x + this.w - 2])
        if (solidAt(px, py, true)) { this.y = Math.floor(py / TILE) * TILE - this.h - 0.01; this.vy = 0; this.onGround = true; break; }
    } else {
      const py = this.y;
      for (const px of [this.x + 2, this.x + this.w - 2])
        if (solidAt(px, py, false)) { this.y = (Math.floor(py / TILE) + 1) * TILE + 0.01; this.vy = 0; break; }
    }
    this.x = Math.max(0, Math.min(this.level.width * TILE - this.w, this.x));
  }

  draw(g, camX, camY) {
    if (this.invuln > 0 && Math.floor(this.anim * 14) % 2) return; // flicker
    const x = Math.round(this.x - camX), y = Math.round(this.y - camY);
    const t = this.anim;
    g.save(); g.translate(x + this.w / 2, y);
    if (this.facing < 0) g.scale(-1, 1);
    const running = Math.abs(this.vx) > 30 && this.onGround;
    const leg = running ? Math.sin(t * 16) * 5 : 0;
    // legs
    g.fillStyle = '#5c4429';
    g.fillRect(-7, 18, 5, 10 + leg * 0.4); g.fillRect(2, 18, 5, 10 - leg * 0.4);
    // tunic
    g.fillStyle = '#b06a34'; g.fillRect(-9, 8, 18, 12);
    g.fillStyle = '#8f4f22'; g.fillRect(-9, 17, 18, 3);
    // head
    g.fillStyle = '#d9a173'; g.fillRect(-6, -4, 12, 12);
    g.fillStyle = '#3a2c18'; g.fillRect(-6, -4, 12, 4);
    g.fillStyle = '#222'; g.fillRect(1, 1, 2.5, 2.5);
    // arm / axe when striking
    if (this.dashT > 0) { g.fillStyle = '#ffd25e'; g.fillRect(-16, 10, 8, 6); }
    g.restore();
  }
}

const clampMag = (v, m) => Math.max(-m, Math.min(m, v));
const approach = (v, target, step) => v > target ? Math.max(target, v - step) : Math.min(target, v + step);
