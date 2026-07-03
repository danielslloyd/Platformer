// Persistent player progress (abilities, fragments, current era/level).

import { ERAS } from '../shared/constants.js';

const KEY = 'platformer.progress';

const fresh = () => ({
  level: ERAS[0].level,
  abilities: {},                 // abilityId -> true
  fragments: {},                 // era -> [indices collected]
  assembled: {},                 // era -> true once map is pieced together + interpreted
  quizzesPassed: {},             // quizId -> true
});

export let progress = load();

function load() {
  try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return fresh(); }
}
export function save() { localStorage.setItem(KEY, JSON.stringify(progress)); }
export function resetProgress() { progress = fresh(); save(); }

export function grantAbility(id) { progress.abilities[id] = true; save(); }
export function hasAbility(id) { return !!progress.abilities[id]; }

export function collectFragment(era, index) {
  const list = progress.fragments[era] || (progress.fragments[era] = []);
  if (!list.includes(index)) list.push(index);
  save();
}
export function fragmentsOf(era) { return progress.fragments[era] || []; }
export function markAssembled(era) { progress.assembled[era] = true; save(); }
export function isAssembled(era) { return !!progress.assembled[era]; }
