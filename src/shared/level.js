// Level format helpers, shared by game and editor.
//
// A level is plain JSON:
// {
//   id, name, era,               // strings; era matches constants.ERAS
//   width, height, tileSize,     // map size in tiles
//   palette: { "1": { asset, kind }, ... },   // tile id -> look + behaviour
//   layers: { bg: [...], main: [...], fg: [...] },  // width*height tile ids
//   parallax: [ { asset, factor, yFactor } ], // painted back-to-front
//   entities: [ { type, x, y, ... } ],        // positions in pixels
//   next: "level-id" | null      // where the portal leads
// }

export const LAYERS = ['bg', 'main', 'fg'];

export function blankLevel(width = 60, height = 20, opts = {}) {
  const layers = {};
  for (const l of LAYERS) layers[l] = new Array(width * height).fill(0);
  return {
    id: opts.id || 'untitled', name: opts.name || 'Untitled', era: opts.era || 'neolithic',
    width, height, tileSize: 32,
    palette: opts.palette || {},
    layers, parallax: opts.parallax || [], entities: opts.entities || [], next: opts.next ?? null,
  };
}

export function tileAt(level, layer, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= level.width || ty >= level.height) return 0;
  return level.layers[layer][ty * level.width + tx];
}
export function setTile(level, layer, tx, ty, id) {
  if (tx < 0 || ty < 0 || tx >= level.width || ty >= level.height) return;
  level.layers[layer][ty * level.width + tx] = id;
}
export function kindAt(level, tx, ty) {
  const id = tileAt(level, 'main', tx, ty);
  if (!id) return null;
  return level.palette[id]?.kind || null;
}

// Deep-copy a loaded level so runtime mutation (breaking tiles) never
// touches the source object.
export function cloneLevel(level) { return JSON.parse(JSON.stringify(level)); }

const BUILTIN = ['neolithic-valley', 'sumer-bazaar'];
export function builtinLevelIds() { return BUILTIN.slice(); }

export async function loadLevel(id) {
  if (id === '__custom__') {
    const raw = localStorage.getItem('platformer.customLevel');
    if (!raw) throw new Error('No custom level saved from the editor yet.');
    return JSON.parse(raw);
  }
  const res = await fetch(`data/levels/${id}.json`);
  if (!res.ok) throw new Error(`Level not found: ${id}`);
  return res.json();
}
