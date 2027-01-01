'use strict';
// MattBox rules: world, items, classes, loot and the host simulation. No drawing in this file.
const GAME_NAME = 'Gravehaven'; // the name players read, for the game and for its first town. It is written here and in the header of index.html, and nowhere else: every other file reads this.
const INV = 30, CHN = 24, HOT = 8, EQN = 6, REACH = 3, DAY = 600, MAXLVL = 40;
// The size of the open world's map, and its middle. Worlds of kind 0 to 2 are 144 tiles a side, act worlds (kind 3) are ACTW. makeWorld sets it, so it
// always belongs to the world that was opened last: one page or server plays one world at a time. Whoever keeps a copy of these numbers listens in SIZERS.
const ACTW = 240, SIZERS = [];
let W = 144, H = 144, N = W * H, CX = 72, CY = 72;
const setSize = n => { if (n === W) return; W = H = n; N = n * n; CX = CY = n / 2; for (const f of SIZERS) f(W, H, N); };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const at = (x, y) => y * W + x;
const r32 = v => Math.round(v * 32);
const adiff = (a, b) => { let d = (a - b) % 6.2832; if (d > 3.1416) d -= 6.2832; else if (d < -3.1416) d += 6.2832; return d < 0 ? -d : d; };
const rnd = n => Math.floor(Math.random() * n);
// The skill trees are in skills.js, loaded before this file. Without it the game runs with each hero's four first skills.
const SK = typeof Skills !== 'undefined' ? Skills : typeof module !== 'undefined' && typeof require === 'function' ? (() => { try { return require('./skills.js'); } catch (e) { return null; } })() : null;

// ---- ground and objects: the numbers are saved, so never renumber ----
const G = { GRASS: 0, MEADOW: 1, SAND: 2, DIRT: 3, WATER: 4, DEEP: 5, CLAY: 6, FLOOR: 7, PATH: 8, CAVE: 9 };
const O = { NONE: 0, TREE: 1, PINE: 2, BRANCH: 3, PEBBLES: 4, TALL: 5, BERRY: 6, BUSH: 7, ROCK: 8, COAL: 9, COPPER: 10, GLIM: 11,
  SAPLING: 12, FLOWER: 13, EDGE: 14, GRAVE: 15, WOODWALL: 20, STONEWALL: 21, BRICKWALL: 22, WINDOW: 23, DOOR: 24, DOOROPEN: 25, FENCE: 26,
  LANTERN: 27, CHEST: 28, BENCH: 29, KILN: 30, BED: 31, COFFER: 32, PILLAR: 33, ROLL: 35 }; // ROLL: a bedroll, spent by the first hero who wakes on it. BED (31) is the lasting bed.

// ---- items ----
const ITEMS = [], I = {};
const item = (id, key, name, more) => { I[key] = id; ITEMS[id] = { id, key, name, stack: 99, ...more }; };
item(1, 'stick', 'Stick'); item(2, 'pebble', 'Flint'); item(3, 'fibre', 'Fibre');
item(4, 'berry', 'Redberries', { food: 8 }); item(5, 'acorn', 'Acorn', { place: O.SAPLING });
item(6, 'log', 'Timber'); item(7, 'plank', 'Plank'); item(8, 'stone', 'Stone'); item(9, 'coal', 'Coal');
item(10, 'ore', 'Iron ore'); item(11, 'bar', 'Iron bar'); item(12, 'glim', 'Rune shard');
item(13, 'sand', 'Ash', { floor: G.SAND }); item(14, 'clay', 'Clay'); item(15, 'soil', 'Soil', { floor: G.DIRT });
item(16, 'glass', 'Glass'); item(17, 'cloth', 'Tattered cloth');
item(18, 'hpot', 'Health potion', { pot: 'hp', stack: 25 }); item(19, 'mpot', 'Mana potion', { pot: 'mp', stack: 25 });
item(20, 'woodwall', 'Palisade', { place: O.WOODWALL }); item(21, 'stonewall', 'Stone wall', { place: O.STONEWALL });
item(22, 'brickwall', 'Brick wall', { place: O.BRICKWALL }); item(23, 'window', 'Window', { place: O.WINDOW });
item(24, 'door', 'Door', { place: O.DOOR }); item(25, 'fence', 'Fence', { place: O.FENCE });
item(26, 'lantern', 'Brazier', { place: O.LANTERN }); item(27, 'chest', 'Chest', { place: O.CHEST });
item(28, 'bench', 'Workbench', { place: O.BENCH }); item(29, 'kiln', 'Forge', { place: O.KILN });
item(30, 'bed', 'Bedroll', { place: O.ROLL, note: 'Rest on it and you rise there once when you fall. Then it is spent.' });
item(34, 'bed2', 'Bed', { place: O.BED, stack: 9, note: 'Rest in it and you rise there every time you fall.' }); // its recipe is the last line of town-data.js, so that it stays last in RECIPES
 item(31, 'floor', 'Plank floor', { floor: G.FLOOR });
item(32, 'path', 'Flagstones', { floor: G.PATH }); item(33, 'petal', 'Moonpetal');
// gathering tools: crafted, and they wear out
const TIERS = [['flint', 'Flint', 70], ['iron', 'Iron', 200], ['runed', 'Runed', 560]];
['axe', 'pick', 'shovel'].forEach((kind, k) => TIERS.forEach(([tk, tn, dur], t) => item(40 + k * 3 + t, tk + '_' + kind, tn + ' ' + kind, { stack: 1, tool: kind, tier: t + 1, dur })));
// gear: found on monsters with random powers, or crafted plain
const SLOTS = ['Weapon', 'Helm', 'Armour', 'Boots', 'Ring', 'Amulet'];
const gear = (id, key, name, slot, tier, more) => item(id, key, name, { stack: 1, gear: 1, slot, tier, ...more });
[['blade', ['Crude blade', 'Iron sword', 'War blade', 'Dread cleaver'], [[2, 4], [4, 7], [7, 12], [11, 18]]],
  ['sceptre', ['Bone sceptre', 'Iron sceptre', 'Sun sceptre', 'Dawn sceptre'], [[1, 3], [3, 5], [5, 9], [8, 14]]],
  ['staff', ['Gnarled staff', 'Ashwood staff', 'Rune staff', 'Void staff'], [[2, 4], [4, 8], [7, 13], [12, 20]]],
  ['bow', ['Bent bow', 'Hunting bow', 'War bow', 'Nightwood bow'], [[2, 4], [3, 7], [6, 11], [10, 16]]]
].forEach(([w, names, dmg], k) => names.forEach((n, t) => gear(60 + k * 4 + t, w + (t + 1), n, 0, t + 1, { wpn: w, dmg: dmg[t] })));
[['helm', ['Cloth hood', 'Iron helm', 'Great helm', 'Dread visage'], [2, 5, 9, 13]],
  ['armor', ['Padded rags', 'Chain mail', 'Plate harness', 'Dread plate'], [3, 8, 13, 19]],
  ['boots', ['Worn boots', 'Iron greaves', 'Plated boots', 'Dread treads'], [1, 3, 6, 9]]
].forEach(([k, names, arm], j) => names.forEach((n, t) => gear(76 + j * 4 + t, k + (t + 1), n, j + 1, t + 1, { arm: arm[t] })));
gear(88, 'ring1', 'Ring', 4, 1); gear(89, 'amulet1', 'Amulet', 5, 1);

// solid: blocks walking. tool/tier: what it takes. hard: seconds of work with a tier-1 tool, or by hand if no tool is needed.
const OBJ = [];
const obj = (id, name, d) => { OBJ[id] = { name, hard: .4, drop: [], ...d }; };
obj(O.TREE, 'Gnarled oak', { solid: 1, tool: 'axe', tier: 1, hard: 1.6, drop: [['log', 3, 4], ['stick', 1, 2], ['acorn', 0, 2]] });
obj(O.PINE, 'Black pine', { solid: 1, tool: 'axe', tier: 1, hard: 1.6, drop: [['log', 3, 5], ['stick', 1, 2], ['acorn', 0, 1]] });
obj(O.BRANCH, 'Fallen branch', { hard: .25, drop: [['stick', 1, 2]] });
obj(O.PEBBLES, 'Flint', { hard: .25, drop: [['pebble', 1, 2]] });
obj(O.TALL, 'Dry grass', { hard: .25, drop: [['fibre', 1, 2]] });
// bushes, like fallen branches and flint, stand in nobody's way: heroes, townsfolk, monsters, shots and sight all pass (Nick, 2026-12-30)
obj(O.BERRY, 'Redberry bush', { hard: .4, drop: [['berry', 2, 3]], becomes: O.BUSH });
obj(O.BUSH, 'Thornbush', { tool: 'axe', tier: 1, hard: .7, drop: [['stick', 1, 2], ['fibre', 1, 1]] });
obj(O.ROCK, 'Crag rock', { solid: 1, tool: 'pick', tier: 1, hard: 1.3, drop: [['stone', 1, 2], ['pebble', 1, 2]] });
obj(O.COAL, 'Coal seam', { solid: 1, tool: 'pick', tier: 1, hard: 1.6, drop: [['coal', 2, 3]] });
obj(O.COPPER, 'Iron seam', { solid: 1, tool: 'pick', tier: 1, hard: 2, drop: [['ore', 2, 3]] });
obj(O.GLIM, 'Runestone', { solid: 1, tool: 'pick', tier: 2, hard: 3.4, drop: [['glim', 1, 2]] });
obj(O.SAPLING, 'Sapling', { hard: .3, drop: [['acorn', 1, 1]] });
obj(O.FLOWER, 'Moonpetal', { hard: .2, drop: [['petal', 1, 1]] });
obj(O.EDGE, 'Edge of the world', { solid: 1, hard: Infinity });
obj(O.GRAVE, 'Gravestone', { solid: 1, tool: 'pick', tier: 1, hard: 1.2, drop: [['stone', 1, 2]] });
obj(O.COFFER, 'Old coffer', { solid: 1, hard: Infinity });
obj(O.PILLAR, 'Ancient pillar', { solid: 1, hard: Infinity });
for (const it of ITEMS) if (it && it.place && it.place >= 20) obj(it.place, it.name, { solid: 1, hard: .6, drop: [[it.key, 1, 1]], built: 1 });
OBJ[O.DOOROPEN] = { ...OBJ[O.DOOR], solid: 0 };
OBJ[O.LANTERN].solid = 0; OBJ[O.BED].solid = 0; OBJ[O.ROLL].solid = 0;
Object.assign(OBJ[O.STONEWALL], { tool: 'pick', tier: 1, hard: .8 }); Object.assign(OBJ[O.BRICKWALL], { tool: 'pick', tier: 1, hard: .8 });
const DIG = { [G.GRASS]: 'soil', [G.MEADOW]: 'soil', [G.SAND]: 'sand', [G.CLAY]: 'clay' };
const isWater = g => g === G.WATER || g === G.DEEP;
const POWER = [1, 1, 1.9, 3.2];

const RECIPES = [], STATION = ['', 'Workbench', 'Forge'];
const rec = (out, n, station, need) => RECIPES.push({ out: I[out], n, station, need: need.map(([k, c]) => [I[k], c]) });
rec('flint_axe', 1, 0, [['stick', 2], ['pebble', 2], ['fibre', 1]]);
rec('plank', 4, 0, [['log', 1]]); rec('stick', 4, 0, [['log', 1]]);
rec('bench', 1, 0, [['plank', 6]]);
rec('flint_pick', 1, 1, [['stick', 2], ['pebble', 3], ['fibre', 1]]);
rec('flint_shovel', 1, 1, [['stick', 2], ['pebble', 1], ['fibre', 1]]);
rec('chest', 1, 1, [['plank', 8]]);
rec('lantern', 1, 1, [['stone', 3], ['stick', 1], ['coal', 1]]);
rec('kiln', 1, 1, [['stone', 10]]);
rec('woodwall', 4, 1, [['plank', 4]]); rec('door', 1, 1, [['plank', 4]]); rec('floor', 4, 1, [['plank', 2]]);
rec('fence', 4, 1, [['plank', 2], ['stick', 2]]);
rec('stonewall', 4, 1, [['stone', 4]]); rec('path', 4, 1, [['stone', 2]]);
rec('bed', 1, 0, [['fibre', 4], ['stick', 2]]); rec('window', 2, 1, [['glass', 2], ['plank', 1]]);
rec('staff1', 1, 1, [['stick', 4], ['fibre', 1]]); rec('bow1', 1, 1, [['stick', 3], ['fibre', 2]]);
rec('helm1', 1, 1, [['cloth', 2]]); rec('armor1', 1, 1, [['cloth', 4]]); rec('boots1', 1, 1, [['cloth', 2]]);
for (const k of ['axe', 'pick', 'shovel']) rec('iron_' + k, 1, 1, [['stick', 2], ['bar', k === 'shovel' ? 2 : 3]]);
for (const k of ['axe', 'pick', 'shovel']) rec('runed_' + k, 1, 1, [['stick', 2], ['bar', 2], ['glim', 3]]);
rec('bar', 1, 2, [['ore', 2], ['coal', 1]]); rec('coal', 1, 2, [['log', 2]]);
rec('hpot', 1, 2, [['berry', 4]]); rec('mpot', 1, 2, [['petal', 3]]);
rec('staff2', 1, 2, [['log', 2], ['bar', 2]]); rec('bow2', 1, 2, [['stick', 3], ['fibre', 3], ['bar', 1]]);
rec('helm2', 1, 2, [['bar', 3]]); rec('armor2', 1, 2, [['bar', 6]]); rec('boots2', 1, 2, [['bar', 3]]);
rec('glass', 2, 2, [['sand', 2], ['coal', 1]]); rec('brickwall', 2, 2, [['clay', 3], ['coal', 1]]);
// added after the first version: new recipes go at the end, so the numbers screens send stay the same
rec('blade1', 1, 1, [['stick', 2], ['pebble', 3]]); rec('sceptre1', 1, 1, [['stick', 3], ['pebble', 1], ['fibre', 1]]);
rec('blade2', 1, 2, [['stick', 1], ['bar', 3]]); rec('sceptre2', 1, 2, [['stick', 2], ['bar', 2]]);

// ---- classes: tank, healer, glass cannon, and a bow-and-traps all-rounder ----
const STAT = ['str', 'dex', 'vit', 'ene'], STATN = ['Strength', 'Dexterity', 'Vitality', 'Energy'];
const STATD = ['Strength: harder blows for an Oathguard', 'Dexterity: more critical strikes and armour, and harder shots for a Ranger', 'Vitality: more life', 'Energy: more mana, and stronger spells for a Mender or Arcanist'];
// life and mana: [at level 1, per level, per point of vitality or energy]. hit: what a plain attack is worth.
const CLASSES = [
  { name: 'Oathguard', role: 'Tank', wpn: 'blade', main: 0, st: [25, 15, 25, 10], life: [34, 2.5, 3], mana: [10, 1, 1], atk: .5, range: 3.2, hit: 1,
    blurb: 'A sworn knight in heavy plate. Monsters turn on the Oathguard first, and break against the shield.',
    skills: [
      { n: 'Judgement', lvl: 1, mp: 3, cd: .6, d: r => `Sweep every foe in front of you for ${110 + 12 * r}% damage.` },
      { n: 'Hammerfall', lvl: 3, mp: 8, cd: 4, d: r => `Strike the ground: ${90 + 15 * r}% damage to everything close, stunned for ${(1 + .1 * r).toFixed(1)} seconds.` },
      { n: 'Aegis', lvl: 6, mp: 12, cd: 16, d: r => `For 12 seconds you and friends nearby gain ${10 + 5 * r} armour and deal ${10 + 2 * r}% more damage.` },
      { n: 'Iron vow', lvl: 2, passive: 1, d: r => `Always on: +${6 * r}% life and +${4 * r} armour.` }] },
  { name: 'Mender', role: 'Healer', wpn: 'sceptre', main: 3, st: [15, 15, 20, 25], life: [26, 2, 2], mana: [20, 1.5, 1.5], atk: .6, range: 7.5, hit: .8,
    blurb: 'Keeps the party standing, raises the fallen, and stings from a distance with bolts of light.',
    skills: [
      { n: 'Mend', lvl: 1, mp: 6, cd: 1.5, d: r => `Heal yourself and friends nearby for about ${mendBase(r, 1)} life (more with level and energy). Friends who have fallen get back up.` },
      { n: 'Daybreak', lvl: 1, mp: 5, cd: 1.2, d: r => `Call a shaft of light down on a foe: ${150 + 14 * r}% damage to it and to anything standing beside it.` },
      { n: 'Sanctuary', lvl: 6, mp: 14, cd: 18, d: r => `For 10 seconds friends nearby take 25% less damage and regain ${2 + r} life each second.` },
      { n: 'Devotion', lvl: 2, passive: 1, d: r => `Always on: +${8 * r}% healing and +${8 * r}% mana recovery.` }] },
  { name: 'Arcanist', role: 'Glass cannon', wpn: 'staff', main: 3, st: [10, 15, 10, 40], life: [18, 1, 1.5], mana: [28, 2, 2], atk: .55, range: 8.5, hit: 1,
    blurb: 'Fire, frost and lightning. Nothing hits harder, and nothing falls over faster.',
    skills: [
      { n: 'Fireball', lvl: 1, mp: 5, cd: .6, d: r => `A ball of fire that bursts for ${160 + 18 * r}% damage.` },
      { n: 'Frost ring', lvl: 3, mp: 9, cd: 3, d: r => `Ice bursts out around you: ${90 + 12 * r}% damage, and foes crawl for ${(2 + .2 * r).toFixed(1)} seconds.` },
      { n: 'Stormlash', lvl: 6, mp: 11, cd: 1.2, d: r => `Lightning that leaps between ${3 + Math.floor(r / 2)} foes for ${140 + 15 * r}% damage each.` },
      { n: 'Overcharge', lvl: 2, passive: 1, d: r => `Always on: +${7 * r}% damage.` }] },
  { name: 'Ranger', role: 'All-rounder', wpn: 'bow', main: 1, st: [18, 27, 20, 10], life: [26, 2, 2.2], mana: [14, 1, 1.2], atk: .5, range: 9, hit: 1,
    blurb: 'A hunter with a bow, a bag of traps, and a way with the bones of dead owls.',
    skills: [
      { n: 'Volley', lvl: 1, mp: 4, cd: .6, d: r => `Loose ${3 + Math.floor(r / 4)} arrows in a fan, each for ${70 + 6 * r}% damage.` },
      { n: 'Snare trap', lvl: 3, mp: 7, cd: 2.5, d: r => `Set a trap ahead of you. The first monster to step on it takes ${150 + 18 * r}% damage with its pack and is pinned for ${(2 + .2 * r).toFixed(1)} seconds.` },
      { n: 'Bone owls', lvl: 6, mp: 14, cd: 20, d: r => { const n = 1 + Math.floor((r + 1) / 3); return `Raise ${n} skeleton owl${n > 1 ? 's' : ''} from the dead. ${n > 1 ? 'They hunt' : 'It hunts'} beside you for 40 seconds, striking for ${35 + 5 * r}% damage.`; } },
      { n: 'Keen eye', lvl: 2, passive: 1, d: r => `Always on: +${3 * r}% critical strike and +${4 * r}% damage.` }] }
];
function mendBase(r, lvl) { return Math.round(8 + 3 * r + 1.5 * lvl); }
const DEATH = { wait: 6000, xpLoss: 0 }; // what falling costs: seconds on the ground, and a share of this level's experience
const need = l => Math.round(28 * Math.pow(l, 1.75)); // experience to finish level l

