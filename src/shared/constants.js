// Global constants shared by the game and the editor.

export const TILE = 32;          // tile size in pixels
export const VIEW_W = 960;       // game viewport size
export const VIEW_H = 540;

// Tile "kinds" — what a tile *does*. The palette of a level maps
// numeric tile ids to { asset, kind }.
export const KIND = {
  DECOR: 'decor',        // no collision
  SOLID: 'solid',        // blocks all movement
  ONEWAY: 'oneway',      // platform: solid only from above
  LADDER: 'ladder',      // climbable, always usable
  ROPE: 'rope',          // climbable, requires the rope_climb ability
  HAZARD: 'hazard',      // damages the player
  BREAKABLE: 'breakable' // solid until broken (axe strike or dash impact)
};

// Abilities the player can earn by passing quizzes.
export const ABILITIES = {
  rope_climb:  { name: 'Rope Craft',     icon: 'icon.rope',   desc: 'Climb ropes and vines.' },
  stone_axe:   { name: 'Stone Axe',      icon: 'icon.axe',    desc: 'Press X to smash cracked rock and crates.' },
  double_jump: { name: 'Sky Steps',      icon: 'icon.wings',  desc: 'Jump once more while airborne.' },
  cart_dash:   { name: 'Cart Dash',      icon: 'icon.dash',   desc: 'Press C to dash. Smashes weak walls on impact.' }
};

// Era progression, in historical order. Levels reference an era id.
export const ERAS = [
  { id: 'neolithic', name: 'The Neolithic',   years: 'c. 10,000–4000 BCE', level: 'neolithic-valley', unlocked: true },
  { id: 'sumer',     name: 'Sumer',           years: 'c. 4000–2000 BCE',   level: 'sumer-bazaar',     unlocked: true },
  { id: 'egypt',     name: 'Ancient Egypt',   years: 'c. 3100–1070 BCE',   level: null,               unlocked: false },
  { id: 'hittite',   name: 'The Hittites',    years: 'c. 1650–1180 BCE',   level: null,               unlocked: false },
];

export const FRAGMENTS_PER_ERA = 3;
