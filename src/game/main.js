// Game bootstrap and main loop.

import { TILE, VIEW_W, VIEW_H, ABILITIES, ERAS, FRAGMENTS_PER_ERA } from '../shared/constants.js';
import { initAssets, getAsset } from '../shared/art.js';
import { loadLevel, cloneLevel } from '../shared/level.js';
import { initInput, input } from '../engine/input.js';
import { Camera } from '../engine/camera.js';
import { Player } from './player.js';
import { Entities, portalReady, allFragmentsFound } from './entities.js';
import { drawParallax, drawTileLayer } from './world.js';
import { progress, save, hasAbility, grantAbility, collectFragment, fragmentsOf, markAssembled, isAssembled, resetProgress } from './state.js';
import { showDialog, runQuiz, runAssembly, getQuiz, toast, uiOpen } from './ui.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W; canvas.height = VIEW_H;
const g = canvas.getContext('2d');
g.imageSmoothingEnabled = false;

let level, player, entities, camera, eraDef;
let deathTimer = 0, flash = 0;

boot().catch(err => {
  document.body.insertAdjacentHTML('beforeend', `<div class="fatal">Failed to start: ${err.message}<br>Serve the repo over HTTP (e.g. <code>python3 -m http.server</code>) — fetch() cannot read files from file://.</div>`);
  throw err;
});

async function boot() {
  initInput();
  await initAssets();
  const params = new URLSearchParams(location.search);
  const id = params.get('level') || progress.level || ERAS[0].level;
  await startLevel(id);
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.033);
    last = now;
    update(dt);
    render();
    input.endFrame();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

async function startLevel(id) {
  level = cloneLevel(await loadLevel(id));
  eraDef = ERAS.find(e => e.id === level.era) || { name: level.era };
  const start = level.entities.find(e => e.type === 'player_start') || { x: 64, y: 64 };
  player = new Player(level, start.x, start.y);
  player.setSpawn(start.x, start.y);
  entities = new Entities(level);
  camera = new Camera(level.width * TILE, level.height * TILE);
  camera.snap(player);
  if (id !== '__custom__') { progress.level = id; save(); }
  toast(`<b>${eraDef.name}</b> — ${level.name}`);
}

function update(dt) {
  if (uiOpen()) return;

  if (player.dead) {
    deathTimer += dt;
    if (deathTimer > 1.2) { deathTimer = 0; player.respawn(); camera.snap(player); }
    return;
  }

  player.update(dt, input);
  entities.update(dt, player);
  camera.follow(player, dt);
  flash = Math.max(0, flash - dt * 3);

  // player events
  for (const ev of player.events.splice(0)) {
    if (ev === 'hurt') flash = 0.6;
    if (ev === 'broke') toast('Smashed!', 900);
  }

  // fragment pickups
  for (const f of entities.takeCollected()) {
    collectFragment(level.era, f.index);
    const n = fragmentsOf(level.era).length;
    toast(`Map fragment found! (${n}/${FRAGMENTS_PER_ERA})` + (n >= FRAGMENTS_PER_ERA ? ' — find the portal and piece it together.' : ''));
  }

  // locked-rope hint
  if (player.climbableHere() === 'locked' && (input.hit('up') || input.hit('jump'))) {
    toast('This rope is too tricky to climb. Someone here could teach you <b>Rope Craft</b>…');
  }

  // interaction
  const near = entities.nearInteractable(player);
  if (near && input.hit('interact')) interact(near);
}

async function interact(e) {
  if (e.type === 'sign') return showDialog('Marker', e.text || '…');

  if (e.type === 'npc') {
    const quiz = e.quiz ? await getQuiz(e.quiz) : null;
    if (!quiz) return showDialog(e.name || 'Stranger', e.line || '…');
    if (progress.quizzesPassed[e.quiz]) {
      return showDialog(e.name || 'Stranger', e.line || 'You have learned all I can teach. Go well.');
    }
    const { passed } = await runQuiz(quiz, e.name);
    if (passed) {
      progress.quizzesPassed[e.quiz] = true;
      const grants = e.grants || quiz.grants;
      if (grants && !hasAbility(grants)) {
        grantAbility(grants);
        const a = ABILITIES[grants];
        toast(`<b>New ability: ${a.name}</b><br>${a.desc}`, 4200);
      }
      save();
    }
    return;
  }

  if (e.type === 'portal') {
    if (isAssembled(level.era)) return travel();
    if (!allFragmentsFound(level)) {
      const n = fragmentsOf(level.era).length;
      return showDialog('Time Portal', `The portal is dark. Scratched beside it: <i>“Only one who can read the whole map may pass.”</i><br><br>Fragments found: <b>${n} / ${FRAGMENTS_PER_ERA}</b>.`);
    }
    const ok = await runAssembly(level.era);
    if (ok) {
      markAssembled(level.era);
      toast('<b>The map is whole.</b> The portal hums to life — press E to step through.', 4200);
    }
  }
}