// ---- gear powers ----
// stat, text, 1 if the name goes in front, name, value at item level 0, growth per item level, slots (w h c b r n)
const AFF = [
  ['life', '+# life', 0, 'of the Ox', 5, 1.3, 'hcbrn'], ['mana', '+# mana', 0, 'of the Mind', 4, 1, 'whrn'],
  ['dmg', '+#% damage', 1, 'Cruel', 10, 3, 'wn'], ['armor', '+# armour', 1, 'Sturdy', 3, .8, 'hcbr'],
  ['crit', '+#% critical strike', 0, 'of Precision', 3, .4, 'whrn'], ['ms', '+#% movement speed', 0, 'of Haste', 6, .6, 'b'],
  ['leech', '+# life per hit', 1, 'Vampiric', 1, .12, 'wr'], ['regen', '+# life every 5 seconds', 0, 'of Mending', 2, .4, 'hcrn'],
  ['mregen', '+#% mana recovery', 0, 'of Insight', 10, 2, 'whrn'], ['mf', '+#% better loot', 0, 'of Fortune', 8, 1.5, 'hbrn'],
  ['str', '+# strength', 0, 'of Might', 2, .4, 'whcbrn'], ['dex', '+# dexterity', 0, 'of Skill', 2, .4, 'whcbrn'],
  ['vit', '+# vitality', 0, 'of Vigour', 2, .4, 'whcbrn'], ['ene', '+# energy', 0, 'of Wit', 2, .4, 'whcbrn'],
  ['ias', '+#% attack speed', 1, 'Swift', 6, .8, 'wn'], ['fire', 'Adds # fire damage', 1, 'Flaming', 1, .5, 'wr'],
  ['thorns', 'Attackers take # damage', 1, 'Spiked', 1, .5, 'hc']
];
const QN = ['', 'Magic', 'Rare', 'Relic'];
const RA = ['Grim', 'Ash', 'Hollow', 'Dusk', 'Bitter', 'Raven', 'Thorn', 'Wraith', 'Cinder', 'Pale', 'Gloom', 'Dire', 'Ember', 'Stone', 'Night', 'Blood'];
const RB = ['Talon', 'Whisper', 'Ward', 'Bane', 'Vow', 'Song', 'Brand', 'Shroud', 'Grasp', 'Howl', 'Mark', 'Spire', 'Thirst', 'Veil', 'Oath', 'Fang'];
const UNIQ = [ // relics: one of a kind, always the same powers
  ['Gravecaller', 'blade3', [2, 60, 6, 4, 0, 25]], ['Mercy of Dawn', 'sceptre3', [2, 40, 8, 60, 1, 30]],
  ['The Last Ember', 'staff3', [2, 55, 15, 8, 1, 30]], ["Widow's Whisper", 'bow3', [2, 50, 14, 20, 4, 10]],
  ['Crown of the Hollow King', 'helm4', [3, 12, 0, 30, 9, 25]], ['Oathkeeper', 'armor3', [3, 15, 12, 8, 16, 6]],
  ['Wraithstep', 'boots2', [5, 25, 11, 6, 9, 15]], ['Band of Cinders', 'ring1', [15, 5, 2, 20, 1, 15]], ['The Pale Eye', 'amulet1', [4, 8, 13, 8, 8, 40]]
];
// gear meta: [quality 0-3, item level, name seed or relic number, [power, value, power, value...], weapon level]
// The weapon level is only on weapons that were found, bought or won since weapons began to scale. One without it (crafted,
// or from before) keeps the plain damage of its kind, so nothing a player already owns ever changes.
const WPN_GROW = .05, WPN_FROM = [1, 3, 6, 9]; // growth per level above the level where each kind of weapon starts to turn up
const weaponLevel = (area, hero) => area + Math.max(0, Math.floor((hero - area) / 2)); // the area sets the floor, and a hero beyond it adds half the difference
function weaponDmg(s) {
  const it = ITEMS[s[0]], k = 1 + WPN_GROW * Math.max(0, ((s[3] && s[3][4]) || 0) - WPN_FROM[it.tier - 1]);
  const t = 1 + TEMPER * plusOf(s); return [Math.round(it.dmg[0] * k * t), Math.round(it.dmg[1] * k * t)];
}
const TEMPER = .08, plusOf = s => (s && s[3] && s[3][5]) | 0, armOf = s => Math.round((ITEMS[s[0]].arm || 0) * (1 + TEMPER * 1.5 * plusOf(s))); // a smith's work on a thing: each step makes a weapon hit 8% harder, armour turn 12% more
// ---- how gear is made ----
// The way the old action games do it, in five steps:
//   1. what dropped it leans the kind of thing (LEAN: a Gravebow leaves weapons, a Wraith leaves rings and amulets)
//   2. the area sets how good a base it can be (plain bow, hunter's bow...) and the item level
//   3. luck sets the quality: relic, rare, magic or plain. Better loot helps less and less the rarer the quality
//   4. the quality sets how many powers: magic one in front and one behind at most, rare up to three of each
//   5. every power has five ranks with their own names. A rank opens at a level (RANK_AT), higher ranks are likelier,
//      and the number is drawn inside the rank, never above what the item level allows
// Every piece is made from its own seed (the third part of its meta), so the same seed, base, level and quality
// always give the same powers. A seed of NEW or more marks gear made this way. Gear from before has a smaller one
// and keeps the name and numbers it always had.
const NEW = 60000;
const RANK_AT = [1, 5, 10, 16, 23], RANK_W = 2.3; // the level where each rank opens, and how much likelier a rank is than the one below it
const RANKS = [ // the name of each rank, for the powers of AFF in order
  ['of the Hare', 'of the Ox', 'of the Bear', 'of the Mammoth', 'of the Leviathan'], ['of the Mind', 'of the Seer', 'of the Sage', 'of the Oracle', 'of the Deep'],
  ['Jagged', 'Cruel', 'Savage', 'Merciless', 'Ruinous'], ['Sturdy', 'Stout', 'Ironbound', 'Warding', 'Unyielding'],
  ['of Precision', 'of the Hawk', 'of Piercing', 'of the Assassin', 'of Slaughter'], ['of Pace', 'of Haste', 'of the Hound', 'of the Wind', 'of the Gale'],
  ['Thirsting', 'Vampiric', 'Bloodfed', 'Sanguine', 'Ravening'], ['of Mending', 'of Renewal', 'of Regrowth', 'of the Hydra', 'of the Phoenix'],
  ['of Insight', 'of Clarity', 'of Focus', 'of Lucidity', 'of the Wellspring'], ['of Luck', 'of Fortune', 'of Plenty', 'of the Magpie', 'of the Hoard'],
  ['of Might', 'of Brawn', 'of the Giant', 'of the Titan', 'of the Colossus'], ['of Skill', 'of Finesse', 'of the Cat', 'of the Viper', 'of the Shade'],
  ['of Vigour', 'of Health', 'of Stamina', 'of the Oak', 'of the Mountain'], ['of Wit', 'of Cunning', 'of Brilliance', 'of the Magus', 'of the Stars'],
  ['Quick', 'Swift', 'Darting', 'Blurring', 'Lightning'], ['Smouldering', 'Flaming', 'Blazing', 'Searing', 'Infernal'], ['Barbed', 'Spiked', 'Thorned', 'Bristling', 'Razor']
];
const AFF_W = [10, 10, 8, 10, 7, 6, 5, 8, 8, 5, 8, 8, 8, 8, 5, 7, 6]; // how often each power turns up
const LEAN0 = [26, 14, 16, 14, 15, 15]; // weapon, helm, armour, boots, ring, amulet: the share of each when nothing leans it
const LEAN = [[18, 16, 26, 16, 12, 12], [40, 12, 12, 12, 12, 12], [18, 10, 10, 14, 26, 22], [16, 12, 10, 10, 24, 28], [18, 22, 14, 26, 10, 10], [34, 14, 24, 10, 9, 9]]; // by monster, in the order of MOBS
const RA2 = [...RA, 'Sorrow', 'Gallow', 'Rime', 'Murk', 'Iron', 'Bone', 'Storm', 'Widow', 'Barrow', 'Hex', 'Rust', 'Moon', 'Vile', 'Black', 'Wyrm', 'Dread'];
const RB2 = [['Fang', 'Bane', 'Brand', 'Thirst', 'Howl', 'Talon', 'Bite', 'Edge', 'Scourge', 'Ruin', 'Sting', 'Reaver'], ['Crown', 'Visage', 'Brow', 'Veil', 'Hood', 'Cowl', 'Mask', 'Crest'],
  ['Ward', 'Shroud', 'Shell', 'Hide', 'Mantle', 'Embrace', 'Carapace', 'Bulwark'], ['Tread', 'Stride', 'Trail', 'Spur', 'Track', 'March', 'Pace', 'Path'],
  ['Oath', 'Vow', 'Mark', 'Coil', 'Knot', 'Band', 'Loop', 'Grasp'], ['Whisper', 'Song', 'Eye', 'Heart', 'Token', 'Charm', 'Tear', 'Spire']];
const seeded = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; // the same numbers from the same seed, on every device
const newSeed = () => NEW + rnd(940000);
const pickW = (list, w, R) => { let t = R() * w.reduce((a, b) => a + b, 0), k = 0; while (k < list.length - 1 && (t -= w[k]) >= 0) k++; return list[k]; };
const powerTop = (a, lvl) => Math.min(AFF[a][0] === 'ms' ? 30 : 999, Math.max(1, Math.round(AFF[a][4] + AFF[a][5] * lvl))); // the most a power can be at an item level
const rankTop = (a, r) => r < 4 ? Math.round(AFF[a][4] + AFF[a][5] * (RANK_AT[r + 1] - 1)) : 999;
const rankLow = (a, r) => r ? rankTop(a, r - 1) + 1 : 1;
const rankOf = (a, v) => { let r = 0; while (r < 4 && v > rankTop(a, r)) r++; return r; }; // the rank a number belongs to, so the name needs nothing stored
const reroll = (s, q, lvl) => { const slot = ITEMS[s[0]].slot, seed = newSeed(), m = [q, lvl, seed, rollPowers(slot, lvl, powerCount(q, lvl), seeded(seed))]; if (s[3][4] || s[3][5]) m.push(s[3][4] || 0); if (s[3][5]) m.push(s[3][5]); return [s[0], 1, 0, m]; }; // new powers, the same strength
function rollPowers(slot, ilvl, n, R) { // R: where the luck comes from (a seeded one for a drop)
  R = R || Math.random;
  const pool = AFF.map((a, i) => i).filter(i => AFF[i][6].includes('whcbrn'[slot])), out = [], side = [0, 0], most = n <= 2 ? 1 : 3;
  for (; n > 0 && pool.length; n--) {
    let c = pool.filter(i => side[AFF[i][2]] < most); if (!c.length) c = pool; // names in front and names behind fill evenly, until one side runs out
    const a = pickW(c, c.map(i => AFF_W[i]), R); pool.splice(pool.indexOf(a), 1); side[AFF[a][2]]++;
    const top = powerTop(a, ilvl), ranks = [0, 1, 2, 3, 4].filter(r => !r || (ilvl >= RANK_AT[r] && rankLow(a, r) <= top));
    const r = pickW(ranks, ranks.map(r => Math.pow(RANK_W, r)), R), hi = Math.min(rankTop(a, r), top), lo = Math.min(rankLow(a, r), top);
    out.push(a, r ? lo + Math.floor(R() * (hi - lo + 1)) : clamp(Math.round(Math.min(AFF[a][4] + AFF[a][5] * ilvl, AFF[a][4] + AFF[a][5] * (RANK_AT[1] - 1)) * (.6 + .4 * R())), 1, hi)); // the first rank is drawn as gear always was
  }
  return out;
}
const powerCount = (q, ilvl, R) => { const r = n => Math.floor((R || Math.random)() * n); return q === 1 ? 1 + r(2) : q === 2 ? 3 + r(2) + (ilvl >= 8 ? r(2) : 0) : 0; };
const lessAndLess = (mf, half) => mf * half / (mf + half); // better loot counts in full for magic, and tails off for rare and relic
function rollItem(ilvl, mf, cls, boost, minQ, hero, lean) { // hero: the level of whoever it is for, when ilvl is the area's. lean: the shares of LEAN
  const slot = pickW([0, 1, 2, 3, 4, 5], lean || LEAN0, Math.random);
  if (!slot && hero) ilvl = weaponLevel(ilvl, hero);
  const maxT = clamp(1 + Math.floor(ilvl / 3), 1, 4), tier = slot > 3 ? 1 : Math.random() < .55 ? maxT : 1 + rnd(maxT);
  const wpn = CLASSES[Math.random() < .65 ? cls : PLAYABLE[rnd(PLAYABLE.length)]].wpn, id = I[[wpn, 'helm', 'armor', 'boots', 'ring', 'amulet'][slot] + tier];
  const q0 = Math.random(), relic = .012 * boost * (1 + lessAndLess(mf, 250) / 100), rare = .07 * boost * (1 + lessAndLess(mf, 600) / 100), magic = Math.min(.6, .3 * boost * (1 + mf / 100));
  let q = q0 < relic ? 3 : q0 < relic + rare ? 2 : q0 < relic + rare + magic ? 1 : 0;
  q = Math.max(q, minQ | 0, slot > 3 ? 1 : 0);
  if (q === 3) {
    const fit = UNIQ.map((u, i) => i).filter(i => { const it = ITEMS[I[UNIQ[i][1]]]; return it.slot === slot && it.tier <= maxT && (!it.wpn || it.wpn === wpn); });
    if (fit.length) { const u = fit[rnd(fit.length)]; return [I[UNIQ[u][1]], 1, 0, [3, ilvl, u, UNIQ[u][2].slice(), ...(slot ? [] : [ilvl])]]; }
    q = 2;
  }
  const seed = newSeed(), R = seeded(seed);
  let powers = rollPowers(slot, ilvl, powerCount(q, ilvl, R), R);
  if (!q && R() < .12) powers = slot ? [3, 1 + Math.floor(R() * (1 + ilvl / 4))] : [2, 5 + Math.floor(R() * 11)]; // a plain thing that is better made: a little armour, or a little damage on a weapon
  return [id, 1, 0, [q, ilvl, seed, powers, ...(slot ? [] : [ilvl])]];
}
function itemName(s) { const n = itemName0(s), k = plusOf(s); return k ? n + ' +' + k : n; }
function itemName0(s) {
  const it = ITEMS[s[0]], m = s[3];
  if (!m) return it.name;
  const made = m[2] >= NEW;
  if (!m[0]) return made && m[3].length ? 'Superior ' + it.name.toLowerCase() : it.name;
  if (m[0] === 3) return UNIQ[m[2]][0];
  if (m[0] === 2) return made ? RA2[m[2] % RA2.length] + ' ' + RB2[it.slot][Math.floor(m[2] / 64) % RB2[it.slot].length] : RA[m[2] % RA.length] + ' ' + RB[Math.floor(m[2] / 64) % RB.length];
  let pre = '', suf = '';
  for (let i = 0; i < m[3].length; i += 2) { const a = AFF[m[3][i]], n = made ? RANKS[m[3][i]][rankOf(m[3][i], m[3][i + 1])] : a[3]; if (a[2]) pre = pre || n + ' '; else suf = suf || ' ' + n; }
  return pre + it.name + suf;
}
function itemLines(s) {
  const it = ITEMS[s[0]], l = [];
  if (it.gear) {
    const m = s[3] || [0, 1, 0, []];
    l.push((m[0] ? QN[m[0]] + ' ' : '') + (m[0] > 1 ? it.name.toLowerCase() : SLOTS[it.slot].toLowerCase()) + (it.wpn ? ', for a ' + CLASSES.find(c => c.wpn === it.wpn).name : ''));
    if (it.dmg) { const d = weaponDmg(s); l.push(`Damage ${d[0]} to ${d[1]}` + (m[4] ? ` (weapon level ${m[4]})` : '')); }
    if (it.arm) l.push(`Armour ${armOf(s)}`);
    if (plusOf(s)) l.push(`Tempered ${plusOf(s)} time${plusOf(s) > 1 ? 's' : ''} by a smith`);
    for (let i = 0; i < m[3].length; i += 2) l.push(AFF[m[3][i]][1].replace('#', m[3][i + 1]));
  } else if (it.tool) l.push({ axe: 'Fells trees', pick: 'Breaks rock and ore', shovel: 'Hold it to dig the ground' }[it.tool], `Wear left: ${Math.round(s[2] / it.dur * 100)}%`);
  else if (it.pot) l.push(it.pot === 'hp' ? 'Restores nearly half your life' : 'Restores half your mana');
  else if (it.food) l.push('A mouthful of life');
  else if (it.scroll) l.push('Read it to open a wayfire to the nearest town', 'Step through again to come back');
  else if (it.place || it.floor !== undefined) l.push('Place it in the world');
  else l.push('Crafting material');
  return l;
}
// everything a character's numbers come from: class, level, spent points and worn gear
function calc(ch) {
  const c = CLASSES[ch.cls], b = {}; for (const a of AFF) b[a[0]] = 0;
  let min = 1, max = 2, arm = 0;
  for (const s of ch.eq) if (s) { const it = ITEMS[s[0]], a = s[3] ? s[3][3] : []; if (it.dmg) [min, max] = weaponDmg(s); arm += armOf(s); for (let i = 0; i + 1 < a.length; i += 2) b[AFF[a[i]][0]] += a[i + 1]; }
  const st = ch.st.map((v, i) => v + b[STAT[i]]), pas = ch.sk[3] || 0, cls = ch.cls;
  const mult = (1 + st[c.main] * .012 + b.dmg / 100 + (cls === 3 ? .04 : cls === 2 ? .07 : 0) * pas) * c.hit;
  const out = { st, life: Math.round((c.life[0] + (ch.lvl - 1) * c.life[1] + st[2] * c.life[2] + b.life) * (cls === 0 ? 1 + .06 * pas : 1)),
    mana: Math.round(c.mana[0] + (ch.lvl - 1) * c.mana[1] + st[3] * c.mana[2] + b.mana),
    min: (min + b.fire) * mult, max: (max + b.fire) * mult, armor: Math.round(arm + b.armor + st[1] * .15 + (cls === 0 ? 4 * pas : 0)),
    crit: Math.min(60, 5 + st[1] * .1 + b.crit + (cls === 3 ? 3 * pas : 0)), atk: c.atk / (1 + b.ias / 100), speed: 4.1 * (1 + Math.min(35, b.ms) / 100),
    leech: b.leech, regen: .3 + b.regen / 5, mreg: (1 + st[3] * .03) * (1 + b.mregen / 100 + (cls === 1 ? .08 * pas : 0)), mf: b.mf, thorns: b.thorns,
    heal: (1 + st[3] * .01) * (1 + (cls === 1 ? .08 * pas : 0)) };
  return SK && ch.tr ? SK.calc(ch, out) : out; // the trees' own always-on skills
}