async function travel() {
  const next = level.next;
  const nextEra = next && ERAS.find(e => e.level === next);
  if (next && nextEra?.unlocked !== false) {
    progress.level = next; save();
    await showDialog('Time Portal', `Light folds around you… you tumble forward through the centuries.`, 'Onward!');
    location.href = `game.html?level=${next}`;
    return;
  }
  const w = await showDialog('To be continued…',
    `You have walked with the first farmers and haggled in the streets of Sumer.<br><br>
     <b>Ancient Egypt</b> and <b>the Hittites</b> are still being excavated — build them in the level editor!`, 'Back to start');
  resetProgress();
  location.href = 'game.html';
}

// ---------------------------------------------------------------------------
function render() {
  g.clearRect(0, 0, VIEW_W, VIEW_H);
  drawParallax(g, level, camera.x, camera.y);
  drawTileLayer(g, level, 'bg', camera.x, camera.y, VIEW_W, VIEW_H, 0.55);
  entities.draw(g, camera.x, camera.y, VIEW_W, VIEW_H);
  drawTileLayer(g, level, 'main', camera.x, camera.y);
  player.draw(g, camera.x, camera.y);
  drawTileLayer(g, level, 'fg', camera.x, camera.y);
  drawHud();
  if (flash > 0) { g.fillStyle = `rgba(200,30,30,${flash * 0.35})`; g.fillRect(0, 0, VIEW_W, VIEW_H); }
  if (player.dead) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, 0, VIEW_W, VIEW_H); }
}

function drawHud() {
  // hearts
  for (let i = 0; i < player.maxHp; i++) {
    g.fillStyle = i < player.hp ? '#e34a4a' : 'rgba(255,255,255,0.25)';
    heart(g, 16 + i * 26, 16, 10);
  }
  // fragments
  const n = fragmentsOf(level.era).length;
  g.drawImage(getAsset('fragment', 20, 20), 16, 38);
  g.fillStyle = '#fff'; g.font = 'bold 14px system-ui'; g.textBaseline = 'middle';
  g.fillText(`${n}/${FRAGMENTS_PER_ERA}`, 42, 49);
  // abilities
  let ax = VIEW_W - 16;
  for (const [id, a] of Object.entries(ABILITIES)) {
    if (!hasAbility(id)) continue;
    ax -= 34;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(ax, 12, 28, 28);
    g.drawImage(getAsset(a.icon, 24, 24), ax + 2, 14);
  }
  // interaction hint
  const near = !uiOpen() && entities.nearInteractable(player);
  if (near) {
    const label = near.type === 'npc' ? `Talk to ${near.name || 'stranger'}` : near.type === 'sign' ? 'Read' :
      isAssembled(level.era) ? 'Step through the portal' : allFragmentsFound(level) ? 'Assemble the map' : 'Examine the portal';
    g.font = 'bold 15px system-ui'; g.textAlign = 'center';
    const tw = g.measureText(`E  ${label}`).width;
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(VIEW_W / 2 - tw / 2 - 14, VIEW_H - 64, tw + 28, 30);
    g.fillStyle = '#ffd25e'; g.fillText('E', VIEW_W / 2 - tw / 2 - 2, VIEW_H - 49);
    g.fillStyle = '#fff'; g.textAlign = 'left';
    g.fillText(label, VIEW_W / 2 - tw / 2 + 12, VIEW_H - 49);
    g.textAlign = 'left';
  }
}

function heart(g, x, y, r) {
  g.beginPath();
  g.moveTo(x, y + r * 0.35);
  g.bezierCurveTo(x, y - r * 0.4, x - r, y - r * 0.4, x - r, y + r * 0.25);
  g.bezierCurveTo(x - r, y + r * 0.8, x, y + r, x, y + r * 1.3);
  g.bezierCurveTo(x, y + r, x + r, y + r * 0.8, x + r, y + r * 0.25);
  g.bezierCurveTo(x + r, y - r * 0.4, x, y - r * 0.4, x, y + r * 0.35);
  g.fill();
}