// ---- monsters ----
const MOBS = [
  { n: 'Rotwalker', hp: 16, dmg: 5, sp: 1.5, xp: 9, cd: 1.3, r: .36, mat: ['cloth', .4] },
  { n: 'Gravebow', hp: 11, dmg: 4, sp: 1.8, xp: 11, cd: 2, r: .32, ranged: 1, mat: ['stick', .3] },
  { n: 'Cinder imp', hp: 8, dmg: 3, sp: 3.3, xp: 8, cd: .9, r: .28, mat: ['coal', .3] },
  { n: 'Wraith', hp: 14, dmg: 7, sp: 2.3, xp: 16, cd: 1.4, r: .34, mat: ['glim', .15] },
  { n: 'Crag crawler', hp: 20, dmg: 6, sp: 2.5, xp: 13, cd: 1.1, r: .4, mat: ['ore', .3] },
  { n: 'Brute', hp: 55, dmg: 12, sp: 1.7, xp: 36, cd: 1.7, r: .55, mat: ['bar', .3] },
  { n: 'The Hollow King', hp: 420, dmg: 15, sp: 2.1, xp: 500, cd: 1.6, r: .8, boss: 1 }
];
// All four classes are open. Three kinds of monster (plus the king) roam; the rest are written and wait for their art.
const PLAYABLE = [3, 2, 0, 1], LIVE = [0, 1, 2];
const ELITE = ['Swift', 'Mighty', 'Stoneskin'], EN = ['Grimjaw', 'Ashmaw', 'Old Marrow', 'Blacktongue', 'Sorrow', 'Gallowsmile', 'Rustfang', 'Mournclaw', 'Coldhand', 'Bitterroot'];
const mobName = (id, kind, flags) => flags & 1 ? `${EN[id % EN.length]} the ${ELITE[flags >> 4 & 3] || 'Cruel'}` : MOBS[kind].n;
// Monsters grow with distance from the first fire: the old first town in the middle of the map, or wherever the players of a
// world made with the new start lit theirs (founding.js moves the origin; until then it is the middle).
const ZONE0 = [CX, CY], zoneFrom = (x, y) => { ZONE0[0] = x; ZONE0[1] = y; };
let REG = null; // the regions of the act world that is open (landOf below), or null in every older kind of world
const zone = (x, y) => REG ? REG.zone(x, y) : clamp(1 + Math.floor((Math.hypot(x - ZONE0[0], y - ZONE0[1]) - 8) / 6), 1, 14);

// ---- world generation: only + and * so every phone and browser builds the identical map from the seed ----
function hash(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245); h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
function noise(x, y, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, s), b = hash(x0 + 1, y0, s), c = hash(x0, y0 + 1, s), d = hash(x0 + 1, y0 + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s) => noise(x, y, s) * .55 + noise(x * 2, y * 2, s + 7) * .3 + noise(x * 4, y * 4, s + 13) * .15;
// The open map's numbers. Frozen once a world has been made with them: a change needs a new number for `wild`.
const OPEN = { crag: .56, fill: .5, lone: .045, glim: .15, copper: .22, coal: .12, runes: 16, outcrop: .84, grove: .15, glade: .025, wood: .03, plain: .008 };
function generate(seed, wild) { // wild: a world made with the new start. It has no town; its players found the town. Without it nothing here may ever change.
  // wild 2: the open map as well. Fewer trees, crags and ore, in groves and clumps with room to walk between. What wild 0 and wild 1 make may never change.
  const g = new Uint8Array(N), o = new Uint8Array(N), c = W / 2, open = wild >= 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = at(x, y);
    if (!x || !y || x === W - 1 || y === H - 1) { g[i] = G.DEEP; o[i] = O.EDGE; continue; }
    const dx = (x - c) / c, dy = (y - c) / c, d2 = dx * dx + dy * dy, near = (x - c) * (x - c) + (y - c) * (y - c);
    let e = fbm(x / 20, y / 20, seed) + .22 - d2 * .5;
    if (near < 90) e = Math.max(e, .55);
    const r = hash(x, y, seed + 99);
    if (e < .33) { g[i] = e < .25 ? G.DEEP : G.WATER; continue; }
    if (e < .385) { g[i] = fbm(x / 6, y / 6, seed + 5) > .6 ? G.CLAY : G.SAND; if (r < .025) o[i] = O.PEBBLES; continue; }
    const m = fbm(x / 15, y / 15, seed + 31);
    if (m > .575 && near > 80) {
      g[i] = G.CAVE;
      if (open) { // stony ground that can be walked: crags stand in clumps, ore among them, a lone rock here and there
        const r2 = hash(x, y, seed + 131);
        if (r < (fbm(x / 4, y / 4, seed + 83) > OPEN.crag ? OPEN.fill : OPEN.lone)) o[i] = m > .68 && r2 < OPEN.glim ? O.GLIM : m > .6 && r2 < OPEN.copper ? O.COPPER : r2 > 1 - OPEN.coal ? O.COAL : O.ROCK;
        else if (r > .965) o[i] = O.PEBBLES;
        continue;
      }
      const t = noise(x / 7, y / 7, seed + 41) - .5;
      if (t * t < .0022) { if (r < .06) o[i] = O.PEBBLES; continue; }
      o[i] = m > .68 && r < .10 ? O.GLIM : m > .6 && r < .18 ? O.COPPER : r > .9 ? O.COAL : O.ROCK;
      continue;
    }
    const f = fbm(x / 11, y / 11, seed + 61);
    g[i] = f > .52 ? G.MEADOW : G.GRASS;
    if (near < 5) continue;
    if (open && near > 150 && noise(x / 5, y / 5, seed + 91) > OPEN.outcrop && hash(x, y, seed + 137) < .3) { // an outcrop in the grass: a few rocks, now and then coal or copper
      const r2 = hash(x, y, seed + 131); o[i] = r2 < .1 ? O.COPPER : r2 > .85 ? O.COAL : O.ROCK; continue;
    }
    const trees = near < 60 ? .03 : open ? (f > .56 ? (noise(x / 5, y / 5, seed + 87) > .47 ? OPEN.grove : OPEN.glade) : f > .48 ? OPEN.wood : OPEN.plain) : f > .56 ? .24 : f > .48 ? .08 : .02;
    if (r < trees) o[i] = noise(x / 18, y / 18, seed + 71) > .5 ? O.PINE : O.TREE;
    else if (r < trees + .022) o[i] = O.BRANCH;
    else if (r < trees + .036) o[i] = O.PEBBLES;
    else if (r < trees + .1) o[i] = O.TALL;
    else if (r < trees + .11) o[i] = O.BERRY;
    else if (r < trees + .125) o[i] = O.FLOWER;
  }
  if (open) { // however the hills fall, a world has runestones enough for the runed tools: plain rocks that can be walked up to turn into them
    let n = 0; for (let i = 0; i < N; i++) if (o[i] === O.GLIM) n++;
    for (let k = 0; k < 40000 && n < OPEN.runes; k++) {
      const x = 2 + Math.floor(hash(k, 1, seed + 401) * (W - 4)), y = 2 + Math.floor(hash(k, 2, seed + 401) * (H - 4)), i = at(x, y);
      if (o[i] === O.ROCK && (x - c) * (x - c) + (y - c) * (y - c) > 400 && [i - 1, i + 1, i - W, i + W].some(j => !o[j] && !isWater(g[j]))) { o[i] = O.GLIM; n++; }
    }
  }
  const put = (x, y, gg, oo) => { const i = at(x, y); if (gg !== undefined) g[i] = gg; if (oo !== undefined) o[i] = oo; };
  // The first town, where everyone starts: a square, four braziers that keep monsters from rising nearby, and three old houses
  if (!wild) for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) if (dx * dx + dy * dy <= 86) put(c + dx, c + dy, dx * dx + dy * dy <= 13 ? G.PATH : undefined, 0);
  if (!wild) for (const [dx, dy] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) put(c + dx, c + dy, undefined, O.LANTERN);
  const houses = [], house = (x0, y0, door, inside) => {
    houses.push({ x: x0, y: y0, w: 5, h: 5 });
    for (let y = y0; y < y0 + 5; y++) for (let x = x0; x < x0 + 5; x++) { const wall = x === x0 || y === y0 || x === x0 + 4 || y === y0 + 4; put(x, y, wall ? G.PATH : G.FLOOR, wall ? O.STONEWALL : 0); }
    put(door[0], door[1], undefined, O.DOOR); for (const [x, y, oo] of inside) put(x, y, undefined, oo);
  };
  if (!wild) house(c - 8, c - 3, [c - 4, c - 1], [[c - 7, c - 2, O.BENCH], [c - 7, c, O.CHEST]]);     // the workshop
  if (!wild) house(c + 4, c - 3, [c + 4, c - 1], [[c + 7, c - 2, O.KILN], [c + 7, c, O.CHEST]]);       // the smithy
  if (!wild) house(c - 2, c - 9, [c, c - 5], [[c - 1, c - 8, O.BED], [c + 1, c - 8, O.BED]]);          // the rest house
  if (!wild) for (const [x, y] of [[c - 4, c - 2], [c - 4, c], [c + 4, c - 2], [c + 4, c]]) put(x, y, undefined, O.WINDOW);
  if (wild) { // the clearing where the first heroes wake: what a first axe and a campfire are made of always lies within a few steps
    const lay = (oo, n, r0, r1, salt) => {
      for (let k = 0; k < 80 && n; k++) {
        const dx = Math.floor(hash(k, salt, seed + 301) * 19) - 9, dy = Math.floor(hash(k, salt + 1, seed + 301) * 19) - 9, d = dx * dx + dy * dy, i = at(c + dx, c + dy);
        if (d >= r0 * r0 && d <= r1 * r1 && !o[i] && g[i] < 2) { o[i] = oo; n--; }
      }
    };
    lay(O.TREE, 3, 6, 9, 9); lay(O.BERRY, 3, 4, 8, 7); lay(O.BRANCH, 8, 3, 7.5, 1); lay(O.PEBBLES, 6, 3, 7.5, 3); lay(O.TALL, 5, 3, 7.5, 5);
  }
  const land = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const i = at(x + dx, y + dy); if (isWater(g[i]) || o[i] === O.EDGE) return false; } return true; };
  const far = (l, x, y, d) => l.every(s => (s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y) >= d * d);
  // the Hollow King's court: the farthest solid ground from the fire
  let boss = [c + 40, c], bd = 0;
  for (let t = 0; t < 400; t++) {
    const x = 12 + Math.floor(hash(t, 3, seed + 223) * (W - 24)), y = 12 + Math.floor(hash(t, 4, seed + 223) * (H - 24)), d = (x - c) * (x - c) + (y - c) * (y - c);
    if (d > bd && land(x, y, 3)) { bd = d; boss = [x, y]; }
  }
  for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (dx * dx + dy * dy <= 46) put(boss[0] + dx, boss[1] + dy, G.PATH, 0);
  for (const [dx, dy] of [[4, 4], [-4, 4], [4, -4], [-4, -4]]) put(boss[0] + dx, boss[1] + dy, undefined, O.PILLAR);
  // ruins: broken walls around an old coffer
  const sites = [];
  for (let t = 0; t < 700 && sites.length < 12; t++) {
    const x = 9 + Math.floor(hash(t, 1, seed + 211) * (W - 18)), y = 9 + Math.floor(hash(t, 2, seed + 211) * (H - 18));
    if ((x - c) * (x - c) + (y - c) * (y - c) < 324 || !land(x, y, 4) || !far(sites, x, y, 13) || !far([boss], x, y, 14)) continue;
    sites.push([x, y]);
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const ring = Math.max(dx < 0 ? -dx : dx, dy < 0 ? -dy : dy), h = hash(x + dx, y + dy, seed + 7);
      if (ring < 3) put(x + dx, y + dy, G.PATH, 0);
      else if (ring === 3) put(x + dx, y + dy, undefined, dx === 0 || dy === 0 ? 0 : h < .62 ? O.STONEWALL : 0);
      else if (h < .09 && !o[at(x + dx, y + dy)]) put(x + dx, y + dy, undefined, O.GRAVE);
    }
    put(x, y, undefined, O.COFFER);
  }
  return { g, o, sites, boss, houses };
}
// ---- the act world (kind 3): one larger land in four regions. The Forest lies in the middle, round the calm land where heroes wake. Beyond it
// three regions share the ring: the Barrows, the Hills and the Marsh, turned and swapped about by the seed. Each has one thing found nowhere
// else, one dungeon (the outer three) and room for one town. Frozen like the kinds above: a change to what it makes needs a new kind. ----
const REGIONS = [
  { key: 'forest', name: 'the Forest', lvl: 1 }, { key: 'barrows', name: 'the Barrows', lvl: 4 },
  { key: 'hills', name: 'the Hills', lvl: 7 }, { key: 'marsh', name: 'the Marsh', lvl: 10 }];
const RARE = { HEART: 50, SALT: 51, BLUE: 52, MIRE: 53, KING: 58 }; // the four things each found in one region only, in the regions' order (their names are in act.js), and the stone in the King's court
const TURN = [[1, 0], [.96, .28], [.8, .6], [.6, .8], [.28, .96], [0, 1], [-.28, .96], [-.6, .8], [-.8, .6], [-.96, .28], [-1, 0], [-.8, -.6], [-.28, -.96], [.6, -.8]];
const ORDER3 = [[1, 2, 3], [1, 3, 2]];
function landOf(seed, wild) { // where the regions lie. Only + and *, like everything that makes a map.
  const c = ACTW / 2, [ux, uy] = TURN[Math.floor(hash(1, 1, seed + 601) * TURN.length)], ord = ORDER3[Math.floor(hash(2, 1, seed + 601) * 2)];
  const dir = []; [[1, 0], [-.5, .8660254], [-.5, -.8660254]].forEach(([a, b], k) => { dir[ord[k]] = [a * ux - b * uy, a * uy + b * ux]; });
  const reg = new Uint8Array(ACTW * ACTW);
  for (let y = 0; y < ACTW; y++) for (let x = 0; x < ACTW; x++) {
    const dx = x - c, dy = y - c, r = 51 + (noise(x / 9, y / 9, seed + 611) - .5) * 14; if (dx * dx + dy * dy < r * r) continue;
    let best = 1, bv = -1e9; for (let k = 1; k <= 3; k++) { const v = dx * dir[k][0] + dy * dir[k][1] + (noise(x / 11, y / 11, seed + 620 + k) - .5) * 26; if (v > bv) { bv = v; best = k; } }
    reg[y * ACTW + x] = best;
  }
  const spot = (k, r) => [Math.floor(c + dir[k][0] * r), Math.floor(c + dir[k][1] * r)];
  return { seed, c, dir, reg, v2: wild >= 4, lvl: wild >= 4 ? [1, 10, 4, 7] : REGIONS.map(r => r.lvl), town: [[c, c], spot(1, 73), spot(2, 73), spot(3, 73)], court: spot(1, 103),
    at: (x, y) => { x = Math.floor(x); y = Math.floor(y); return x < 0 || y < 0 || x >= ACTW || y >= ACTW ? 0 : reg[y * ACTW + x]; },
    zone(x, y) { // how strong monsters are: by region, and a little more the further out
      const d = Math.hypot(x - c, y - c), k = this.at(x, y); return k ? this.lvl[k] + clamp(Math.floor((d - 52) / 11), 0, 4) : clamp(1 + Math.floor((d - 14) / 9), 1, 5); },
    kind(x, y, night, q) { // what walks where
      const k = this.at(x, y);
      if (night && q < .22) return 3;
      return k === 1 ? (q < .55 ? 0 : q < .9 ? 1 : 3) : k === 2 ? (q < .5 ? 4 : q < .75 ? 1 : q < .9 ? 2 : 5) : k === 3 ? (q < .4 ? 0 : q < .65 ? 2 : q < .85 ? 4 : 5) : q < .6 ? 0 : q < .85 ? 1 : 2;
    } };
}
const LAND3 = { heart: .02, salt: .02, blue: .035, mire: .02, sites: 16 }; // frozen with the kind
function generate3(seed, L) {
  const g = new Uint8Array(N), o = new Uint8Array(N), c = W / 2, reg = L.reg, sites = [], boss = L.court.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = at(x, y); if (!x || !y || x === W - 1 || y === H - 1) { g[i] = G.DEEP; o[i] = O.EDGE; continue; }
    const X = x - c, Y = y - c, d2 = (X * X + Y * Y) / (c * c), near = X * X + Y * Y, k = reg[i];
    let e = fbm(x / 20, y / 20, seed) + .27 - d2 * .5, keep = near < 90;
    if (keep) e = Math.max(e, .55);
    for (let q = 1; q <= 3; q++) { // firm ground: the old way out to each region's town ground, the town ground itself, and the court
      const [ux, uy] = L.dir[q], t = X * ux + Y * uy, s = X * uy - Y * ux, [tx, ty] = L.town[q], far = q === 1 ? 103 : 73, w = 3 + noise(x / 6, y / 6, seed + 640) * 4;
      if (t > 0 && t < far && s * s < w * w) e = Math.max(e, .46);
      if ((x - tx) * (x - tx) + (y - ty) * (y - ty) < 330) { e = Math.max(e, .5); keep = true; }
    }
    const bd = (x - boss[0]) * (x - boss[0]) + (y - boss[1]) * (y - boss[1]); if (bd < 130) { e = Math.max(e, .5); keep = true; }
    const r = hash(x, y, seed + 99), r2 = hash(x, y, seed + 131);
    if (e < .33) { g[i] = e < .25 ? G.DEEP : G.WATER; continue; }
    if (e < .385) { g[i] = fbm(x / 6, y / 6, seed + 5) > .6 ? G.CLAY : G.SAND; if (r < .025) o[i] = O.PEBBLES; else if (k === 3 && r > 1 - LAND3.mire) o[i] = RARE.MIRE; continue; }
    if (k === 3 && !keep && fbm(x / 7, y / 7, seed + 651) > .6 && e < .7) { g[i] = G.WATER; continue; } // the Marsh is full of pools
    const m = fbm(x / 15, y / 15, seed + 31), f = fbm(x / 11, y / 11, seed + 61);
    if (m > (k === 2 ? .47 : k === 3 ? .66 : .6) && near > 80) { // stony ground: crags in clumps with ore among them. Most of it is in the Hills
      g[i] = G.CAVE;
      if (r < (fbm(x / 4, y / 4, seed + 83) > .56 ? (keep ? .2 : .45) : .04)) o[i] = k === 2 && r2 > .5 && r2 < .5 + LAND3.blue * 3 ? RARE.BLUE : m > .62 && r2 < .035 ? O.GLIM : m > .52 && r2 < .26 ? O.COPPER : r2 > .87 ? O.COAL : O.ROCK;
      else if (r > .965) o[i] = O.PEBBLES;
      continue;
    }
    g[i] = k === 1 ? (f > .56 ? G.SAND : f > .46 ? G.MEADOW : G.GRASS) : k === 3 ? (f > .57 ? G.CLAY : f > .4 ? G.MEADOW : G.GRASS) : f > .52 ? G.MEADOW : G.GRASS; // the Barrows are grey with ash, the Marsh is mud and long grass
    if (near < 5) continue;
    if (near > 150 && noise(x / 5, y / 5, seed + 91) > (k === 2 ? .72 : .84) && r2 < .3) { const r3 = hash(x, y, seed + 137); o[i] = k === 2 && r3 > .4 && r3 < .5 ? RARE.BLUE : r3 < .12 ? O.COPPER : r3 > .85 ? O.COAL : O.ROCK; continue; }
    const thick = noise(x / 5, y / 5, seed + 87) > .47;
    const trees = near < 60 ? .03 : keep ? .02 : k === 0 ? (f > .54 ? (thick ? .19 : .03) : f > .46 ? .045 : .01) : k === 1 ? (f > .56 ? .01 : .016) : k === 2 ? (f > .56 && thick ? .08 : .012) : (f > .5 && thick ? .09 : .016);
    if (r < trees) o[i] = k === 0 && near > 480 && r2 < .22 ? RARE.HEART : noise(x / 18, y / 18, seed + 71) > (k === 1 ? .35 : .5) ? O.PINE : O.TREE;
    else if (r < trees + .02) o[i] = O.BRANCH;
    else if (r < trees + .033) o[i] = O.PEBBLES;
    else if (r < trees + (k === 3 ? .13 : .09)) o[i] = O.TALL;
    else if (r < trees + (k === 3 ? .14 : .1)) o[i] = k === 1 ? O.GRAVE : O.BERRY;
    else if (r < trees + (k === 3 ? .155 : .112)) o[i] = O.FLOWER;
    else if (r > 1 - (k === 1 ? LAND3.salt : k === 3 ? LAND3.mire : 0)) o[i] = k === 1 ? (r2 < .5 ? O.GRAVE : RARE.SALT) : RARE.MIRE;
  }
  const put = (x, y, gg, oo) => { const i = at(x, y); if (gg !== undefined) g[i] = gg; if (oo !== undefined) o[i] = oo; };
  const lay = (oo, n, r0, r1, salt) => { // the clearing where the first heroes wake, as in the kinds before
    for (let k = 0; k < 80 && n; k++) {
      const dx = Math.floor(hash(k, salt, seed + 301) * 19) - 9, dy = Math.floor(hash(k, salt + 1, seed + 301) * 19) - 9, d = dx * dx + dy * dy, i = at(c + dx, c + dy);
      if (d >= r0 * r0 && d <= r1 * r1 && !o[i] && g[i] < 2) { o[i] = oo; n--; }
    }
  };
  lay(O.TREE, 3, 6, 9, 9); lay(O.BERRY, 3, 4, 8, 7); lay(O.BRANCH, 8, 3, 7.5, 1); lay(O.PEBBLES, 6, 3, 7.5, 3); lay(O.TALL, 5, 3, 7.5, 5);
  const land = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const i = at(x + dx, y + dy); if (isWater(g[i]) || o[i] === O.EDGE) return false; } return true; };
  const far = (l, x, y, d) => l.every(s => (s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y) >= d * d);
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) if (dx * dx + dy * dy <= 60) put(boss[0] + dx, boss[1] + dy, G.PATH, 0); // the King's court, empty until he is called
  for (const [dx, dy] of [[5, 4], [-5, 4], [5, -4], [-5, -4], [0, 6], [0, -6]]) put(boss[0] + dx, boss[1] + dy, undefined, O.PILLAR);
  put(boss[0], boss[1], undefined, RARE.KING);
  for (let t = 0; t < 1500 && sites.length < LAND3.sites; t++) { // ruins, as in the kinds before
    const x = 9 + Math.floor(hash(t, 1, seed + 211) * (W - 18)), y = 9 + Math.floor(hash(t, 2, seed + 211) * (H - 18));
    if ((x - c) * (x - c) + (y - c) * (y - c) < 400 || !land(x, y, 4) || !far(sites, x, y, 15) || !far([boss], x, y, 16) || !far(L.town.slice(1), x, y, 24)) continue;
    sites.push([x, y]);
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const ring = Math.max(dx < 0 ? -dx : dx, dy < 0 ? -dy : dy), h = hash(x + dx, y + dy, seed + 7);
      if (ring < 3) put(x + dx, y + dy, G.PATH, 0);
      else if (ring === 3) put(x + dx, y + dy, undefined, dx === 0 || dy === 0 ? 0 : h < .62 ? O.STONEWALL : 0);
      else if (h < .09 && !o[at(x + dx, y + dy)]) put(x + dx, y + dy, undefined, O.GRAVE);
    }
    put(x, y, undefined, O.COFFER);
  }
  const want = [RARE.HEART, RARE.SALT, RARE.BLUE, RARE.MIRE]; // however the land falls, every region has enough of its own to begin with
  want.forEach((id, k) => {
    let n = 0; for (let i = 0; i < N; i++) if (o[i] === id) n++;
    for (let t = 0; t < 60000 && n < 45; t++) {
      const x = 3 + Math.floor(hash(t, 5 + k, seed + 661) * (W - 6)), y = 3 + Math.floor(hash(t, 15 + k, seed + 661) * (H - 6)), i = at(x, y), near = (x - c) * (x - c) + (y - c) * (y - c);
      if (reg[i] !== k || near < 480 || isWater(g[i]) || g[i] === G.PATH || (o[i] && o[i] !== O.TALL && o[i] !== O.ROCK && o[i] !== O.TREE)) continue;
      if (![i - 1, i + 1, i - W, i + W].some(j => !o[j] && !isWater(g[j]))) continue; o[i] = id; n++;
    }
  });
  let n = 0; for (let i = 0; i < N; i++) if (o[i] === O.GLIM) n++;
  for (let k = 0; k < 60000 && n < 30; k++) { const x = 2 + Math.floor(hash(k, 1, seed + 401) * (W - 4)), y = 2 + Math.floor(hash(k, 2, seed + 401) * (H - 4)), i = at(x, y); if (o[i] === O.ROCK && (x - c) * (x - c) + (y - c) * (y - c) > 400 && [i - 1, i + 1, i - W, i + W].some(j => !o[j] && !isWater(g[j]))) { o[i] = O.GLIM; n++; } }
  return { g, o, sites, boss, houses: [] };
}
const b36 = (n, w) => n.toString(36).padStart(w, '0');
const ixLen = () => N > 46656 ? 4 : 3; // letters for a tile's number: three in a map of 144, four in an act world
function packDiff(w) {
  let s = '';
  if (ixLen() > 3) { for (let i = 0; i < N; i++) if (w.g[i] !== w.bg[i] || w.o[i] !== w.bo[i]) s += b36(i, 4) + b36(w.g[i], 1) + b36(w.o[i], 2); return s; } // an act world has more tiles, and objects past 35
  for (let i = 0; i < N; i++) if (w.g[i] !== w.bg[i] || w.o[i] !== w.bo[i]) s += b36(i, 3) + b36(w.g[i], 1) + b36(w.o[i], 1);
  return s;
}
function applyDiff(w, s) {
  if (ixLen() > 3) { for (let k = 0; k + 7 <= s.length; k += 7) { const i = parseInt(s.slice(k, k + 4), 36), g = parseInt(s[k + 4], 36), o = parseInt(s.slice(k + 5, k + 7), 36); if (i >= 0 && i < N && g >= 0 && o >= 0) { w.g[i] = g; w.o[i] = o; } } return; }
  for (let k = 0; k + 5 <= s.length; k += 5) {
    const i = parseInt(s.slice(k, k + 3), 36), g = parseInt(s[k + 3], 36), o = parseInt(s[k + 4], 36);
    if (i >= 0 && i < N && g >= 0 && o >= 0) { w.g[i] = g; w.o[i] = o; }
  }
}
function makeWorld(seed, wild) {
  setSize(wild >= 3 ? ACTW : 144); REG = wild >= 3 ? landOf(seed, wild) : null;
  const b = wild >= 3 ? generate3(seed, REG) : generate(seed, wild); return { seed, bg: b.g, bo: b.o, g: b.g.slice(), o: b.o.slice(), sites: b.sites, boss: b.boss, houses: b.houses, ...(wild ? { wild } : null), ...(REG ? { reg: REG.reg } : null) }; }
const solidAt = (w, x, y) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return true;
  const i = at(x, y), d = OBJ[w.o[i]];
  return !!(d && d.solid) || isWater(w.g[i]);
};
const wallAt = (w, x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return true; const d = OBJ[w.o[at(x, y)]]; return !!(d && d.solid); };
// What a monster's eye cannot pass: walls, shut doors, rock and the like. It sees over or through trees, bushes, graves, windows,
// fences, furniture, stairs and fonts (41, 42 and 44 are the dungeon's), though none of those can be walked through.
const SEE_PAST = new Set([O.TREE, O.PINE, O.BERRY, O.BUSH, O.GRAVE, O.WINDOW, O.FENCE, O.CHEST, O.BENCH, O.KILN, O.COFFER, 41, 42, 44]);
const blindAt = (w, x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return true; const o = w.o[at(x, y)], d = OBJ[o]; return !!(d && d.solid && !SEE_PAST.has(o)); };
const sight = (w, ax, ay, bx, by) => { // a clear line from one spot to another; two walls meeting corner to corner leave no gap
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy); let px = Math.floor(ax), py = Math.floor(ay);
  for (let k = .3; k < d; k += .3) {
    const x = Math.floor(ax + dx / d * k), y = Math.floor(ay + dy / d * k); if (x === px && y === py) continue;
    if (blindAt(w, x, y) || (x !== px && y !== py && blindAt(w, x, py) && blindAt(w, px, y))) return false;
    px = x; py = y;
  }
  return true;
};
// The land around the spot where heroes start is gentle: only two calm kinds of Rotwalker rise there and nowhere else. m.calm is 1 for
// one that never fights and 2 for one that comes, slowly, for whoever hurt it. Outside it everything is as it always was.
const GENTLE = 40, FIGHTS_BACK = .25, CALM_PACE = .6; // tiles around the start; how many of the calm ones fight back; their speed beside a Rotwalker's
const NOTICE = 8.5, NOTICE_BOSS = 11, HUNT = 15, MEMORY = 10000; // how near a monster first sees you, how far it will follow, and how long (ms) it keeps after you out of sight

// ---- inventory: a slot is 0, [item, count], [tool, 1, wear left] or [gear, 1, 0, meta] ----
const emptyInv = (n = INV) => Array(n).fill(0);
const countOf = (inv, id) => inv.reduce((n, s) => n + (s && s[0] === id ? s[1] : 0), 0);
function addTo(inv, id, n, dur, meta) { // returns how many did not fit
  const it = ITEMS[id];
  if (it.stack > 1) for (const s of inv) if (n && s && s[0] === id && s[1] < it.stack) { const k = Math.min(n, it.stack - s[1]); s[1] += k; n -= k; }
  for (let i = 0; n && i < inv.length; i++) if (!inv[i]) {
    if (it.gear) { inv[i] = [id, 1, 0, meta || [0, 1, 0, []]]; n--; } else if (it.dur) { inv[i] = [id, 1, dur || it.dur]; n--; }
    else { const k = Math.min(n, it.stack); inv[i] = [id, k]; n -= k; }
  }
  return n;
}
const copyInv = inv => inv.map(s => s ? s.slice() : 0);
function takeFrom(inv, id, n) { for (let i = inv.length - 1; n && i >= 0; i--) { const s = inv[i]; if (s && s[0] === id) { const k = Math.min(n, s[1]); s[1] -= k; n -= k; if (!s[1]) inv[i] = 0; } } }
function cleanSlot(v) { // anything that arrives from a save or from another device
  if (!Array.isArray(v) || !Number.isInteger(v[0]) || !ITEMS[v[0]]) return 0;
  const it = ITEMS[v[0]];
  if (it.gear) {
    const m = Array.isArray(v[3]) ? v[3] : [], a = Array.isArray(m[3]) ? m[3] : [], out = []; let q = clamp(m[0] | 0, 0, 3);
    for (let i = 0; i + 1 < a.length && i < 16; i += 2) if (Number.isInteger(a[i]) && AFF[a[i]] && Number.isFinite(a[i + 1])) out.push(a[i], clamp(Math.round(a[i + 1]), 1, 999));
    if (q === 3 && !(Number.isInteger(m[2]) && UNIQ[m[2]])) q = 2;
    return [v[0], 1, 0, [q, clamp(m[1] | 0, 1, 99), Math.abs(m[2] | 0), out, ...(it.wpn && m[4] > 0 ? [clamp(m[4] | 0, 1, 60)] : m[5] > 0 ? [0] : []), ...(m[5] > 0 ? [clamp(m[5] | 0, 1, 9)] : [])]];
  }
  return it.dur ? [v[0], 1, clamp(Math.floor(+v[2]) || it.dur, 1, it.dur)] : [v[0], clamp(Math.floor(+v[1]) || 1, 1, it.stack)];
}
const cleanInv = (s, n) => Array.from({ length: n }, (_, i) => cleanSlot(Array.isArray(s) ? s[i] : 0));
function toolSlot(inv, held, kind) { // the held tool if it is the right kind, otherwise the best one in the bag
  const ok = i => inv[i] && ITEMS[inv[i][0]].tool === kind;
  if (ok(held)) return held;
  let best = -1;
  for (let i = 0; i < inv.length; i++) if (ok(i) && (best < 0 || ITEMS[inv[i][0]].tier > ITEMS[inv[best][0]].tier)) best = i;
  return best;
}
// What would working on this tile do? Both the player's screen and the host use this one answer.
function plan(w, inv, held, i) {
  const o = w.o[i], g = w.g[i];
  if (o) {
    const d = OBJ[o];
    if (!d || d.hard === Infinity) return { no: o === O.COFFER ? 'Open the coffer instead.' : 'That will not break.' };
    if (!d.tool) return { time: d.hard, slot: -1, d };
    const s = toolSlot(inv, held, d.tool), tier = s < 0 ? 0 : ITEMS[inv[s][0]].tier;
    if (tier < d.tier) return { no: d.tier > 1 ? `${d.name} needs an iron ${d.tool} or better.` : `You need ${d.tool === 'axe' ? 'an axe' : 'a ' + d.tool} for that. Craft one!` };
    return { time: d.hard / POWER[tier], slot: s, d };
  }
  if (g === G.FLOOR || g === G.PATH) { const h = inv[held]; return h && ITEMS[h[0]].tool === 'shovel' ? { time: .4, slot: -1, lift: g } : { quiet: 1 }; }
  if (DIG[g]) {
    const s = toolSlot(inv, held, 'shovel');
    if (s < 0 || s !== held) return { quiet: 1 };
    return { time: .8 / POWER[ITEMS[inv[s][0]].tier], slot: s, dig: DIG[g] };
  }
  return { quiet: 1 };
}
const nearStation = (w, x, y, station) => {
  if (!station) return true;
  const want = station === 1 ? O.BENCH : O.KILN;
  for (let ty = Math.floor(y) - 3; ty <= y + 3; ty++) for (let tx = Math.floor(x) - 3; tx <= x + 3; tx++)
    if (tx >= 0 && ty >= 0 && tx < W && ty < H && w.o[at(tx, ty)] === want) return true;
  return false;
};
const isNight = t => t > .64 && t < .96;
const cleanName = (s, d) => (typeof s === 'string' ? s : '').replace(/[^\p{L}\p{N} _.'!?-]/gu, '').trim().slice(0, 14) || d;

// ---- the host: one device runs this; everyone else (and the host's own screen) talks to it with small messages ----
class Host {
  constructor(save) {
    this.code = save.code; this.name = save.name;
    this.wild = save.wild ? clamp(save.wild | 0, 1, 4) : 0; this.home = -1; // wild: made with the new start. home: the tile of the town fire the players lit, set by founding.js
    this.w = save._w || makeWorld(save.seed, this.wild); // _w: a dungeon floor brings the world it lies under
    if (save.d) applyDiff(this.w, save.d);
    this.t = save.t ?? .08; this.chests = new Map(); this.grow = new Map(); this.saved = save.pl || {};
    for (const [i, c] of Object.entries(save.ch || {})) this.chests.set(+i, cleanInv(c, CHN));
    for (const [i, t] of Object.entries(save.gr || {})) this.grow.set(+i, t);
    this.players = new Map(); this.mobs = []; this.projs = []; this.traps = []; this.owls = []; this.drops = new Map(); this.fx = [];
    this.nextK = 1; this.nextM = 1; this.nextJ = 1; this.nextD = 1; this.slowT = 0; this.dirty = true;
    this.bossAt = 0; this.ruinAt = this.w.sites.map(() => 0);
    this.lamps = new Set(); for (let i = 0; i < N; i++) if (this.w.o[i] === O.LANTERN) this.lamps.add(i);
  }
  save() {
    for (const p of this.players.values()) this.stash(p);
    return { v: 2, code: this.code, name: this.name, seed: this.w.seed, ...(this.wild ? { wild: this.wild } : null), t: this.t, d: packDiff(this.w), ch: Object.fromEntries(this.chests), gr: Object.fromEntries(this.grow), pl: this.saved, at: Date.now() };
  }
  stash(p) { this.saved[p.sid] = { x: +p.x.toFixed(2), y: +p.y.toFixed(2), hp: Math.ceil(p.hp), mp: Math.floor(p.mp), inv: copyInv(p.inv), eq: copyInv(p.eq), sp: p.spawn, ...(p.bed ? { bd: p.bed } : null), lvl: p.lvl, xp: Math.round(p.xp), pts: p.pts, spts: p.spts, st: p.st.slice(), sk: p.sk.slice(), ...(SK && p.tr ? SK.keep(p) : null) }; }
  // send(msg) reaches that player's screen, over the network or directly
  join(key, hello, send) {
    if (this.players.has(key)) this.leave(key);
    if (this.players.size >= 8) { send({ t: 'full' }); return; }
    // A page from before the new start would draw the old town where this world has none, so it is sent away to update. hello.v counts up: a later change that old pages cannot draw should raise the number asked for here.
    if (this.wild && !(hello.v >= (this.wild >= 4 ? 10 : this.wild >= 3 ? 6 : this.wild >= 2 ? 3 : 2))) { /* 3: the open map, which an older page would draw as the crowded one. 5: act worlds */ send({ t: 'msg', m: 'This world needs the newest version. On the main menu tap Update ready, or reload the page.' }); send({ t: 'full' }); return; }
    const cls = PLAYABLE.includes(hello.cls) ? hello.cls : PLAYABLE[0], C = CLASSES[cls];
    const pid = typeof hello.pid === 'string' && /^[\w-]{4,80}$/.test(hello.pid) ? hello.pid : 'guest-' + key;
    const used = new Set([...this.players.values()].map(p => p.sid)); let sid = pid + '.' + cls;
    // Someone who moved to another browser or device brings their earlier ids along (hello.alt). A character saved here under one of
    // them is still theirs, and stays under the id it was made with: nothing is moved or renamed.
    if (!Object.hasOwn(this.saved, sid) && Array.isArray(hello.alt)) for (const a of hello.alt.slice(0, 8)) {
      const old = typeof a === 'string' && /^[\w-]{4,80}$/.test(a) ? a + '.' + cls : '';
      if (old && Object.hasOwn(this.saved, old) && !used.has(old)) { sid = old; break; }
    }
    for (let n = 2; used.has(sid); n++) sid = pid + '-' + n + '.' + cls; // the same person on a second device gets a second character
    const s = Object.hasOwn(this.saved, sid) ? this.saved[sid] : null, four = a => Array.isArray(a) && a.length === 4;
    const [sx, sy] = this.start();
    const p = { key, sid, send, k: this.nextK++, name: cleanName(hello.name, 'Stranger'), col: clamp(hello.col | 0, 0, 7), cls, a: .8, held: 0,
      x: s ? +s.x || sx : sx, y: s ? +s.y || sy : sy, lvl: s ? clamp(s.lvl | 0, 1, MAXLVL) : 1, xp: s ? Math.max(0, +s.xp || 0) : 0,
      pts: s ? Math.max(0, s.pts | 0) : 0, spts: s ? Math.max(0, s.spts | 0) : 0,
      st: s && four(s.st) ? s.st.map(v => clamp(v | 0, 1, 999)) : C.st.slice(), sk: s && four(s.sk) ? s.sk.map(v => clamp(v | 0, 0, 10)) : [1, 0, 0, 0],
      inv: s ? cleanInv(s.inv, INV) : emptyInv(), eq: s ? cleanInv(s.eq, EQN) : emptyInv(EQN), spawn: s ? s.sp | 0 : 0, bed: s ? s.bd | 0 : 0,
      open: -1, hurtAt: 0, slept: false, dead: 0, duel: 0, ask: 0, nextAtk: 0, cds: [0, 0, 0, 0], gcd: 0, potAt: 0, aegis: null, sanct: null, vitAt: 0, sent: '' };
    if (!s) { p.eq[0] = [I[C.wpn + '1'], 1, 0, [0, 1, 0, []]]; if (this.wild) p.inv[HOT] = [I.bed, 1]; else { addTo(p.inv, I.hpot, 3); addTo(p.inv, I.mpot, 2); } if (this.home < 0) p.x += (this.players.size % 3) - 1; } // the new start: the weapon and a bedroll (in the bag, not in the hand), and berries to find
    p.eq = p.eq.map((e, j) => e && this.fits(p, 2, j, e) ? e : 0);
    if (cls === 1 && !p.sk[1]) p.sk[1] = 1; // every Mender knows Daybreak from the start, and one saved before it existed learns it on returning
    if (SK) SK.load(p, s); // the hero's tree, or the four first skills carried into it
    p.c = calc(p); p.hp = s ? clamp(+s.hp || p.c.life, 1, p.c.life) : p.c.life; p.mp = s ? clamp(+s.mp || 0, 0, p.c.mana) : p.c.mana;
    this.players.set(key, p);
    send({ t: 'w', seed: this.w.seed, name: this.name, code: this.code, k: p.k, ...(this.wild ? { wild: this.wild } : null) });
    const d = packDiff(this.w), cut = ixLen() > 3 ? 798 : 800, parts = Math.ceil(d.length / cut); // a piece must end between two tiles: they are 7 letters each in an act world, 5 in the others
    for (let n = 0; n < parts; n++) send({ t: 'd', s: d.slice(n * cut, n * cut + cut), n: n + 1, of: parts });
    this.char(p); this.inv(p);
    const dr = [...this.drops.values()].filter(q => !q.own).map(q => [q.id, r32(q.x), r32(q.y), q.s, 0]);
    for (let n = 0; n < dr.length; n += 6) send({ t: 'dr', l: dr.slice(n, n + 6) });
    if (this.traps.length) send({ t: 'fx', l: this.traps.map(q => ['trap', q.id, r32(q.x), r32(q.y)]) });
    send({ t: 'go', x: p.x, y: p.y });
    this.who(); this.all({ t: 'say', k: 0, m: `${p.name} the ${C.name} has arrived` }, p);
    this.dirty = true;
  }
  leave(key) {
    const p = this.players.get(key); if (!p) return;
    if (p.duel) this.endDuel(p, '');
    this.stash(p); this.players.delete(key); this.who(); this.all({ t: 'say', k: 0, m: p.name + ' has left' }); this.dirty = true;
  }
  all(m, but) { for (const p of this.players.values()) if (p !== but) p.send(m); }
  who() { this.all({ t: 'who', l: [...this.players.values()].map(p => [p.k, p.name, p.col, p.cls, p.lvl]) }); }
  char(p) { p.send({ t: 'char', cls: p.cls, lvl: p.lvl, xp: Math.round(p.xp), pts: p.pts, spts: p.spts, st: p.st.slice(), sk: p.sk.slice(), ...(SK && p.tr ? SK.keep(p) : null) }); this.dirty = true; }
  inv(p) { // in halves, so no single message is too big for the slowest connection
    p.send({ t: 'inv', o: 0, s: copyInv(p.inv.slice(0, 15)) }); p.send({ t: 'inv', o: 15, s: copyInv(p.inv.slice(15)), e: copyInv(p.eq) }); this.dirty = true;
  }
  showChest(i) {
    const s = this.chests.get(i);
    for (const p of this.players.values()) if (p.open === i) { if (!s) p.send({ t: 'chest', i: -1 }); else { p.send({ t: 'chest', i, o: 0, s: copyInv(s.slice(0, 12)) }); p.send({ t: 'chest', i, o: 12, s: copyInv(s.slice(12)) }); } }
  }
  set(i, o, g) {
    if (o !== undefined) { this.w.o[i] = o; o === O.LANTERN ? this.lamps.add(i) : this.lamps.delete(i); }
    if (g !== undefined) this.w.g[i] = g;
    this.all({ t: 'c', i, g: this.w.g[i], o: this.w.o[i] }); this.dirty = true;
  }
  state(p, s) { // position from a player's screen
    if (p.dead || !s || !Number.isFinite(s.x) || !Number.isFinite(s.y)) return;
    if (p.tp && Math.hypot(s.x - p.x, s.y - p.y) > 3) return; // still walking from before we moved them
    p.tp = 0; p.x = clamp(s.x, 1, W - 1); p.y = clamp(s.y, 1, H - 1); if (Number.isFinite(s.a)) p.a = s.a; p.held = clamp(s.h | 0, 0, HOT - 1);
  }
  reach(p, i) { return Number.isInteger(i) && i >= 0 && i < N && Math.hypot(i % W + .5 - p.x, Math.floor(i / W) + .5 - p.y) < REACH + 1; }
  wear(p, slot) { const s = p.inv[slot]; if (s && s[2] && --s[2] <= 0) { p.inv[slot] = 0; p.send({ t: 'msg', m: `Your ${ITEMS[s[0]].name.toLowerCase()} wore out.` }); } }
  op(key, m) { const p = this.players.get(key); if (p && !p.dead && m && typeof m === 'object' && Object.hasOwn(OPS, m.t)) OPS[m.t](this, p, m); }
  recalc(p) { p.c = calc(p); p.hp = Math.min(p.hp, p.c.life); p.mp = Math.min(p.mp, p.c.mana); }
  box(p, a) { // 0 bag, 1 the open chest, 2 worn gear
    if (a === 2) return p.eq;
    if (!a) return p.inv;
    return a === 1 && p.open >= 0 && this.reach(p, p.open) && this.w.o[p.open] === O.CHEST ? this.chests.get(p.open) : null;
  }
  fits(p, a, j, s) { if (a !== 2 || !s) return true; const it = ITEMS[s[0]]; return !!it.gear && it.slot === j && (!it.wpn || it.wpn === CLASSES[p.cls].wpn); }
  moved(p, a, b) { if (a === 2 || b === 2) this.recalc(p); this.inv(p); if (a === 1 || b === 1) this.showChest(p.open); }
  busy(i) {
    const x = i % W, y = Math.floor(i / W), r = .28;
    return [...this.players.values(), ...this.mobs].some(e => e.x + r > x && e.x - r < x + 1 && e.y + r > y && e.y - r < y + 1);
  }
  lit(x, y, r) { for (const i of this.lamps) if (Math.hypot(i % W + .5 - x, Math.floor(i / W) + .5 - y) < r) return true; return false; }

  // ---- loot on the ground ----
  dropAt(x, y, s, by, own) { // own: the one player who can see and take it. Without it, anyone can.
    if (solidAt(this.w, Math.floor(x), Math.floor(y))) return false;
    if (this.drops.size >= 160) { const old = this.drops.keys().next().value; this.drops.delete(old); this.all({ t: 'dx', ids: [old] }); }
    const d = { id: this.nextD++, x, y, s, at: performance.now(), by: by || 0, own: own ? own.k : 0 }; this.drops.set(d.id, d);
    const m = { t: 'dr', l: [[d.id, r32(x), r32(y), s, d.by]] }; own ? own.send(m) : this.all(m); return true;
  }
  dropNear(e, s, by, own) { for (let n = 0; n < 6; n++) if (this.dropAt(e.x + (Math.random() - .5) * 1.6, e.y + (Math.random() - .5) * 1.6, s, by, own)) return; this.dropAt(e.x, e.y, s, by, own); }
  loot(e, n, lvl, boost, minQ, mat) { // everyone close by gets their own roll
    const d = MOBS[e.kind], lean = d && LEAN[d.like != null ? d.like : e.kind];
    for (const q of this.players.values()) {
      if (q.dead || Math.hypot(q.x - e.x, q.y - e.y) > 18) continue;
      for (let k = 0; k < n(); k++) this.dropNear(e, Math.random() < (minQ ? 0 : .28) ? [Math.random() < .6 ? I.hpot : I.mpot, 1] : rollItem(lvl, q.c.mf, q.cls, boost, !k ? minQ : 0, q.lvl, lean), 0, q);
      if (mat && Math.random() < mat[1]) this.dropNear(e, [I[mat[0]], 1], 0, q);
    }
  }

  // ---- fighting ----
  spawn(kind, x, y, lvl, o) {
    const d = MOBS[kind], near = Math.max(1, [...this.players.values()].filter(p => Math.hypot(p.x - x, p.y - y) < 26).length);
    let hp = d.hp * (1 + .4 * (lvl - 1)) * (1 + .5 * (near - 1)), dmg = d.dmg * (1 + .18 * (lvl - 1)), sp = d.sp;
    const m = { id: this.nextM++, kind, x, y, lvl, r: d.r, a: Math.random() * 6.28, next: 0, cdAt: 0, wind: 0, rage: 0, stun: 0, chill: 0, shotAt: 0, elite: 0, aff: 0, det: 0, detT: 0, ...o };
    if (m.elite) { hp *= 3.5; dmg *= 1.3; if (m.aff === 0) sp *= 1.45; if (m.aff === 1) dmg *= 1.5; if (m.aff === 2) hp *= 1.8; }
    m.hp = m.max = hp; m.dmg = dmg; m.sp = sp; this.mobs.push(m); return m;
  }
  pack(x, y, kind, lvl, n, elite, more) {
    for (let k = 0; k < n; k++) {
      let px = x + .5, py = y + .5;
      for (let t = 0; t < 5 && k; t++) { const qx = x + .5 + (Math.random() - .5) * 4, qy = y + .5 + (Math.random() - .5) * 4; if (!solidAt(this.w, Math.floor(qx), Math.floor(qy))) { px = qx; py = qy; break; } }
      this.spawn(kind, px, py, lvl, k === 0 && elite ? { elite: 1, aff: rnd(3), ...more } : null);
    }
  }
  near(x, y, r) { return this.mobs.filter(m => !m.gone && Math.hypot(m.x - x, m.y - y) - m.r < r); }
  strike(p, m, mult, now, eff) {
    if (m.gone) return;
    let d = (p.c.min + Math.random() * (p.c.max - p.c.min)) * mult; const crit = Math.random() * 100 < p.c.crit;
    if (p.aegis && now < p.aegis.till) d *= 1 + p.aegis.dmg / 100;
    const E = eff || this._eff; if (SK && p.tr) d *= SK.out(this, p, m, now, E);
    if (crit) d *= 2;
    d = Math.max(1, Math.round(d)); m.hp -= d; m.rage = now + 8000; if (p.key !== undefined) (m.know || (m.know = new Map())).set(p, now); // whoever hurt it, it knows of
    if (eff && !MOBS[m.kind].boss) { if (eff.stun) m.stun = Math.max(m.stun, now + eff.stun * 1000); if (eff.chill) m.chill = now + eff.chill * 1000; }
    if (p.c.leech && !p.dead) p.hp = Math.min(p.c.life, p.hp + p.c.leech);
    this.fx.push(['dn', r32(m.x), r32(m.y), d, crit ? 1 : 0]);
    if (SK && p.tr) SK.struck(this, p, m, d, crit, now, E);
    if (m.hp <= 0) this.kill(m, p, now);
  }
  // a blow that carries something (burning, a mark): kept in _eff too, because a dungeon floor's own rules pass a blow on without it
  hit(p, m, mult, now, eff) { const was = this._eff; this._eff = eff; try { this.strike(p, m, mult, now, eff); } finally { this._eff = was; } }
  kill(m, p, now) {
    const d = MOBS[m.kind]; m.gone = 1; m.hp = 0;
    this.fx.push(['die', r32(m.x), r32(m.y), m.kind]);
    const xp = d.xp * (1 + .25 * (m.lvl - 1)) * (m.elite ? 5 : 1);
    for (const q of this.players.values()) if (!q.dead && Math.hypot(q.x - m.x, q.y - m.y) < 18) this.gain(q, xp);
    this.loot(m, () => d.boss ? 4 : m.elite ? 2 : Math.random() < .3 ? 1 : 0, m.lvl, d.boss ? 5 : m.elite ? 2.5 : 1, d.boss ? 2 : 0, d.mat);
    if (m.site !== undefined) this.ruinAt[m.site] = now + 240000;
    if (d.boss) { this.bossAt = now + 600000; this.all({ t: 'say', k: 0, m: 'The Hollow King has fallen!' }); this.all({ t: 'flag', f: 'boss' }); }
  }
  gain(p, xp) {
    if (p.lvl >= MAXLVL) return;
    p.xp += xp; let up = false;
    while (p.lvl < MAXLVL && p.xp >= need(p.lvl)) { p.xp -= need(p.lvl); p.lvl++; p.pts += 5; p.spts++; up = true; }
    if (up) { this.recalc(p); p.hp = p.c.life; p.mp = p.c.mana; this.fx.push(['lvl', p.k]); this.who(); p.send({ t: 'msg', m: `Level ${p.lvl}! Open Hero to spend your points.` }); }
    this.char(p);
  }
  hurt(p, n, now, m) {
    if (p.dead) return;
    const arm = p.c.armor + (p.aegis && now < p.aegis.till ? p.aegis.armor : 0);
    n = Math.max(1, n * 60 / (60 + arm) * (p.sanct && now < p.sanct.till ? .75 : 1));
    if (SK && p.tr) { n = SK.taken(this, p, n, now, m); if (!(n > 0)) return; } // blocks, wards and shared blows
    p.hp -= n; p.hurtAt = now; p.send({ t: 'ouch', n: Math.round(n) });
    if (m && p.c.thorns && !m.gone) { m.hp -= p.c.thorns; this.fx.push(['dn', r32(m.x), r32(m.y), p.c.thorns, 0]); if (m.hp <= 0) this.kill(m, p, now); }
    if (p.hp <= 0 && !(SK && p.tr && SK.falls(this, p, now))) { if (p.duel) this.endDuel(p, ''); p.hp = 0; p.dead = now + DEATH.wait; p.xp *= 1 - DEATH.xpLoss; p.open = -1; this.all({ t: 'say', k: 0, m: p.name + ' has fallen' }); }
  }
  heal(p, n) { if (p.dead || n <= 0) return; const was = p.hp; p.hp = Math.min(p.c.life, p.hp + n); if (p.hp - was >= 1) this.fx.push(['heal', p.k, Math.round(p.hp - was)]); }
  respawn(p, here) {
    p.dead = 0; p.hp = here ? p.c.life * .4 : p.c.life; p.mp = Math.max(p.mp, p.c.mana * .5); p.tp = 1;
    if (!here) {
      let s = p.spawn, o = s ? this.w.o[s] : 0; const home = p.bed && this.w.o[p.bed] === O.BED ? p.bed : 0; // the bed the hero rested in before a bedroll took over
      if (o !== O.BED && o !== O.ROLL && home) { s = p.spawn = home; o = O.BED; } // the bedroll was taken up or is gone: the bed holds again
      if (o === O.BED || o === O.ROLL) {
        p.x = s % W + .5; p.y = Math.floor(s / W) + .5;
        if (o === O.ROLL) { this.set(s, 0); p.spawn = home; this.dirty = true; p.send({ t: 'msg', m: home ? 'Your bedroll is spent. You will rise in your bed again.' : 'Your bedroll is spent. Lay another, or build a bed.' }); } // a bedroll carries one hero back once
      } else [p.x, p.y] = this.start();
    }
    p.send({ t: 'go', x: p.x, y: p.y });
  }
  start() { // where a new hero arrives and where the fallen wake without a bed: beside the town fire the players lit, or the middle of the map
    if (!(this.home >= 0)) return [CX + .5, CY + .5];
    const x = this.home % W, y = Math.floor(this.home / W);
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (!solidAt(this.w, x + dx, y + dy)) return [x + dx + .5, y + dy + .5];
    return [x + .5, y + .5];
  }
  throne() { // the middle of the King's court, or the nearest open tile if someone has built there
    const [bx, by] = this.w.boss; let best = [bx + .5, by + .5], bd = 99;
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) { const d = Math.hypot(dx, dy); if (d < bd && !solidAt(this.w, bx + dx, by + dy)) { bd = d; best = [bx + dx + .5, by + dy + .5]; } }
    return best;
  }
  heart() { return this.home >= 0 && this.wild < 3 ? [this.home % W + .5, Math.floor(this.home / W) + .5] : [CX + .5, CY + .5]; } // the middle of the gentle land: the players' first fire, or where heroes wake
  gentle(x, y) { const [hx, hy] = this.heart(), [bx, by] = this.w.boss; return Math.hypot(x - hx, y - hy) < GENTLE && Math.hypot(x - bx, y - by) > 12; } // the King keeps his court, however near a town is founded
  edge(ps) { // a word to whoever walks out of the gentle land. They have to come well back in before it is said again.
    const [hx, hy] = this.heart(), h = hx + W * hy;
    for (const p of ps) {
      if (p.dead) continue;
      const d = Math.hypot(p.x - hx, p.y - hy), was = p.wilds;
      if (was === undefined || p.wildsOf !== h) { p.wildsOf = h; p.wilds = d >= GENTLE; continue; } // just arrived, or a fire was lit: nobody walked anywhere
      p.wilds = was ? d > GENTLE - 4 : d >= GENTLE;
      if (p.wilds && !was) p.send({ t: 'msg', m: 'The wilds begin here. What walks out there will hunt you.' });
    }
  }
  // ---- duels: two players can hurt each other only while both have agreed ----
  byK(k) { for (const p of this.players.values()) if (p.k === k) return p; return null; }
  rival(p) { const q = p.duel ? this.byK(p.duel) : null; return q && !q.dead && q.duel === p.k ? q : null; }
  endDuel(p, why) {
    const q = this.byK(p.duel); p.duel = 0; p.send({ t: 'duel', s: 'off' });
    if (q && q.duel === p.k) { q.duel = 0; q.send({ t: 'duel', s: 'off' }); }
    if (why) this.all({ t: 'say', k: 0, m: why });
  }
  smite(p, q, mult, now) { // a blow between duellists: half strength, and it never kills
    let d = (p.c.min + Math.random() * (p.c.max - p.c.min)) * mult * .5; const crit = Math.random() * 100 < p.c.crit; if (crit) d *= 2;
    d = Math.max(1, Math.round(d * 60 / (60 + q.c.armor + (q.aegis && now < q.aegis.till ? q.aegis.armor : 0))));
    this.fx.push(['dn', r32(q.x), r32(q.y), d, crit ? 1 : 0]); q.hurtAt = now;
    if (q.hp - d < 1) { q.hp = 1; this.endDuel(p, `${p.name} has bested ${q.name} in a duel`); } else q.hp -= d;
  }
  smiteNear(p, x, y, r, mult, now) { const q = this.rival(p); if (q && Math.hypot(q.x - x, q.y - y) < r + .3) this.smite(p, q, mult, now); }
  arc(p, a, reach, half, mult, now, eff) {
    const q = this.rival(p); if (q) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d - .3 < reach && (d < .8 || adiff(Math.atan2(q.y - p.y, q.x - p.x), a) < half)) this.smite(p, q, mult, now); }
    for (const m of this.mobs) { if (m.gone) continue; const d = Math.hypot(m.x - p.x, m.y - p.y); if (d - m.r < reach && (d < .8 || adiff(Math.atan2(m.y - p.y, m.x - p.x), a) < half)) this.strike(p, m, mult, now, eff); } }
  // Aim help. An attack that passes near a monster turns onto it, and a missile is sent to where the monster will be.
  // The nearer the monster, the wider the help. Aiming still chooses which monster: the one closest to the line wins.
  assist(p, a, range, speed, most = 9) { // most: the furthest it may turn an attack
    let best = null, bs = 1e9;
    const look = (t, r) => {
      const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy); if (d > range + 1 || d < .05) return;
      const off = adiff(Math.atan2(dy, dx), a); if (off > Math.min(most, Math.max(.5, Math.atan2(r + 1.2, d)))) return;
      const s = off + d * .03; if (s >= bs) return;
      for (let k = .5; k < d; k += .5) if (wallAt(this.w, Math.floor(p.x + dx / d * k), Math.floor(p.y + dy / d * k))) return; // not through walls
      bs = s; best = t;
    };
    for (const m of this.mobs) if (!m.gone) look(m, m.r);
    const q = this.rival(p); if (q && !q.dead) look(q, .3);
    if (!best) return a;
    let tx = best.x, ty = best.y; const vx = best.vx || 0, vy = best.vy || 0;
    if (speed && (vx || vy)) for (let n = 0; n < 3; n++) { const t = Math.min(1.2, Math.max(0, Math.hypot(tx - p.x, ty - p.y) - .4) / speed); tx = best.x + vx * t; ty = best.y + vy * t; }
    return Math.atan2(ty - p.y, tx - p.x);
  }
  shoot(src, a, kind, speed, range, mult, opt) {
    const j = { id: this.nextJ++, x: src.x + Math.cos(a) * .4, y: src.y + Math.sin(a) * .4, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, sp: speed, left: range, kind, by: src, foe: !src.sid, mult, hit: null, ...opt };
    this.projs.push(j); this.fx.push(['pr', j.id, kind, r32(j.x), r32(j.y), Math.round(a * 100), Math.round(speed * 10), Math.round(range * 10)]);
  }
  chain(p, a, mult, jumps, now) {
    let cur = null, bd = 9; const pts = [r32(p.x), r32(p.y)], done = new Set();
    for (const m of this.mobs) { if (m.gone) continue; const d = Math.hypot(m.x - p.x, m.y - p.y); if (d < bd && (d < 2.5 || adiff(Math.atan2(m.y - p.y, m.x - p.x), a) < .7)) { bd = d; cur = m; } }
    if (!cur) pts.push(r32(p.x + Math.cos(a) * 3), r32(p.y + Math.sin(a) * 3));
    for (; cur && jumps > 0; jumps--) {
      done.add(cur); pts.push(r32(cur.x), r32(cur.y)); const from = cur; this.strike(p, cur, mult, now);
      cur = null; bd = 4.5; for (const m of this.mobs) { if (m.gone || done.has(m)) continue; const d = Math.hypot(m.x - from.x, m.y - from.y); if (d < bd) { bd = d; cur = m; } }
    }
    const q = this.rival(p); if (q && Math.hypot(q.x - p.x, q.y - p.y) < 9 && adiff(Math.atan2(q.y - p.y, q.x - p.x), a) < .7) { pts.push(r32(q.x), r32(q.y)); this.smite(p, q, mult, now); }
    this.fx.push(['bolt', pts]);
  }
  tick(dt) {
    const was = isNight(this.t);
    this.t = (this.t + dt / DAY) % 1;
    const night = isNight(this.t), now = performance.now(), ps = [...this.players.values()];
    if (was && !night) for (const p of ps) p.slept = false;
    if (night && ps.length && ps.every(p => p.slept)) { this.t = .02; for (const p of ps) { p.slept = false; p.send({ t: 'msg', m: 'Dawn breaks.' }); } }
    for (const p of ps) {
      if (p.duel) { const q = this.rival(p); if (!q) this.endDuel(p, ''); else if (Math.hypot(q.x - p.x, q.y - p.y) > 40) this.endDuel(p, 'The duel is called off'); }
      if (p.dead) { if (now > p.dead) this.respawn(p); continue; }
      p.hp = Math.min(p.c.life, p.hp + (p.c.regen + (p.sanct && now < p.sanct.till ? p.sanct.regen : 0)) * dt); p.mp = Math.min(p.c.mana, p.mp + p.c.mreg * dt);
    }
    if (SK) SK.tick(this, dt, now, ps);
    this.mobTick(dt, now, ps); this.projTick(dt, now); this.petTick(dt, now);
    this.mobs = this.mobs.filter(m => !m.gone);
    if (!this.top) this.edge(ps); // not on a dungeon floor
    if ((this.slowT += dt) > 2) { this.slowT = 0; this.slow(night, ps, now); }
    for (const p of ps) { // life and mana, when they have changed
      const v = Math.ceil(p.hp) + ',' + Math.floor(p.mp) + ',' + (p.dead ? 1 : 0);
      if (v !== p.sent && now - p.vitAt > 240) { p.sent = v; p.vitAt = now; p.send({ t: 'vit', hp: Math.ceil(p.hp), mp: Math.floor(p.mp), dead: p.dead ? 1 : 0 }); }
    }
    for (let n = 0; n < this.fx.length; n += 14) this.all({ t: 'fx', l: this.fx.slice(n, n + 14) });
    this.fx = [];
  }
  mobTick(dt, now, ps) {
    for (const m of this.mobs) { if (m.px !== undefined && dt > 0) { m.vx = (m.x - m.px) / dt; m.vy = (m.y - m.py) / dt; } m.px = m.x; m.py = m.y; } // how fast each one moved last tick, for aim help
    for (const m of this.mobs) {
      const def = MOBS[m.kind];
      if (m.gone || now < m.stun) continue;
      // A monster must see a player once, with nothing in the way, before it gives chase. After that it keeps after them even
      // behind walls, until it has not seen them for MEMORY or they are HUNT tiles off.
      let tg = null, bd = now < m.rage ? HUNT : def.boss ? NOTICE_BOSS : NOTICE, score = 99, eye = false; const know = m.know || (m.know = new Map());
      if (m.calm === 1) know.clear(); // never fights, whatever is done to it
      else for (const p of ps) {
        const d = Math.hypot(p.x - m.x, p.y - m.y); if (p.dead || d >= HUNT) { know.delete(p); continue; }
        const sees = sight(this.w, m.x, m.y, p.x, p.y);
        if (sees && ((d < bd && !m.calm) || know.has(p))) know.set(p, now); else if (!(now - know.get(p) < MEMORY)) { know.delete(p); continue; }
        const s = d * (p.cls === 0 ? .55 : 1); if (s < score) { score = s; tg = p; eye = sees; } // an Oathguard draws them first
      }
      if (know.size > ps.length) for (const p of know.keys()) if (!ps.includes(p)) know.delete(p); // someone who has left
      if (SK && m.taunt && m.calm !== 1) { const t = SK.taunted(m, now, ps); if (t) { tg = t; eye = sight(this.w, m.x, m.y, t.x, t.y); know.set(t, now); } } // an Oathguard's Challenge
      if (tg) bd = Math.hypot(tg.x - m.x, tg.y - m.y);
      if (this.drive && this.drive(m, tg, bd, eye, dt, now)) continue; // act.js: monsters that march on a town or hold one
      let ang = m.a, go = 0; const sp = m.sp * (now < m.chill ? .45 : 1);
      if (def.boss) { // drawn more than 10 tiles from the middle of his court, or left with nobody to fight outside it, the King gives up and walks all the way back (m.back: when to stop trying on foot), healing as he goes
        const hx = this.w.boss[0] + .5, hy = this.w.boss[1] + .5, off = Math.hypot(m.x - hx, m.y - hy);
        if ((off > 10 || (!tg && off > 6.5)) && !m.back) m.back = now + 10000;
        if (m.back && (off < 3 || now > m.back)) { if (off >= 3) [m.x, m.y] = this.throne(); m.back = 0; know.clear(); } // something stands in his way: he is simply home again
        if (m.back) { tg = null; m.rage = m.wind = 0; m.a = Math.atan2(hy - m.y, hx - m.x); m.next = now + 1500; m.hp = Math.min(m.max, m.hp + m.max * .1 * dt); }
      }
      if (tg) {
        ang = Math.atan2(tg.y - m.y, tg.x - m.x); m.a = ang;
        const reach = m.r + .6;
        if (def.boss && now > (m.ringAt || 0)) { m.ringAt = now + 6000; for (let k = 0; k < 10; k++) this.shoot(m, k * .628 + ang, 5, 5, 9, m.dmg * .6); }
        if (def.boss && m.hp < m.max * (m.called ? .3 : .6) && (m.called | 0) < 2) { m.called = (m.called | 0) + 1; this.pack(Math.floor(m.x), Math.floor(m.y), 1, m.lvl - 2, 3); this.all({ t: 'say', k: 0, m: 'The Hollow King calls his guard!' }); }
        if (def.ranged) {
          go = bd > 6.5 ? 1 : bd < 3 ? -1 : 0;
          if (!eye) go = 1; else if (bd < 9 && now > m.cdAt) { m.cdAt = now + def.cd * 1000 * (.8 + Math.random() * .4); m.shotAt = now + 300; this.shoot(m, ang + (Math.random() - .5) * .16, 4, 7.5, 10, m.dmg); }
        } else if (m.wind) {
          if (now >= m.wind) { m.wind = 0; if (def.boss) { this.fx.push(['nova', r32(m.x), r32(m.y), 24, 2]); for (const p of ps) if (Math.hypot(p.x - m.x, p.y - m.y) < 2.4) this.hurt(p, m.dmg, now, m); } else if (bd < reach + .5 && eye) this.hurt(tg, m.dmg, now, m); }
        } else if (bd < reach && eye) { if (now > m.cdAt) { m.cdAt = now + def.cd * 1000; m.wind = now + (def.boss ? 600 : 320); } }
        else go = 1;
      } else {
        if (now > m.next) { m.next = now + 1500 + Math.random() * 3000; m.go = Math.random() < .5; m.a = Math.random() * 6.283; }
        go = m.back ? 1 : m.go ? .4 : 0; ang = m.a;
        if (m.calm && !this.gentle(m.x + Math.cos(ang) * 1.5, m.y + Math.sin(ang) * 1.5)) { const [hx, hy] = this.heart(); ang = m.a = Math.atan2(hy - m.y, hx - m.x); m.next = now + 3000; m.go = 1; go = .4; } // the calm ones keep to the gentle land
        if (go && !def.boss && this.lit(m.x + Math.cos(ang) * 1.5, m.y + Math.sin(ang) * 1.5, 5.5)) { m.a = ang + 3.14; go = 0; } // idle monsters shy from braziers; the King does not
      }
      if (!go) continue;
      if (go < 0) ang += 3.1416;
      if (now < m.detT) ang += m.det;
      const d = sp * Math.abs(go) * dt, nx = m.x + Math.cos(ang) * d, ny = m.y + Math.sin(ang) * d; let ok = 0;
      if (!solidAt(this.w, Math.floor(nx), Math.floor(m.y))) { m.x = nx; ok++; }
      if (!solidAt(this.w, Math.floor(m.x), Math.floor(ny))) { m.y = ny; ok++; }
      if (ok < 2 && now > m.detT) { if (tg || m.back) { m.det = (Math.random() < .5 ? 1 : -1) * 1.2; m.detT = now + 500; } else m.next = 0; }
    }
    for (let i = 0; i < this.mobs.length; i++) for (let j = i + 1; j < this.mobs.length; j++) { // keep a pack from standing in one spot
      const a = this.mobs[i], b = this.mobs[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = (a.r + b.r) * .9;
      if (d >= min || d < .001) continue;
      const k = (min - d) / d * .25, ax = a.x - dx * k, ay = a.y - dy * k, bx = b.x + dx * k, by = b.y + dy * k;
      if (!solidAt(this.w, Math.floor(ax), Math.floor(ay))) { a.x = ax; a.y = ay; }
      if (!solidAt(this.w, Math.floor(bx), Math.floor(by))) { b.x = bx; b.y = by; }
    }
  }
  projTick(dt, now) {
    for (const j of this.projs) {
      for (let left = j.sp * dt; left > 0 && !j.gone; left -= .25) {
        const d = Math.min(.25, left) / j.sp; j.x += j.vx * d; j.y += j.vy * d; j.left -= j.sp * d;
        if (j.left <= 0 || wallAt(this.w, Math.floor(j.x), Math.floor(j.y))) { j.gone = 1; break; }
        if (j.foe) { for (const p of this.players.values()) if (!p.dead && Math.hypot(p.x - j.x, p.y - j.y) < .45) { this.hurt(p, j.mult, now, null); j.gone = 1; break; } }
        else { const q = j.by.sid ? this.rival(j.by) : null; if (q && Math.hypot(q.x - j.x, q.y - j.y) < .45 && !(j.hit && j.hit.has('p'))) { if (j.pierce) (j.hit = j.hit || new Set()).add('p'); else j.gone = 1; if (!j.aoe) this.smite(j.by, q, j.mult, now); if (j.gone) break; } }
        if (!j.foe) for (const m of this.mobs) {
          if (m.gone || Math.hypot(m.x - j.x, m.y - j.y) > m.r + .3 || (j.hit && j.hit.has(m.id))) continue;
          if (j.pierce) { (j.hit = j.hit || new Set()).add(m.id); this.hit(j.by, m, j.mult, now, j.eff); continue; }
          if (!j.aoe) this.hit(j.by, m, j.mult, now, j.eff);
          j.gone = 1; break;
        }
      }
      if (j.gone) { if (j.aoe) { for (const m of this.near(j.x, j.y, j.aoe)) this.hit(j.by, m, j.mult, now, j.eff); if (j.by.sid) this.smiteNear(j.by, j.x, j.y, j.aoe, j.mult, now); } this.fx.push(['ph', j.id, r32(j.x), r32(j.y)]); }
    }
    this.projs = this.projs.filter(j => !j.gone);
  }
  petTick(dt, now) {
    for (const t of this.traps) { // a Ranger's snares
      if (now > t.till || !this.players.has(t.by.key)) t.gone = 1;
      else if (now > t.arm && (this.mobs.some(m => !m.gone && Math.hypot(m.x - t.x, m.y - t.y) - m.r < .7) || (this.rival(t.by) && Math.hypot(this.rival(t.by).x - t.x, this.rival(t.by).y - t.y) < .9))) { t.gone = 2; for (const m of this.near(t.x, t.y, t.r || 2)) this.hit(t.by, m, t.mult, now, t.eff || { stun: t.pin }); this.smiteNear(t.by, t.x, t.y, t.r || 2, t.mult, now); }
      if (t.gone) this.fx.push(['tx', t.id, t.gone - 1]);
    }
    this.traps = this.traps.filter(t => !t.gone);
    for (const o of this.owls) { // and the skeleton owls
      const p = o.by;
      if (now > o.till || !this.players.has(p.key) || p.dead) { o.gone = 1; this.fx.push(['die', r32(o.x), r32(o.y), 9]); continue; }
      let tg = null, bd = 7.5;
      for (const m of this.mobs) { if (m.gone) continue; const d = Math.hypot(m.x - p.x, m.y - p.y); if (d < bd) { bd = d; tg = m; } }
      const rv = this.rival(p); if (rv && Math.hypot(rv.x - p.x, rv.y - p.y) < bd) tg = rv;
      // each owl keeps its own place in the ring around the hero (or around the prey), shared evenly by however many there are,
      // and drifts a little from it in its own time, so that no two fly as one. The great owl circles further out, the other way.
      const flock = this.owls.filter(q => q.by === p && !q.gone && !q.big === !o.big), nf = flock.length, slot = flock.indexOf(o) * 2 * Math.PI / nf, own = k => { const v = Math.sin(o.id * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
      const sway = Math.min(.45, 1.4 / nf) * Math.sin(now / (600 + 500 * own(1)) + 6.283 * own(2)), turn = o.big ? 2.6 - now / 1300 : now / 900 + slot;
      const a = turn + sway, rad = (o.big ? 2.65 : 1.5) + (o.big ? .15 : .28) * Math.sin(now / (750 + 600 * own(3)) + 6.283 * own(4)), near = o.big ? .1 : .5, b = (o.big ? -now / 700 : now / 500 + slot) + sway;
      const tx = tg ? tg.x + Math.cos(b) * near : p.x + Math.cos(a) * rad, ty = tg ? tg.y + Math.sin(b) * near : p.y + Math.sin(a) * rad;
      const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy), sp = 7.5 * dt;
      if (d > sp) { o.x += dx / d * sp; o.y += dy / d * sp; } else { o.x = tx; o.y = ty; }
      if (tg && d < .9 && now > o.cdAt) { o.cdAt = now + (o.cd || 900); if (tg.sid) this.smite(p, tg, o.mult, now); else this.hit(p, tg, o.mult, now, o.eff); }
    }
    this.owls = this.owls.filter(o => !o.gone);
  }
  slow(night, ps, now) {
    for (const [i, t] of this.grow) if ((this.grow.set(i, t - 2), t - 2) <= 0) {
      const o = this.w.o[i];
      if (o === O.SAPLING) { if (this.busy(i)) continue; this.set(i, O.TREE); } else if (o === O.BUSH) this.set(i, O.BERRY);
      this.grow.delete(i);
    }
    // branches, flint and grass keep turning up, so nobody can ever run out of the basics
    for (let n = 0; n < 6; n++) {
      const i = rnd(N), g = this.w.g[i], b = this.w.bo[i];
      if (this.w.o[i] || g > 1 || !(b === O.BRANCH || b === O.PEBBLES || b === O.TALL || b === O.FLOWER)) continue;
      if (!ps.some(p => Math.hypot(p.x - i % W, p.y - Math.floor(i / W)) < 5)) this.set(i, b);
    }
    for (const [id, d] of this.drops) if (now - d.at > 300000) { this.drops.delete(id); this.all({ t: 'dx', ids: [id] }); }
    const away = (x, y) => ps.reduce((n, p) => Math.min(n, Math.hypot(p.x - x, p.y - y)), 99);
    this.mobs = this.mobs.filter(m => m.keep || away(m.x, m.y) < (MOBS[m.kind].boss ? 60 : 30) && !(m.kind === 3 && !night && !m.elite) && !(m.calm && away(m.x, m.y) > 12 && !this.gentle(m.x, m.y))); // the last: calm ones left behind when the fire was lit elsewhere
    const [bx, by] = this.w.boss;
    for (const p of ps) { // monsters rise out of sight, in packs
      if (p.dead || this.mobs.length >= 54) continue;
      const here = this.mobs.filter(m => Math.hypot(m.x - p.x, m.y - p.y) < 20).length, lvl0 = zone(p.x, p.y);
      if (here >= (night ? 9 : 6) + Math.min(4, lvl0 >> 1) || Math.random() < .3) continue;
      for (let t = 0; t < 8; t++) {
        const a = Math.random() * 6.283, r = 13 + Math.random() * 6, x = Math.floor(p.x + Math.cos(a) * r), y = Math.floor(p.y + Math.sin(a) * r);
        if (x < 2 || y < 2 || x > W - 3 || y > H - 3 || solidAt(this.w, x, y) || this.w.g[at(x, y)] === G.FLOOR) continue;
        if (away(x, y) < 11 || this.lit(x + .5, y + .5, 8) || Math.hypot(x - bx, y - by) < 10) continue;
        if (this.gentle(x + .5, y + .5)) { this.spawn(0, x + .5, y + .5, zone(x, y) + (night ? 1 : 0), { calm: Math.random() < FIGHTS_BACK ? 2 : 1 }).sp *= CALM_PACE; break; }
        const g = this.w.g[at(x, y)], dist = Math.hypot(x - ZONE0[0], y - ZONE0[1]), q = Math.random();
        const kind = night && q < .3 ? 3 : g === G.CAVE ? (q < .65 ? 4 : 1) : g === G.SAND || g === G.CLAY ? (q < .65 ? 2 : 1) : dist > 38 && q < .2 ? 5 : q < .62 ? 0 : q < .85 ? 1 : 2;
        this.pack(x, y, REG ? REG.kind(x, y, night, q) : LIVE.includes(kind) ? kind : LIVE[rnd(LIVE.length)], zone(x, y) + (night ? 1 : 0), kind === 5 ? 1 + rnd(2) : kind === 2 ? 3 + rnd(3) : 2 + rnd(3), Math.random() < (night ? .16 : .1));
        break;
      }
    }
    this.w.sites.forEach(([x, y], i) => { // every ruin has a guardian
      if (this.gentle(x + 1.5, y + 1.5)) return; // but not in the gentle land
      if (now < this.ruinAt[i] || away(x, y) > 22 || away(x, y) < 9 || this.lit(x + 1.5, y + 1.5, 6)) return; // nor on lit ground: a guardian and its pack keep out of a town's firelight, like every other monster
      this.ruinAt[i] = Infinity; this.pack(x + 1, y + 1, REG ? REG.kind(x, y, 0, i / 16 % 1) : LIVE[i % LIVE.length], zone(x, y) + 1, 4, 1, { site: i });
    });
    if (REG) return; // in an act world the King does not stand on the map: he is called (act.js)
    const king = this.mobs.some(m => MOBS[m.kind].boss); if (!king && this.bossAt === Infinity) this.bossAt = 0; // everyone went far away and he was cleared, not killed: he is there when they return
    if (now >= this.bossAt && away(bx, by) < 26 && !king) { this.bossAt = Infinity; this.spawn(6, ...this.throne(), Math.max(8, zone(bx, by))); }
  }
  snapshot() {
    const ps = [...this.players.values()], now = performance.now();
    const near = this.mobs.map(m => [ps.reduce((n, p) => Math.min(n, Math.hypot(p.x - m.x, p.y - m.y)), 99), m]).filter(e => e[0] < 24).sort((a, b) => a[0] - b[0]).slice(0, 30);
    return { tm: +this.t.toFixed(4), p: ps.map(p => [p.k, r32(p.x), r32(p.y), Math.round(p.a * 10), p.eq[0] ? p.eq[0][0] : 0, p.dead ? 2 : 0, Math.ceil(p.hp / p.c.life * 10)]),
      m: near.map(([, m]) => [m.id, m.kind, r32(m.x), r32(m.y), Math.ceil(m.hp / m.max * 10), (m.elite ? 1 : 0) | (now < m.stun ? 2 : 0) | (now < m.chill ? 4 : 0) | (m.wind || now < m.shotAt ? 8 : 0) | m.aff << 4 | (SK ? SK.flags(m, now) : 0) | (m.calm || 0) << 9 | (m.hold ? 2048 : 0)]),
      o: this.owls.map(o => o.big ? [o.id, r32(o.x), r32(o.y), 1] : [o.id, r32(o.x), r32(o.y)]) };
  }
}
// what each class does with a plain attack (first) and its three skills
const CAST = [
  [(h, p, a, r, now) => h.arc(p, a, 1.9, 1, 1, now),
    (h, p, a, r, now) => h.arc(p, a, 2.4, 1.9, 1.1 + .12 * r, now),
    (h, p, a, r, now) => { h.fx.push(['nova', r32(p.x), r32(p.y), 26, 0]); for (const m of h.near(p.x, p.y, 2.6)) h.strike(p, m, .9 + .15 * r, now, { stun: 1 + .1 * r }); h.smiteNear(p, p.x, p.y, 2.6, .9 + .15 * r, now); },
    (h, p, a, r, now) => { for (const q of h.players.values()) if (!q.dead && Math.hypot(q.x - p.x, q.y - p.y) < 8) { q.aegis = { till: now + 12000, dmg: 10 + 2 * r, armor: 10 + 5 * r }; h.fx.push(['buff', q.k, 0]); } }],
  [(h, p, a) => h.shoot(p, a, 6, 11, 7.5, 1),
    (h, p, a, r, now) => { const n = mendBase(r, p.lvl) * p.c.heal; h.fx.push(['nova', r32(p.x), r32(p.y), 60, 3]); for (const q of h.players.values()) if (q.k !== p.duel && Math.hypot(q.x - p.x, q.y - p.y) < 6) { if (q.dead) { h.respawn(q, true); h.all({ t: 'say', k: 0, m: `${p.name} raised ${q.name}` }); } h.heal(q, n); } },
    (h, p, a, r, now) => { // Daybreak: light falls on the first foe along the aim, or on the ground ahead when there is none. Damage only.
      const ca = Math.cos(a), sa = Math.sin(a), mult = 1.5 + .14 * r; let t = null, bd = 8.5;
      const look = (q, rad) => {
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); if (d >= bd || (d > .8 && adiff(Math.atan2(dy, dx), a) > Math.atan2(rad + .5, d))) return;
        for (let k = .5; k < d; k += .5) if (wallAt(h.w, Math.floor(p.x + dx / d * k), Math.floor(p.y + dy / d * k))) return; // not through walls
        bd = d; t = q;
      };
      for (const m of h.mobs) if (!m.gone) look(m, m.r);
      const q = h.rival(p); if (q && !q.dead) look(q, .3);
      let x = p.x, y = p.y; if (t) { x = t.x; y = t.y; } else for (let k = .5; k <= 5 && !wallAt(h.w, Math.floor(p.x + ca * k), Math.floor(p.y + sa * k)); k += .5) { x = p.x + ca * k; y = p.y + sa * k; }
      h.fx.push(['nova', r32(x), r32(y), 14, 0], ['nova', r32(x), r32(y), 6, 0]);
      for (const m of h.near(x, y, 1.3)) h.strike(p, m, mult, now); h.smiteNear(p, x, y, 1.3, mult, now);
    },
    (h, p, a, r, now) => { for (const q of h.players.values()) if (!q.dead && Math.hypot(q.x - p.x, q.y - p.y) < 8) { q.sanct = { till: now + 10000, regen: 2 + r }; h.fx.push(['buff', q.k, 1]); } }],
  [(h, p, a) => h.shoot(p, a, 1, 11, 8.5, 1),
    (h, p, a, r) => h.shoot(p, a, 2, 10, 9, 1.6 + .18 * r, { aoe: 1.8 }),
    (h, p, a, r, now) => { h.fx.push(['nova', r32(p.x), r32(p.y), 32, 1]); for (const m of h.near(p.x, p.y, 3.2)) h.strike(p, m, .9 + .12 * r, now, { chill: 2 + .2 * r }); h.smiteNear(p, p.x, p.y, 3.2, .9 + .12 * r, now); },
    (h, p, a, r, now) => h.chain(p, a, 1.4 + .15 * r, 3 + Math.floor(r / 2), now)],
  [(h, p, a) => h.shoot(p, a, 0, 13, 9, 1),
    (h, p, a, r) => { const n = 3 + Math.floor(r / 4); for (let i = 0; i < n; i++) h.shoot(p, a + (i - (n - 1) / 2) * .13, 0, 13, 9, .7 + .06 * r); },
    (h, p, a, r, now) => {
      let x = p.x + Math.cos(a) * 1.6, y = p.y + Math.sin(a) * 1.6; if (solidAt(h.w, Math.floor(x), Math.floor(y))) { x = p.x; y = p.y; }
      const mine = h.traps.filter(t => t.by === p); if (mine.length >= 3) { mine[0].gone = 1; h.fx.push(['tx', mine[0].id, 0]); h.traps = h.traps.filter(t => !t.gone); }
      const t = { id: h.nextJ++, x, y, by: p, mult: 1.5 + .18 * r, pin: 2 + .2 * r, arm: now + 500, till: now + 90000 }; h.traps.push(t); h.fx.push(['trap', t.id, r32(x), r32(y)]);
    },
    (h, p, a, r, now) => {
      for (const o of h.owls) if (o.by === p) { o.gone = 1; h.fx.push(['die', r32(o.x), r32(o.y), 9]); } h.owls = h.owls.filter(o => !o.gone);
      for (let n = 0; n < 1 + Math.floor((r + 1) / 3); n++) { const o = { id: h.nextJ++, n, by: p, x: p.x + Math.cos(n * 2.1) * .8, y: p.y + Math.sin(n * 2.1) * .8, mult: .35 + .05 * r, till: now + 40000, cdAt: 0 }; h.owls.push(o); h.fx.push(['rise', r32(o.x), r32(o.y)]); }
    }]
];
const AIM = [[[1.9, 0], [2.4, 0], 0, 0], [[7.5, 11], 0, [7.5, 0], 0], [[8.5, 11], [9, 10], 0, [9, 0]], [[9, 13], [9, 13], 0, 0]]; // which attacks get aim help: [reach, missile speed]
const slotNo = (v, n = INV) => Number.isInteger(v) && v >= 0 && v < n;
const OPS = {
  atk(h, p, m) {
    const now = performance.now(), s = m.s | 0, sk = CLASSES[p.cls].skills[s - 1]; let a = Number.isFinite(m.a) ? m.a : p.a;
    if (s < 0 || s > 3) return;
    if (!s) { if (now < p.nextAtk - 90) return; p.nextAtk = now + p.c.atk * 1000; }
    else {
      if (!p.sk[s - 1] || now < p.cds[s] - 90 || now < p.gcd - 90) return;
      if (p.mp < sk.mp) return p.send({ t: 'msg', m: 'Not enough mana.' });
      p.mp -= sk.mp; p.cds[s] = now + sk.cd * 1000; p.gcd = now + 250; p.nextAtk = Math.max(p.nextAtk, now + 250);
    }
    const help = AIM[p.cls][s]; if (help) a = h.assist(p, a, help[0], help[1], s ? 9 : Math.PI / 4); // a plain attack never turns out of the 90 degrees ahead
    p.a = a; h.fx.push(['sw', p.k, Math.round(a * 100), s]);
    CAST[p.cls][s](h, p, a, s ? p.sk[s - 1] : 0, now);
  },
  stat(h, p, { i }) { if (!slotNo(i, 4) || p.pts < 1) return; p.pts--; p.st[i]++; h.recalc(p); h.char(p); },
  skill(h, p, { i }) {
    const sk = slotNo(i, 4) && CLASSES[p.cls].skills[i];
    if (!sk || p.spts < 1 || p.sk[i] >= 10) return;
    if (p.lvl < sk.lvl) return p.send({ t: 'msg', m: `${sk.n} opens at level ${sk.lvl}.` });
    p.spts--; p.sk[i]++; h.recalc(p); h.char(p);
  },
  equip(h, p, { i }) {
    const s = slotNo(i) && p.inv[i], it = s && ITEMS[s[0]]; if (!s || !it.gear) return;
    if (!h.fits(p, 2, it.slot, s)) return p.send({ t: 'msg', m: `Only a ${CLASSES.find(c => c.wpn === it.wpn).name} can wield that.` });
    p.inv[i] = p.eq[it.slot] || 0; p.eq[it.slot] = s; h.moved(p, 0, 2);
  },
  unequip(h, p, { j }) {
    if (!slotNo(j, EQN) || !p.eq[j]) return;
    const f = p.inv.indexOf(0); if (f < 0) return p.send({ t: 'msg', m: 'Your bag is full.' });
    p.inv[f] = p.eq[j]; p.eq[j] = 0; h.moved(p, 0, 2);
  },
  ench(h, p, { i }) { // rune shards wake powers in plain gear
    const s = slotNo(i) && p.inv[i], it = s && ITEMS[s[0]]; if (!s || !it.gear) return;
    const q = s[3][0], cost = q ? 8 : 3;
    if (q > 1) return p.send({ t: 'msg', m: 'It already hums with all the power it can hold.' });
    if (!nearStation(h.w, p.x, p.y, 2)) return p.send({ t: 'msg', m: 'Stand near a forge.' });
    if (countOf(p.inv, I.glim) < cost) return p.send({ t: 'msg', m: `That takes ${cost} rune shards.` });
    takeFrom(p.inv, I.glim, cost); const lvl = Math.max(s[3][1], p.lvl);
    p.inv[i] = reroll(s, q + 1, lvl);
    p.send({ t: 'made', id: s[0], n: 1, name: itemName(p.inv[i]) }); h.inv(p);
  },
  take(h, p, { id }) {
    const d = h.drops.get(id); if (!d || (d.own && d.own !== p.k) || Math.hypot(d.x - p.x, d.y - p.y) > 2.5) return;
    const s = d.s, left = addTo(p.inv, s[0], s[1], s[2], s[3]);
    if (left === s[1]) { const now = performance.now(); if (now - (p.fullAt || 0) > 4000) { p.fullAt = now; p.send({ t: 'msg', m: 'Your bag is full.' }); } return; }
    h.drops.delete(id); h.all({ t: 'dx', ids: [id] });
    p.send({ t: 'got', l: [[s[0], s[1] - left]], x: r32(d.x), y: r32(d.y), q: s[3] ? s[3][0] : 0, name: s[3] ? itemName(s) : '' });
    if (left) h.dropAt(d.x, d.y, [s[0], left], 0, d.own ? p : null);
    h.inv(p);
  },
  drop(h, p, { i, half }) {
    const s = slotNo(i) && p.inv[i]; if (!s) return;
    let out = s; if (half && s[1] > 1) { const n = Math.ceil(s[1] / 2); out = [s[0], n]; s[1] -= n; } else p.inv[i] = 0;
    if (!h.dropAt(p.x + Math.cos(p.a) * .9, p.y + Math.sin(p.a) * .9, out, p.k)) h.dropAt(p.x, p.y, out, p.k);
    h.inv(p);
  },
  hit(h, p, { i }) {
    if (!h.reach(p, i)) return;
    const o = h.w.o[i], pl = plan(h.w, p.inv, p.held, i);
    if (pl.no) return p.send({ t: 'msg', m: pl.no });
    if (pl.quiet) return;
    if (o === O.CHEST && (h.chests.get(i) || []).some(Boolean)) return p.send({ t: 'msg', m: 'Empty the chest before you pick it up.' });
    let drops;
    if (pl.d) drops = pl.d.drop.map(([k, a, b]) => [I[k], a + rnd(b - a + 1)]).filter(d => d[1]);
    else drops = [[pl.lift ? (pl.lift === G.FLOOR ? I.floor : I.path) : I[pl.dig], 1]];
    const trial = copyInv(p.inv);
    if (drops.some(([id, n]) => addTo(trial, id, n))) return p.send({ t: 'msg', m: 'Your bag is full. Put some things in a chest.' });
    if (pl.lift && isWater(h.w.bg[i]) && h.busy(i)) return p.send({ t: 'msg', m: 'Someone is standing on that bridge.' });
    p.inv = trial;
    if (pl.slot >= 0) h.wear(p, pl.slot);
    if (pl.d) {
      if (o === O.CHEST) { h.chests.delete(i); h.showChest(i); }
      h.grow.delete(i); h.set(i, pl.d.becomes || 0);
      if (pl.d.becomes === O.BUSH) h.grow.set(i, 150);
    } else h.set(i, undefined, pl.lift && isWater(h.w.bg[i]) ? h.w.bg[i] : G.DIRT);
    p.send({ t: 'got', l: drops, x: r32(i % W + .5), y: r32(Math.floor(i / W) + .5) }); h.inv(p);
  },
  use(h, p, { i }) {
    if (!h.reach(p, i)) return;
    const o = h.w.o[i], x = i % W, y = Math.floor(i / W);
    if (o === O.DOOR) h.set(i, O.DOOROPEN);
    else if (o === O.DOOROPEN) { if (!h.busy(i)) h.set(i, O.DOOR); }
    else if (o === O.CHEST) { if (!h.chests.has(i)) h.chests.set(i, emptyInv(CHN)); p.open = i; h.showChest(i); }
    else if (o === O.BED || o === O.ROLL) { if (o === O.ROLL && p.spawn && h.w.o[p.spawn] === O.BED) p.bed = p.spawn; p.spawn = i; const n = isNight(h.t); p.slept = n; h.dirty = true; p.send({ t: 'msg', m: n ? 'Resting. Dawn comes once everyone is abed.' : o === O.ROLL ? 'You will rise here once if you fall. A bed lasts.' : 'You will rise here if you fall.' }); }
    else if (o === O.COFFER) {
      h.set(i, 0); const lvl = zone(x, y);
      h.loot({ x: x + .5, y: y + .5 }, () => 2, lvl + 1, 2, 1); p.send({ t: 'flag', f: 'coffer' });
    }
  },
  place(h, p, { s, i }) {
    if (!h.reach(p, i) || !slotNo(s) || !p.inv[s]) return;
    const it = ITEMS[p.inv[s][0]], g = h.w.g[i], o = h.w.o[i];
    if (it.floor !== undefined) {
      if (o && OBJ[o].solid || g === it.floor || (g === G.DEEP && it.floor !== G.FLOOR)) return;
      if (g === G.FLOOR || g === G.PATH) return p.send({ t: 'msg', m: 'Dig up the old floor first.' });
      h.set(i, undefined, it.floor);
    } else if (it.place) {
      const soft = o === O.TALL || o === O.FLOWER;
      if ((o && !soft) || isWater(g)) return p.send({ t: 'msg', m: 'There is no room there.' });
      if (it.place === O.SAPLING && g > 1 && g !== G.DIRT) return p.send({ t: 'msg', m: 'Acorns grow in grass or soil.' });
      if (OBJ[it.place].solid && h.busy(i)) return p.send({ t: 'msg', m: 'Something is standing there.' });
      if (it.place === O.CHEST) { if (h.chests.size >= 150) return p.send({ t: 'msg', m: 'This world has all the chests it can hold.' }); h.chests.set(i, emptyInv(CHN)); }
      if (it.place === O.SAPLING) h.grow.set(i, 120);
      h.set(i, it.place);
    } else return;
    if (!--p.inv[s][1]) p.inv[s] = 0;
    p.send({ t: 'put' }); h.inv(p);
    if (it.place === O.ROLL || it.place === O.BED) { if (it.place === O.ROLL && p.spawn && h.w.o[p.spawn] === O.BED) p.bed = p.spawn; p.spawn = i; h.dirty = true; p.send({ t: 'msg', m: it.place === O.ROLL ? 'You will rise here once if you fall.' : 'You will rise here if you fall.' }); } // set down is enough: no need to rest on it first
  },
  eat(h, p, { s }) { // food and potions
    const now = performance.now(); if (!slotNo(s) || !p.inv[s] || now < p.potAt) return;
    const it = ITEMS[p.inv[s][0]];
    if (it.food || it.pot === 'hp') { if (p.hp >= p.c.life) return p.send({ t: 'msg', m: 'You are not hurt.' }); h.heal(p, it.food || p.c.life * .45); }
    else if (it.pot === 'mp') { if (p.mp >= p.c.mana) return p.send({ t: 'msg', m: 'Your mana is full.' }); p.mp = Math.min(p.c.mana, p.mp + p.c.mana * .5); }
    else return;
    p.potAt = now + 400; if (!--p.inv[s][1]) p.inv[s] = 0; h.inv(p);
  },
  craft(h, p, { r }) {
    const R = Number.isInteger(r) && RECIPES[r]; if (!R) return;
    if (!nearStation(h.w, p.x, p.y, R.station)) return p.send({ t: 'msg', m: `Stand near a ${STATION[R.station].toLowerCase()}.` });
    if (R.need.some(([id, n]) => countOf(p.inv, id) < n)) return;
    const trial = copyInv(p.inv);
    for (const [id, n] of R.need) takeFrom(trial, id, n);
    if (addTo(trial, R.out, R.n)) return p.send({ t: 'msg', m: 'Your bag is full.' });
    p.inv = trial; p.send({ t: 'made', id: R.out, n: R.n }); h.inv(p);
  },
  mv(h, p, { a, i, b, j, half }) { // move between bag (0), open chest (1) and worn gear (2)
    const A = h.box(p, a), B = h.box(p, b);
    if (!A || !B || !slotNo(i, A.length) || !slotNo(j, B.length) || !A[i] || (A === B && i === j)) return;
    const s = A[i], d = B[j], it = ITEMS[s[0]], n = half ? Math.ceil(s[1] / 2) : s[1];
    if (!h.fits(p, b, j, s)) return;
    if (!d) { if (it.stack === 1 || n === s[1]) { B[j] = s; A[i] = 0; } else { B[j] = [s[0], n]; s[1] -= n; } }
    else if (d[0] === s[0] && it.stack > 1) { const k = Math.min(n, it.stack - d[1]); d[1] += k; if (!(s[1] -= k)) A[i] = 0; }
    else if (!half && h.fits(p, a, i, d)) { A[i] = d; B[j] = s; }
    h.moved(p, a, b);
  },
  quick(h, p, { a, i, half }) { // bag to chest, or chest to bag
    const A = h.box(p, a ? 1 : 0), B = h.box(p, a ? 0 : 1);
    if (!A || !B || !slotNo(i, A.length) || !A[i]) return;
    const s = A[i], n = half ? Math.ceil(s[1] / 2) : s[1], left = addTo(B, s[0], n, s[2], s[3]);
    if (left === n) return p.send({ t: 'msg', m: a ? 'Your bag is full.' : 'The chest is full.' });
    if (!(s[1] -= n - left)) A[i] = 0;
    h.moved(p, 0, 1);
  },
  duel(h, p, { k, yes }) { // challenge, accept, decline or yield
    const q = h.byK(k | 0); if (!q || q === p) return;
    if (!yes) {
      if (p.duel === q.k) h.endDuel(p, `${p.name} yields to ${q.name}`);
      else if (q.ask === p.k) { q.ask = 0; q.send({ t: 'msg', m: `${p.name} declined the duel.` }); p.send({ t: 'duel', s: 'off' }); }
      return;
    }
    if (p.duel || q.duel) return p.send({ t: 'msg', m: 'One of you is already in a duel.' });
    if (q.dead) return;
    if (q.ask === p.k) { // they asked first, so now both agree
      q.ask = p.ask = 0; p.duel = q.k; q.duel = p.k; p.send({ t: 'duel', s: 'on', k: q.k }); q.send({ t: 'duel', s: 'on', k: p.k });
      h.all({ t: 'say', k: 0, m: `${p.name} and ${q.name} are duelling` });
    } else {
      const now = performance.now(); if (now - (p.askAt || 0) < 3000) return;
      p.askAt = now; p.ask = q.k; q.send({ t: 'duel', s: 'ask', k: p.k }); p.send({ t: 'msg', m: `You challenged ${q.name}. Waiting for an answer.` });
    }
  },
  close(h, p) { p.open = -1; },
  say(h, p, { m }) { const now = performance.now(); if (typeof m !== 'string' || now - (p.sayAt || 0) < 500) return; p.sayAt = now; const s = m.replace(/\p{C}/gu, '').trim().slice(0, 80); if (s) h.all({ t: 'say', k: p.k, m: s }); }
};
if (SK) SK.init({ Host, OPS, CLASSES, MOBS, CAST, AIM, I, ITEMS, clamp, r32, adiff, rnd, solidAt, wallAt, sight, mendBase, countOf, takeFrom });
if (typeof module !== 'undefined') module.exports = { PLAYABLE, W, H, N, INV, CHN, G, O, ITEMS, I, OBJ, RECIPES, CLASSES, AFF, UNIQ, MOBS, Host, OPS, generate, makeWorld, calc, need, rollItem, rollPowers, seeded, rankOf, RANKS, LEAN, weaponLevel, weaponDmg, itemName, itemLines, countOf, addTo, solidAt, at, zone, zoneFrom, plan, cleanSlot, isWater, CX, CY };
