'use strict';
// Gravehaven, act 1: the rules of an act world (`wild: 3` in its save) and what the screens need to show them. Every older kind of world is
// left exactly as it was: nothing here does anything unless the host's world is an act world.
//
// The land (game.js, generate3) has four regions, each with one thing found nowhere else. Players may found three towns, one to a region,
// the first in the Forest where they wake. All towns work alike and grow camp, hamlet, village, town. Each growth is started by the players:
// the bell at its fire, whenever they judge the town ready; monsters come that night. Won, the town grows. Lost, it is overrun until every
// monster holding it is dead, and that counts as the win. Hamlets and larger can be joined by roads: players set beacons, settlers pave;
// joined towns share their stores and can be travelled between. A full town makes a strike and keeps a squad, which players call on above
// ground. The masters of the three dungeons hold three seals. With all three and one full town the Hollow King is called to his court.
//
// Loads after founding.js, before art.js, on every device. The only global it makes is Act. Host side: tw.act on the Towns of an act world.
const Act = (() => {
  const { T, ROLES, ROLE, NAME } = TOWN;
  // ---- things ----
  O.HEARTTREE = RARE.HEART; O.SALT = RARE.SALT; O.BLUE = RARE.BLUE; O.MIRE = RARE.MIRE; O.POST = 54; O.THROWER = 55; O.STAKES = 56; O.BEACON = 57; O.KINGSTONE = RARE.KING; O.WAY = 59;
  item(120, 'heart', 'Heartwood', { note: 'Red wood that never rots. It grows only in the Forest.' });
  item(121, 'salt', 'Gravesalt', { note: 'White salt from old graves. It is found only in the Barrows.' });
  item(122, 'blue', 'Bluestone', { note: 'Stone heavier than iron. It is found only in the Hills.' });
  item(123, 'mire', 'Mirebloom', { note: 'A pale flower that closes wounds. It grows only in the Marsh.' });
  item(124, 'post', 'Arrow post', { place: O.POST, stack: 20, note: 'A defence. Inside a town it shoots at monsters by itself.' });
  item(125, 'thrower', 'Stone thrower', { place: O.THROWER, stack: 20, note: 'A defence. Inside a town it throws stones at groups of monsters.' });
  item(126, 'stakes', 'Stakes', { place: O.STAKES, note: 'A defence. Monsters that walk over them are hurt and slowed. People are not.' });
  item(127, 'beacon', 'Road beacon', { place: O.BEACON, stack: 40, note: 'Set it within 15 steps of a hamlet or of another beacon. Settlers pave the road between.' });
  item(128, 'way', 'Wayfire scroll', { scroll: 1, stack: 20, note: 'Read it to open a wayfire to the nearest town. Step through again to come back.' });
  obj(O.WAY, 'Wayfire', { hard: Infinity });
  // The church (kind 4 worlds): players build one beside each town's fire. Its bell is rung there, and the fallen of that region wake beside it.
  O.CHURCH = 60; item(129, 'church', 'Church', { place: O.CHURCH, stack: 1, note: 'Set it down 3 to 5 steps from a town’s fire, on clear ground three steps wide. Its bell is rung there, and the fallen wake beside it.' });
  obj(O.CHURCH, 'Church', { solid: 1, hard: 5, drop: [['church', 1, 1]], built: 1 }); SEE_PAST.add(O.CHURCH);
  // The church is a building three tiles by three: object 60 is its middle, and this fills the eight tiles round it.
  O.CHURCHP = 61; obj(O.CHURCHP, 'Church', { solid: 1, hard: 5, drop: [['church', 1, 1]], built: 1 }); SEE_PAST.add(O.CHURCHP);
  obj(O.HEARTTREE, 'Heartwood tree', { solid: 1, tool: 'axe', tier: 1, hard: 2.2, drop: [['heart', 2, 3], ['log', 1, 2]] });
  obj(O.SALT, 'Gravesalt crystal', { solid: 1, tool: 'pick', tier: 1, hard: 2, drop: [['salt', 2, 3]] });
  obj(O.BLUE, 'Bluestone vein', { solid: 1, tool: 'pick', tier: 1, hard: 2.4, drop: [['blue', 2, 3]] });
  obj(O.MIRE, 'Mirebloom', { hard: .5, drop: [['mire', 1, 2]] });
  for (const k of ['post', 'thrower', 'stakes', 'beacon']) obj(ITEMS[I[k]].place, ITEMS[I[k]].name, { solid: 1, hard: .6, drop: [[k, 1, 1]], built: 1 });
  OBJ[O.STAKES].solid = 0; obj(O.KINGSTONE, "The King's stone", { solid: 1, hard: Infinity });
  for (const o of [O.HEARTTREE, O.POST, O.THROWER, O.BEACON, O.KINGSTONE]) SEE_PAST.add(o);
  const RAREKEY = ['heart', 'salt', 'blue', 'mire'], RARES = RAREKEY.map(k => I[k]);

  // Recipes go at the end of the list. act: only act worlds have them. The old vigil fire's recipe gives way to one that takes heartwood.
  const mine = []; const make = (out, n, st, need) => { rec(out, n, st, need); const R = RECIPES[RECIPES.length - 1]; R.act = 1; R.when = () => !!REG; mine.push(R); };
  RECIPES.forEach(R => { if (R.out === I.vigil) { R.old = 1; R.when = () => !REG; } });
  make('post', 1, 1, [['log', 5], ['stick', 4], ['pebble', 3]]); make('stakes', 4, 1, [['log', 2], ['stick', 4]]); make('thrower', 1, 1, [['log', 8], ['stone', 10], ['bar', 2]]);
  make('beacon', 2, 1, [['stone', 4], ['log', 2], ['coal', 1]]); make('vigil', 1, 1, [['stone', 16], ['log', 8], ['coal', 4], ['heart', 6]]);
  make('hpot', 3, 2, [['mire', 2], ['berry', 2]]); { const R = RECIPES[RECIPES.length - 1]; R.when = () => !!REG && !REG.v2; }
  RECIPES.forEach(R => { if (ITEMS[R.out].pot && !R.act) { const was = R.when; R.when = () => !(REG && REG.v2) && (was ? was() : true); } }); make('way', 2, 0, [['fibre', 2], ['stick', 1], ['coal', 1]]);
  [[['log', 30], ['stick', 12], ['stone', 10], ['heart', 6]], [['stone', 40], ['log', 10], ['blue', 8]], [['fibre', 30], ['clay', 20], ['log', 10], ['mire', 6]], [['stone', 40], ['log', 10], ['salt', 8]]].forEach((need, k) => {
    make('church', 1, 0, need); const R = RECIPES[RECIPES.length - 1]; R.church = k + 1;
    R.when = () => { const a = REG && Act.screen && Act.screen.act; return !!(a && a.v2 && a.towns.length === k + 1 && a.towns.some(t => t.ch === 1)); }; });
  make('bow3', 1, 2, [['heart', 10], ['bar', 5], ['fibre', 4]]); make('staff3', 1, 2, [['heart', 10], ['bar', 4], ['glim', 2]]);
  make('blade3', 1, 2, [['blue', 10], ['bar', 6]]); make('sceptre3', 1, 2, [['salt', 8], ['bar', 5]]);
  make('helm3', 1, 2, [['blue', 5], ['bar', 5]]); make('armor3', 1, 2, [['blue', 8], ['salt', 5], ['bar', 8]]); make('boots3', 1, 2, [['salt', 5], ['bar', 5]]);
  { const R = RECIPES.find(r => r.out === I.hearth), was = R && R.when; if (R) R.when = () => REG ? !(Act.screen && Act.screen.towns.size) : was ? was() : true; }

  // ---- the numbers ----
  const SIZE = ['Camp', 'Hamlet', 'Village', 'Town'];
  const A = {
    MAX: 3, APART: 40, LAND: .55,          // towns in the act; steps between two fires; share of the claim that must be open ground
    FOLK: [2, 4, 7, 10], WAIT: 80,         // settlers at each size, and the seconds between one and the next
    COMPANY: { reeve: 45, pedlar: 180 },   // the first town's three: seconds after its fire is lit. The keeper comes to a hamlet
    COST: [{ log: 20, stone: 15, fibre: 10 }, { log: 40, stone: 40, bar: 6, own: 12 }, { log: 60, stone: 60, bar: 14, own: 25, other: 10 }], // goods for each growth
    OTHER: ['salt', 'heart', 'heart', 'blue'], MORE: [1, 1.25, 1.5], // the second rare thing each region's last growth takes; later towns pay more
    NEED: [{ post: 2 }, { post: 3, thrower: 1, stakes: 4 }, { post: 5, thrower: 2, stakes: 8 }], // (not asked for any more: what once had to stand before the bell)
    CAP: [60, 150, 300, 500], CAPR: [20, 50, 90, 150], CAPS: 9999, // how much of each thing a town holds, by size: common, rare
    GATHER: [ // a minute, by size
      { log: [2, 5, 9, 14], fibre: [1, 3, 5, 8], berry: [.5, 1, 2, 3], heart: [.3, 1, 2, 3.5] },
      { stone: [1, 3, 5, 8], cloth: [.5, 1.5, 2.5, 4], glim: [0, 0, .3, .6], salt: [.3, 1, 2, 3.5] },
      { stone: [2, 5, 9, 14], coal: [.7, 2, 4, 6], ore: [.7, 2, 4, 6], bar: [0, 0, .5, 1], blue: [.3, 1, 2, 3.5] },
      { fibre: [1, 3, 5, 8], clay: [.7, 2, 4, 6], petal: [.4, 1.5, 3, 5], mire: [.3, 1, 2, 3.5] }],
    LVL: [[2, 4, 6], [5, 7, 9], [8, 10, 12], [11, 13, 15]], WAVES: [2, 3, 4], WAVE: [4, 6, 7], EACH: [2, 3, 3], // the attacks: level by region and step; waves; monsters in a wave, and more for each further player
    HEART: 260, HEARTL: 70,                // how much the fire of a town can take, and more for each level of the attack
    HOLD: [6, 8, 11],                      // how many hold a town they have overrun
    PAY: [40, 90, 160], XP: [.5, .6, .7],  // silver and a share of a level for a battle won
    STEP: 15.9, PAVE: .4,                  // furthest from one light to the next; seconds to pave a tile
    SHOTS: 3, SHOTT: 150, SQUADT: 210, SHOTC: 30, SQUADC: 45, // most strikes a town keeps; seconds to make one and to ready a squad; wait between two calls of one town
    SHOT: { own: 3, com: 6 }, SQUAD: { own: 4, com: 10 }, COM: ['log', 'stone', 'stone', 'fibre'], // what each takes from the stores; twice as much when players ask for it at once
    NEAR: 34, ROAD: 22, ALIVE: 60,         // calls reach this far from a full town, or from a road joined to one; seconds a squad stays out
    KING: 20, KINGHP: 1.5, SHIELD: [.7, .35], COURT: 13,
    // A world of kind 4 (Nick, 2026-12-30): four towns, one to a region, founded in a fixed order. Each has one bell and one night, a quest
    // giver who comes to its fire and a specialist who comes when the night is won. Towns gather nothing and send no help when a horn blows.
    V2: { ORD: [0, 2, 3, 1], DG: { 2: 0, 3: 1, 1: 2 },      // the region of the first, second, third and fourth town; which dungeon lies in a region
      LVL: [3, 7, 11, 15], WAVES: [3, 4, 4, 5], WAVE: [5, 6, 7, 8], EACH: [2, 3, 3, 3], HOLD: [6, 8, 10, 12], PAY: [60, 110, 170, 240], XP: [.6, .7, .8, .9], // the one night of each town, by its place in the order
      COME: 35, SPEC: 25,                                    // seconds from the fire to the quest giver, and from the night won to the specialist
      FORT: [10, 18, 28, 40, 55], FORTD: .25, FORTH: .3,     // heartwood for each level of the defences; what a level adds to their blows and to what they can take
      TEMPER: [4, 7, 11, 16, 22], BREW: 2, BREWN: 3, CARVE: [6, 14], RECUT: [4, 9] } // bluestone for each tempering; mirebloom for potions and how many; gravesalt to carve power into a thing, and to cut its powers anew
  };
  const V = A.V2, sh = l => l.map(([k, n]) => [k, n, 0, 1]), gear = (t, ...ks) => ks.map(k => [k + t, 1, 0, 1]);
  const CAST = [ // by the order of the towns: who gives its quests, who comes when its night is won, and what that one does and sells
    { giver: 'reeve', spec: 'woodcutter', title: 'Wright', svc: ['fortify'], shop: sh([['log', 20], ['plank', 24], ['stick', 20], ['fence', 10], ['door', 2], ['post', 2], ['stakes', 8], ['way', 3]]).concat(gear(1, 'bow', 'staff')) },
    { giver: 'warden', gtitle: 'Captain of the watch', spec: 'smith', title: 'Blacksmith', svc: ['temper', 'repair'], shop: sh([['bar', 6], ['iron_axe', 1], ['iron_pick', 1], ['iron_shovel', 1], ['thrower', 1], ['way', 3]]).concat(gear(2, 'blade', 'sceptre', 'staff', 'bow', 'helm', 'armor', 'boots')) },
    { giver: 'forager', gtitle: 'Guide of the Marsh', spec: 'pedlar', title: 'Apothecary', svc: ['brewh', 'brewm'], shop: sh([['hpot', 8], ['mpot', 8], ['bread', 6], ['petal', 4], ['way', 3]]) },
    { giver: 'keeper', gtitle: 'Keeper of the graves', spec: 'runewright', title: 'Rune carver', svc: ['carve', 'recut', 'seal'], shop: sh([['glim', 6], ['ring1', 1], ['amulet1', 1], ['beacon', 6], ['way', 5]]) }];
  const ACTQ = TOWN.QUESTS.filter(q => q.kind === 'act'), MINE = ['fortify', 'temper', 'brewh', 'brewm', 'carve', 'recut'];
  Object.assign(TOWN.VAL, { way: 10, post: 14, stakes: 3, thrower: 40, beacon: 8, church: 60 });
  const MATS = ['coin', 'log', 'stone', 'stick', 'fibre', 'pebble', 'berry', 'coal', 'ore', 'bar', 'clay', 'cloth', 'petal', 'glim', ...RAREKEY].map(k => I[k]), MAT = new Set(MATS);
  const LIKES = [['provisioner', 'woodcutter', 'forager', 'smith', 'innkeeper', 'apothecary', 'quarrier', 'warden', 'chandler', 'gravekeeper'], // who settles, in order, by region
    ['provisioner', 'gravekeeper', 'quarrier', 'smith', 'chandler', 'warden', 'apothecary', 'forager', 'woodcutter', 'innkeeper'],
    ['provisioner', 'quarrier', 'smith', 'woodcutter', 'warden', 'innkeeper', 'chandler', 'apothecary', 'forager', 'gravekeeper'],
    ['provisioner', 'forager', 'apothecary', 'woodcutter', 'chandler', 'innkeeper', 'smith', 'warden', 'quarrier', 'gravekeeper']];
  const STRIKE = [{ n: 'Arrow rain', d: 'Arrows fall on one spot for three seconds.' }, { n: 'Rune bolt', d: 'One great blow to the strongest foe there. It breaks the King’s shield.' }, { n: 'Great stone', d: 'A crushing blow that stuns everything it hits, even the King.' }, { n: 'Healing mist', d: 'Heals heroes standing in it and raises the fallen.' }];
  const SQUADS = [{ n: 'Archers', one: 'Archer', d: 'Four who shoot from behind you.', c: 4, hp: 1, dmg: 1, range: 7.5, cd: 1.3 }, { n: 'Bound dead', one: 'Bound dead', d: 'Six who swarm whatever is near.', c: 6, hp: .9, dmg: .8, range: 1.2, cd: .9 },
    { n: 'Shieldbearers', one: 'Shieldbearer', d: 'Three who draw the blows meant for you.', c: 3, hp: 3.2, dmg: .7, range: 1.3, cd: 1.2 }, { n: 'Menders', one: 'Mender', d: 'Two who heal you and raise the fallen.', c: 2, hp: 1.3, dmg: .5, range: 6, cd: 1.6 }];

  const tx = i => i % W, ty = i => Math.floor(i / W), inMap = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1, dist = (a, b, c, d) => Math.hypot(a - c, b - d);
  const four = [[1, 0], [-1, 0], [0, 1], [0, -1]], WAY = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  const actOf = h => h && h.town && h.town.h === h && h.town.act || null;
  const FIXED = ROLES.filter(r => r.fixed), BIT = { pedlar: 1, reeve: 2, keeper: 4 };
  const DEFS = { post: O.POST, thrower: O.THROWER, stakes: O.STAKES };
  const tell = (p, m) => p.send({ t: 'msg', m });
  const int = (v, a, b, d) => Number.isFinite(+v) ? clamp(Math.floor(+v), a, b) : d;

  // ---- the host's side ----
  class ActHost {
    constructor(tw, s) {
      this.tw = tw; this.h = tw.h; tw.act = this; this.R = REG; this.v2 = this.h.wild >= 4; this.def = 0;
      Object.assign(this, { seals: 0, done: 0, tried: -1, mask: 0, sg: null, king: null, units: [], late: [], beacons: new Set(), links: [], road: new Set(), arms: new Map(), slowT: 0, armT: 0, sentK: '', n: 1, ways: [] });
      for (let i = 0; i < N; i++) if (this.h.w.o[i] === O.WAY) this.h.set(i, 0); // a wayfire does not outlast the host that opened it
      this.F = null; tw.list[0].hidden = 1;
      for (const n of [...tw.folk.values()]) if (n.st === 'fixed') tw.folk.delete(n.id);
      tw.quests = tw.quests.filter(q => !['first', 'bring'].includes(TOWN.QUESTS[q.k].kind));
      for (const t of this.towns) this.outfit(t, null);
      if (s && typeof s === 'object') this.load(s);
      if (this.v2) { this.recast(); this.rebuild(); }
      this.homeSet();
    }
    get towns() { return this.tw.homes(); }
    outfit(t, v) { // what an act keeps for a town beside what town.js does
      t.k = this.R.at(t.x, t.y); v = v || {};
      t.store = {}; for (const id of MATS) { const n = +(v.g || {})[id]; if (n > 0 && Number.isFinite(n)) t.store[id] = Math.min(n, this.cap(t, id)); }
      t.over = Array.isArray(v.o) && v.o[0] > 0 ? { n: int(v.o[0], 1, 40, 8), lvl: int(v.o[1], 1, 40, 5), out: 0 } : null; t.pend = v.p ? 1 : 0; t.broken = [];
      for (const b of Array.isArray(v.b) ? v.b.slice(0, 600) : []) if (Array.isArray(b) && b[0] > 0 && b[0] < N && OBJ[b[1]]) t.broken.push([b[0] | 0, b[1] | 0]);
      t.shots = int(v.s, 0, A.SHOTS, 0); t.squad = v.q ? 1 : 0; t.shotT = 0; t.squadT = 0; t.cd = [0, 0]; t.num = t.num || int(v.n, 1, 4, this.towns.indexOf(t) + 1);
      t.came = int(v.c, 0, 3, 0); t.wonAt = 0; t.ch = int(v.h, 0, N - 1, 0); t.owe = []; for (const e of Array.isArray(v.w) ? v.w.slice(0, 6) : []) if (Array.isArray(e) && ITEMS[e[0]] && e[1] > 0) t.owe.push([e[0] | 0, int(e[1], 1, 20, 1)]);
    }
    save() {
      const g = t => { const o = {}; for (const k in t.store) if (t.store[k] >= .05) o[k] = +t.store[k].toFixed(1); return o; };
      return { seals: this.seals, done: this.done, tried: this.tried, mask: this.mask, ...(this.v2 ? { def: this.def } : null), bc: [...this.beacons], ln: this.links.map(l => [l.a, l.b, l.k, l.path.map(i => b36(i, 4)).join('')]),
        t: this.towns.map(t => ({ id: t.id, g: g(t), n: t.num, s: t.shots, q: t.squad, ...(this.v2 ? { c: t.came, ...(this.church(t) ? { h: t.ch } : null), ...(t.owe.length ? { w: t.owe } : null) } : null), ...(t.pend ? { p: 1 } : null), ...(t.over ? { o: [t.over.n, t.over.lvl] } : null), ...(t.broken.length ? { b: t.broken } : null) })) };
    }
    load(s) {
      this.seals = int(s.seals, 0, 7, 0); this.done = s.done ? 1 : 0; this.tried = int(s.tried, -1, 1e7, -1); this.mask = int(s.mask, 0, 7, 0); this.def = this.v2 ? int(s.def, 0, V.FORT.length, 0) : 0;
      for (const v of Array.isArray(s.t) ? s.t.slice(0, 4) : []) { const t = v && this.tw.town(v.id); if (t && !t.fixed) { t.num = 0; this.outfit(t, v); } }
      for (const i of Array.isArray(s.bc) ? s.bc.slice(0, 200) : []) if (Number.isInteger(i) && i > 0 && i < N && this.h.w.o[i] === O.BEACON) this.beacons.add(i);
      for (const l of Array.isArray(s.ln) ? s.ln.slice(0, 200) : []) {
        if (!Array.isArray(l) || typeof l[3] !== 'string') continue; const path = []; for (let k = 0; k + 4 <= l[3].length && k < 400; k += 4) { const i = parseInt(l[3].slice(k, k + 4), 36); if (i > 0 && i < N) path.push(i); }
        this.links.push({ a: l[0] | 0, b: l[1] | 0, k: int(l[2], 0, path.length, 0), path }); for (const i of path) this.road.add(i);
      }
      const first = this.first(); if (first && !this.v2) for (const r of FIXED) if (this.mask & BIT[r.key]) this.companion(r.key, false);
      for (const t of this.towns) { if (!t.over && !t.pend) this.mend(t, true); if (t.over) this.flee(t); }
      const p = this.towns.find(t => t.pend); if (p) this.sg = { t: p, on: 0 };
    }
    around(c) { const x = tx(c), y = ty(c), l = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) l.push(inMap(x + dx, y + dy) ? at(x + dx, y + dy) : -1); return l; } // the eight tiles round a church's middle
    room(c, old, more) { // may a church stand with its middle on c: nine clear tiles that belong to nobody (old: the tile of the church that is being moved)
      const w = this.h.w; for (const j of [c, ...this.around(c)]) { if (j < 0) return false; if (j === old) continue; const o = w.o[j]; if ((o && o !== O.TALL && o !== O.FLOWER && !(more && (o === O.BRANCH || o === O.PEBBLES || o === O.BUSH))) || isWater(w.g[j]) || this.tw.own.has(j)) return false; } return true; }
    shoo(c) { // nobody is left standing inside the walls
      const w = this.h.w, inside = e => { const j = at(Math.floor(e.x), Math.floor(e.y)); return w.o[j] === O.CHURCHP || w.o[j] === O.CHURCH; }, x = tx(c), y = ty(c);
      for (const p of this.h.players.values()) if (Math.abs(p.x - x - .5) < 2 && Math.abs(p.y - y - .5) < 2 && inside(p)) { const [fx, fy] = this.tw.freeNear(Math.floor(p.x), Math.floor(p.y)); p.x = fx + .5; p.y = fy + .5; p.tp = 1; p.send({ t: 'go', x: p.x, y: p.y }); }
      for (const n of this.tw.folk.values()) if (Math.abs(n.x - x - .5) < 2 && Math.abs(n.y - y - .5) < 2 && inside(n)) { const [fx, fy] = this.tw.freeNear(Math.floor(n.x), Math.floor(n.y)); n.x = fx + .5; n.y = fy + .5; }
    }
    settle(c) { for (const j of this.around(c)) if (j >= 0) this.h.set(j, O.CHURCHP); this.shoo(c); } // the walls go up round the middle
    unchurch(c) { for (const j of this.around(c)) if (j >= 0 && this.h.w.o[j] === O.CHURCHP && !this.around(j).some(k => k >= 0 && this.h.w.o[k] === O.CHURCH)) this.h.set(j, 0); } // the walls go when the middle has gone
    rebuild() { // churches from when they were one tile: each gets its walls where there is room, as near as can be. Where there is none it goes back to the town, to be handed to the next hero who comes by.
      const w = this.h.w, had = []; for (let i = 0; i < N; i++) { if (w.o[i] === O.CHURCHP && !this.around(i).some(j => j >= 0 && w.o[j] === O.CHURCH)) this.h.set(i, 0); else if (w.o[i] === O.CHURCH) had.push(i); }
      for (const i of had) {
        if (this.around(i).every(j => j >= 0 && w.o[j] === O.CHURCHP)) continue;
        for (const j of this.around(i)) if (j >= 0 && w.o[j] === O.CHURCHP) this.h.set(j, 0);
        const t = this.towns.find(t => t.ch === i), x = tx(i), y = ty(i);
        const c = [i, ...this.around(i)].filter(j => j >= 0).sort((a, b) => dist(x, y, tx(a), ty(a)) - dist(x, y, tx(b), ty(b))).find(c => this.room(c, i, true) && (!t || Math.max(Math.abs(tx(c) - t.x), Math.abs(ty(c) - t.y)) >= 3));
        if (c === undefined) { if (t) { this.h.set(i, 0); t.ch = 0; t.owe.push([I.church, 1]); } continue; }
        if (c !== i) this.h.set(i, 0); for (const j of this.around(c)) if (w.o[j]) this.h.set(j, 0); this.h.set(c, O.CHURCH); if (t) t.ch = c; this.settle(c);
      }
    }
    church(t) { return t && t.ch > 0 && this.h.w.o[t.ch] === O.CHURCH ? t.ch : 0; } // the tile of a town's church, while it stands
    nearChurch(p, t, r) { const c = this.church(t); return !!c && dist(p.x, p.y, tx(c) + .5, ty(c) + .5) <= (r || 4.5); }
    raise(p, t, i) { // a church has been set down beside a town's fire
      t.ch = i; this.say(t.size > 2 ? `${p.name} built the church of ${t.name}.` : `${p.name} built the church of ${t.name}. Its bell can be rung now.`);
      this.h.dirty = true; this.chain(); this.tellAll(true); this.resheet(true);
    }
    wake(p) { // a fallen hero with no bed or bedroll laid wakes at the church of the region they fell in
      const o = p.spawn ? this.h.w.o[p.spawn] : 0, k = this.R.at(clamp(Math.floor(p.x), 0, W - 1), clamp(Math.floor(p.y), 0, H - 1)); if (o === O.ROLL || o === O.BED || (p.bed && this.h.w.o[p.bed] === O.BED)) return null;
      const t = this.towns.find(t => t.k === k && !t.over && this.church(t)); if (!t) return null;
      const c = t.ch, j = this.tw.spot(tx(c) + 2, ty(c), 4, null), [x, y] = j >= 0 ? [tx(j), ty(j)] : this.tw.freeNear(tx(c) + 2, ty(c)); /* before its door */ return [x + .5, y + .5, t];
    }
    first() { return this.towns.find(t => t.num === 1) || this.towns[0] || null; }
    homeSet() { const f = this.first(); this.h.home = f ? at(f.x, f.y) : -1; }
    people() { return [...this.h.players.values()]; }
    say(m) { this.tw.say(m); }
    cap(t, id) { return id === I.coin ? A.CAPS : RARES.includes(id) ? A.CAPR[t.size] : A.CAP[t.size]; }

    // ---- founding ----
    canFound(i) {
      const w = this.h.w, x = tx(i), y = ty(i), k = this.R.at(x, y), R = T.R, all = this.towns;
      if (this.v2) { // one town to each region, in the order the quests lead: nothing is lit before its time
        const n = all.length, prev = this.byNum(n), want = V.ORD[n];
        if (n >= 4) return 'Four towns are all this land can keep.';
        if (n && !this.mayFound(n + 1)) { const g = this.giverOf(prev); return prev.size < 3 ? `Not yet. First ring the bell of ${prev.name} and hold its night.` : `Not yet. ${g ? g.name : 'The quest giver'} of ${prev.name} has work for you before the next fire.`; }
        if (n && k !== want) return `The next fire belongs in ${REGIONS[want].name}. ${this.giverOf(prev) ? this.giverOf(prev).name : 'The quest giver'} marked the place on your map.`;
      } else
      if (all.length >= A.MAX) return 'Three towns are all this land can keep.';
      if (this.sg || all.some(t => t.over)) return 'Not while a town is under attack or overrun.';
      if (!all.length && !this.h.gentle(x + .5, y + .5)) return 'Light the first fire in the calm land, near where you woke.';
      if (all.some(t => t.k === k)) return `There is a town in ${REGIONS[k].name} already. Carry the fire to another region.`;
      if (all.length && !k) return 'The Forest is for the first town. Carry the fire to another region.';
      if (all.some(t => dist(x, y, t.x, t.y) < A.APART)) return 'Too close to another town. Carry the fire further out.';
      if (dist(x, y, w.boss[0], w.boss[1]) < T.COURT) return 'Nothing will settle this close to the King’s court.';
      if (w.sites.some(s => dist(x, y, s[0], s[1]) < T.RUIN - 1)) return 'Too close to the old stones. Folk will not sleep beside a ruin.';
      if ((this.h.mouths || []).some(m => m && dist(x, y, m[0], m[1]) < T.RUIN)) return 'Too close to a way down into the dark. Folk will not sleep beside one.';
      if (x < R + 2 || y < R + 2 || x > W - R - 3 || y > H - R - 3) return 'Too close to the edge of the world.';
      let land = 0, n = 0; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R) { n++; if (!isWater(w.g[at(x + dx, y + dy)])) land++; }
      return land < n * A.LAND ? 'There is too little open ground here for a town to grow.' : '';
    }
    found(p, i) {
      const tw = this.tw, x = tx(i), y = ty(i), used = new Set(tw.list.map(t => t.name)); let name = this.towns.length ? '' : NAME; used.delete(NAME);
      for (let k = 0; k < TOWN.NAMES.length && (!name || used.has(name)); k++) name = TOWN.NAMES[(Math.floor(hash(x, y, this.h.w.seed) * TOWN.NAMES.length) + k) % TOWN.NAMES.length];
      const t = tw.blank(tw.nextT++, name, x, y); tw.list.push(t); tw.own.set(i, t.id); t.num = this.towns.length; this.outfit(t, null); if (this.v2) for (let dy = -5; dy <= 5 && !t.ch; dy++) for (let dx = -5; dx <= 5; dx++) { const j = at(x + dx, y + dy); if (inMap(x + dx, y + dy) && this.h.w.o[j] === O.CHURCH && dist(x, y, x + dx, y + dy) <= 5.5 && !this.towns.some(o => o.ch === j)) { t.ch = j; break; } } t.next = tw.clock + (this.v2 ? 5 : t.num === 1 ? 70 : 30);
      t.jobs.push({ plot: -1, soft: 1, steps: tw.squareSteps(t, 2.3), k: 0, tries: 0 });
      this.say(`${p ? p.name : 'Someone'} lit a fire in ${REGIONS[t.k].name}. The camp of ${t.name} is founded.`);
      for (const q of tw.quests) if (TOWN.QUESTS[q.k].kind === 'found' && t.num > 1) tw.ready(q);
      tw.story.first = 1; this.homeSet(); tw.sendTowns(); tw.sendQuests(); this.h.dirty = true; this.tellAll(true); return t;
    }
    dissolve(t, p) {
      const tw = this.tw, i = at(t.x, t.y); if (t.num < this.towns.length) return tell(p, 'It cannot be moved now that there are other towns.');
      if (this.v2 && (t.size > 2 || t.pend || t.over)) return tell(p, t.size > 2 ? `${t.name} has held its night. Its fire stays.` : 'Not now.');
      if (this.v2) { tw.quests = tw.quests.filter(q => q.town !== t.id); tw.sendQuests(); }
      if (addTo(p.inv, t.num === 1 ? I.hearth : I.vigil, 1)) return tell(p, 'Your bag is full.');
      const sv = Math.floor(t.store[I.coin] || 0); if (sv) { const left = addTo(p.inv, I.coin, sv); if (left) this.h.dropNear(p, [I.coin, left], 0, p); tell(p, `You take the ${sv} silver from its store.`); } // silver is never lost with a fire
      for (const n of tw.folkOf(t)) tw.folk.delete(n.id); if (t.num === 1) this.mask = 0;
      tw.own.delete(i); tw.list = tw.list.filter(o => o !== t); this.h.set(i, 0); this.h.inv(p); this.homeSet();
      this.say(`The fire of ${t.name} has been put out.`); tw.sendTowns(); tw.sendFolk(); this.tellAll(true);
    }
    companion(key, walk, town, off) { // Ceckard Dain, Old Brannoch and Sister Ysolde, who live by the first town's fire. In a world of kind 4: anyone who stands by a town's fire and has no house
      const tw = this.tw, t = town || this.first(), r = ROLES[ROLE[key]], id = r.fixed ? FIXED.indexOf(r) + 1 : tw.nextN++, fx = off || r.fixed, px = t.x + fx[0], py = t.y + fx[1];
      const n = { id, town: t.id, role: r.i, name: r.names[0], x: 0, y: 0, a: 1.57, plot: -1, st: 'fixed', path: [], mark: 0, at: -1, post: at(px, py) };
      let i = tw.spot(px, py, 9, n); if (i < 0) { const [x, y] = tw.freeNear(px, py); i = at(x, y); }
      n.x = tx(i) + .5; n.y = ty(i) + .5; n.at = i; n.a = Math.atan2(t.y + .5 - n.y, t.x + .5 - n.x); tw.folk.set(id, n); if (!this.v2) this.mask |= BIT[key]; else this.titles();
      if (!walk) return;
      const from = tw.edge(t, i); if (from >= 0 && from !== i) { n.x = tx(from) + .5; n.y = ty(from) + .5; tw.walk(n, i, t); }
      this.say(`${n.name} the ${(n.title || r.title).toLowerCase()} has come to ${t.name}.`); tw.sendFolk(); this.h.dirty = true;
    }
    // ---- a world of kind 4: the two who live in each town ----
    byNum(n) { return this.towns.find(t => t.num === n) || null; }
    castOf(n) { const t = this.tw.town(n.town), c = t && CAST[t.num - 1], key = ROLES[n.role].key; return !c ? null : key === c.giver ? { giver: 1, title: c.gtitle } : key === c.spec ? c : null; }
    one(t, key) { return this.tw.folkOf(t).find(n => ROLES[n.role].key === key) || null; }
    giverOf(t) { const c = t && CAST[t.num - 1]; return c ? this.one(t, c.giver) : null; }
    titles() { for (const n of this.tw.folk.values()) { const c = this.castOf(n); if (c && c.title) n.title = c.title; } }
    recast() { // after a save is opened: whoever had come and has no house stands by the fire again
      for (const t of this.towns) { const c = CAST[t.num - 1]; if (!c) continue; [c.giver, c.spec].forEach((key, k) => { if (t.came & 1 << k && !this.one(t, key)) this.companion(key, false, t, k ? [-2, 2] : [1, 2]); }); }
      this.titles();
    }
    arrive(t, key, bit) {
      const tw = this.tw, r = ROLES[ROLE[key]];
      if (r.bld && (t.tried | 0) < 3) { const L = tw.findPlot(t, r.bld); if (!L) { t.tried = (t.tried | 0) + 1; t.next = tw.clock + 15; return; } tw.settle(t, r, L); this.titles(); tw.sendFolk(); }
      else this.companion(key, true, t, bit > 1 ? [-2, 2] : [1, 2]); // no house, or nowhere to build one: they stand by the fire
      t.came |= bit; t.tried = 0; this.h.dirty = true;
    }
    consider2(t) {
      const tw = this.tw, c = CAST[t.num - 1]; if (tw.clock < t.next || t.over || (this.sg && this.sg.on && this.sg.t === t)) return; t.next = tw.clock + 5;
      if (!c || t.jobs.some(j => j.plot >= 0)) return;
      const lost = tw.folkOf(t).find(n => n.plot < 0 && n.st === 'idle'); if (lost) { const L = tw.findPlot(t, ROLES[lost.role].bld); if (L) return tw.settle(t, ROLES[lost.role], L, lost); }
      if (!(t.came & 1)) { if (tw.clock - t.born > V.COME) this.arrive(t, c.giver, 1); }
      else if (!(t.came & 2) && t.size > 2 && tw.clock > (t.wonAt || 0) + V.SPEC) this.arrive(t, c.spec, 2);
    }
    // ---- the line of quests. Everything is read from how the world stands, so nothing can be skipped, taken twice or lost ----
    mayFound(n) { return n < 2 || !!this.tw.story[n > 2 ? `a${n - 1}seal` : 'a1bell']; } // the town before has done what its giver asked
    pre(q, t) { const st = this.tw.story, n = q.n; if (!(t.came & 1)) return false; return q.what === 'church' ? t.size < 3 && !st[`a${n}bell`] && !this.tw.quests.some(o => TOWN.QUESTS[o.k].key === `a${n}bell`) : q.what === 'bell' ? !!st[`a${n}church`] || t.size > 2 || !!t.pend : q.what === 'seal' || q.what === 'road' ? !!st[`a${n}bell`] : q.what === 'next' ? this.mayFound(n + 1) : !!st[`a${n}seal`]; }
    met(q, t) { return q.what === 'church' ? !!this.church(t) : q.what === 'bell' ? t.size > 2 : q.what === 'seal' ? !!(this.seals & 1 << V.DG[t.k]) : q.what === 'next' ? !!this.byNum(q.n + 1) : q.what === 'road' ? this.net(t).includes(this.byNum(q.n - 1)) : !!this.done; }
    goalOf(q, t) { // where the quest sends you
      const d = V.DG[t.k], m = (this.h.mouths || [])[d], o = this.byNum(q.n - 1);
      return q.what === 'seal' ? (m ? [m[0], m[1]] : [0, 0]) : q.what === 'next' ? this.R.town[V.ORD[q.n]].map(Math.floor) : q.what === 'king' ? this.R.court.map(Math.floor) : q.what === 'road' && o ? [o.x, o.y] : [t.x, t.y];
    }
    // What a town's quest giver would ask of you now. Nothing starts by itself: you talk to them and accept, and you talk to them to hand it in.
    offers2(t, role) {
      const c = t && CAST[t.num - 1], out = []; if (!c || role.key !== c.giver || t.over || !(t.came & 1)) return out;
      for (const tpl of ACTQ) { if (tpl.n !== t.num || this.tw.story[tpl.key] || this.tw.quests.some(q => q.k === tpl.i) || !this.pre(tpl, t)) continue; const [x, y] = this.goalOf(tpl, t); out.push([tpl.i, [], x, y]); }
      return out;
    }
    accept2(p, n, k) {
      const tw = this.tw, t = tw.town(n.town), tpl = TOWN.QUESTS[k], o = this.offers2(t, ROLES[n.role]).find(o => o[0] === k); if (!o) return;
      const q = { id: tw.nextQ++, k, town: t.id, st: 1, prog: 0, need: 1, a: [], x: o[2], y: o[3], s: 0, npc: 0 }; tw.quests.push(q); this.h.dirty = true;
      if (tpl.give) { t.owe.push(...tpl.give.map(([k, n]) => [I[k], n])); this.handOver(p, t); }
      this.say(`${p.name} takes up ${n.name}’s quest: ${tpl.title}.`); this.chain(); tw.questTick(); tw.sendQuests();
    }
    giverFor(q) { // who a quest is handed in to: the one who asked, but word of a new fire goes to whoever answered it
      const tpl = TOWN.QUESTS[q.k], t = tpl.what === 'next' ? this.byNum(tpl.n + 1) : this.tw.town(q.town); return t ? this.giverOf(t) : null;
    }
    chain() { // what has been done is marked ready, to be handed in
      const tw = this.tw; let sent = false;
      for (const q of tw.quests) {
        const tpl = TOWN.QUESTS[q.k]; if (tpl.kind !== 'act') continue; const t = this.byNum(tpl.n); if (!t) continue; const met = this.met(tpl, t);
        if (q.st === 1 && met) { if (tpl.what === 'next') { const o = this.byNum(tpl.n + 1); q.x = o.x; q.y = o.y; q.st = 2; this.say(`“${tpl.title}” is done. Someone will come to the new fire. Speak to them.`); sent = true; } else tw.ready(q); }
        else if (q.st === 2 && !met) { q.st = 1; [q.x, q.y] = this.goalOf(tpl, t); sent = true; } // the new fire was put out again
      }
      for (const t of this.towns) if (t.owe.length) { const p = this.by(t, 4.5); if (p) this.handOver(p, t); } // owed from before quests were taken by talking
      if (sent) tw.sendQuests();
    }
    by(t, r) { const g = this.giverOf(t); if (!g) return this.people()[0] || null; return this.people().find(p => !p.dead && dist(p.x, p.y, g.x, g.y) < r) || null; } // a hero who has come to the town's giver
    handOver(p, t) { // what the giver had for you
      const g = this.giverOf(t), names = t.owe.map(([id, n]) => `${n > 1 ? n + ' ' : 'a '}${ITEMS[id].name.toLowerCase()}${n > 1 ? 's' : ''}`);
      if (t.owe.some(e => e[0] === I.church)) tell(p, `The church of ${t.name} had no room for its new walls. Set it down again, on clear ground three steps wide.`);
      for (const [id, n] of t.owe) { const left = addTo(p.inv, id, n); if (left) this.h.dropNear(p, [id, left], 0, p); }
      t.owe = []; this.h.inv(p); this.h.dirty = true; tell(p, `${g ? g.name : 'They'} hand${g ? 's' : ''} you ${names.join(' and ')}.`);
    }
    finishQ(q) { // everyone in the world shares the reward, wherever they are
      const tw = this.tw, h = this.h, tpl = TOWN.QUESTS[q.k]; tw.quests = tw.quests.filter(o => o !== q); tw.story[tpl.key] = 1;
      for (const p of (h.everyone || h.players).values()) {
        const H = p.realm || h, left = addTo(p.inv, I.coin, tpl.silver); if (left) H.dropNear(p, [I.coin, left], 0, p);
        if (tpl.gear) H.dropNear(p, rollItem(p.lvl, p.c.mf, p.cls, 2, tpl.gear), 0, p);
        H.inv(p); H.gain(p, Math.round(need(p.lvl) * tpl.xp));
      }
      this.say(`Quest done: ${tpl.title}.`); tw.sendQuests(); h.dirty = true;
    }
    asking() { // the giver with the next step of the main line to offer: [name, town id], for the corner of the screen
      for (const t of this.towns) { const g = this.giverOf(t); if (g && this.offers2(t, ROLES[g.role]).some(o => !TOWN.QUESTS[o[0]].side)) return [g.name, t.id]; } return 0;
    }
    marks() { for (const t of this.towns) { const g = this.giverOf(t); if (g) g.mark = (t.owe.length || this.offers2(t, ROLES[g.role]).length ? 1 : 0) | (this.tw.quests.some(q => q.st === 2 && TOWN.QUESTS[q.k].kind === 'act' && this.giverFor(q) === g) ? 2 : 0); } }
    tab(name, t) { return this.v2 ? V[name][t.num - 1] : A[name][t.size]; } // a number of the attack on this town
    lvlOf(t) { return this.v2 ? V.LVL[t.num - 1] : A.LVL[t.k][t.size]; }
    // ---- what the specialists do, for the one thing found in their region ----
    svcInfo() { return [this.def]; }
    service(p, n, what, i) { // true: it was one of theirs, and is dealt with
      if (!MINE.includes(what)) return false;
      const h = this.h, t = this.tw.town(n.town), s = slotNo(i) && p.inv[i] ? p.inv[i] : null, it = s && ITEMS[s[0]], q = s && s[3] ? s[3][0] : 0;
      const pay = (id, k) => { // from the bag first, then from the town's store
        const mine = countOf(p.inv, id), st = t && !t.over ? this.have(t, id) : 0; if (mine + st < k) { tell(p, `That takes ${k} ${ITEMS[id].name.toLowerCase()}. You have ${mine + st}.`); return false; }
        takeFrom(p.inv, id, Math.min(k, mine)); if (k > mine) this.spend(t, id, k - mine); return true;
      };
      const meta = () => { const m = s[3] ? s[3].slice() : [0, 1, 0, []]; m[3] = m[3].slice(); return m; }, done = slot => { p.inv[i] = slot; p.send({ t: 'made', id: slot[0], n: 1, name: itemName(slot) }); };
      if (what === 'fortify') {
        if (this.def >= V.FORT.length) return tell(p, 'They are as strong as I can make them.'), true; if (!pay(I.heart, V.FORT[this.def])) return true;
        this.def++; this.say(`${n.name} strengthens every defence in every town. They are at level ${this.def} of ${V.FORT.length} now.`); this.tellAll(true);
      } else if (what === 'temper') {
        if (!it || !it.gear || !(it.dmg || it.arm)) return tell(p, 'Bring me a weapon or a piece of armour.'), true; const k = plusOf(s);
        if (k >= V.TEMPER.length) return tell(p, 'It will take no more. Any harder and it breaks.'), true; if (!pay(I.blue, V.TEMPER[k])) return true;
        const m = meta(); m[4] = m[4] || 0; m[5] = k + 1; done([s[0], 1, 0, m]);
      } else if (what === 'brewh' || what === 'brewm') {
        const out = what === 'brewh' ? I.hpot : I.mpot, trial = copyInv(p.inv); if (addTo(trial, out, V.BREWN)) return tell(p, 'Your bag is full.'), true; if (!pay(I.mire, V.BREW)) return true;
        addTo(p.inv, out, V.BREWN); p.send({ t: 'made', id: out, n: V.BREWN });
      } else if (what === 'carve') {
        if (!it || !it.gear || q > 1) return tell(p, q > 1 ? 'It holds all the power it can.' : 'Bring me arms, armour or a ring.'), true; if (!pay(I.salt, V.CARVE[q])) return true;
        const m = meta(); done(reroll([s[0], 1, 0, m], q + 1, clamp(Math.max(m[1] | 0, p.lvl - 1), 1, MAXLVL)));
      } else if (what === 'recut') {
        if (!it || !it.gear || q < 1 || q > 2) return tell(p, 'Bring me a thing with power in it. Not a relic. Those have made up their minds.'), true; if (!pay(I.salt, V.RECUT[q - 1])) return true;
        done(reroll(s, q, s[3][1]));
      }
      h.inv(p); h.dirty = true; this.stores(); this.resheet(false); this.tw.talk(p, n); return true;
    }
    consider(t) { // settlers come one after another until the town holds as many as its size allows
      const tw = this.tw; if (this.v2) return this.consider2(t); if (tw.clock < t.next || t.over || (this.sg && this.sg.on && this.sg.t === t)) return; t.next = tw.clock + 5;
      if (t.jobs.some(j => j.plot >= 0)) return;
      const lost = tw.folkOf(t).find(n => n.plot < 0 && n.st === 'idle'); if (lost) { const L = tw.findPlot(t, ROLES[lost.role].bld); if (L) return tw.settle(t, ROLES[lost.role], L, lost); }
      const grown = t.plots.filter(p => !ROLES[p.role].rescue).length; if (grown >= A.FOLK[t.size]) return;
      if (grown && tw.clock < t.last + A.WAIT) return;
      const key = LIKES[t.k].find(k => !t.plots.some(p => p.role === ROLE[k])); if (!key) return;
      const L = tw.findPlot(t, ROLES[ROLE[key]].bld); if (!L) { t.next = tw.clock + 30; return; } tw.settle(t, ROLES[ROLE[key]], L);
    }

    // ---- stores: what towns gather, shared along finished roads ----
    net(t) { // the towns joined to this one, itself first
      const seen = new Set([t]), q = [t]; if (t.size < 1) return q;
      const by = new Map(); for (const l of this.links) if (l.k >= l.path.length) for (const [a, b] of [[l.a, l.b], [l.b, l.a]]) { if (!by.has(a)) by.set(a, []); by.get(a).push(b); }
      const walk = [at(t.x, t.y)], done = new Set(walk);
      for (let k = 0; k < walk.length; k++) for (const j of by.get(walk[k]) || []) if (!done.has(j)) { done.add(j); walk.push(j); const o = this.towns.find(o => at(o.x, o.y) === j); if (o && o.size && !seen.has(o)) { seen.add(o); q.push(o); } }
      return q;
    }
    have(t, id) { return this.net(t).reduce((n, o) => n + Math.floor(o.store[id] || 0), 0); }
    spend(t, id, n) { for (const o of this.net(t)) { const k = Math.min(n, Math.floor(o.store[id] || 0)); if (k) { o.store[id] -= k; n -= k; } if (!n) break; } }
    put(t, id, n) { for (const o of this.net(t)) { const k = Math.min(n, Math.max(0, Math.floor(this.cap(o, id) - (o.store[id] || 0)))); if (k > 0) { o.store[id] = (o.store[id] || 0) + k; n -= k; } if (!n) break; } return n; } // returns what did not fit
    gather(dt) { if (this.v2) return; for (const t of this.towns) if (!t.over) for (const [k, r] of Object.entries(A.GATHER[t.k])) { const id = I[k], top = this.cap(t, id), was = t.store[id] || 0; if (was < top) t.store[id] = Math.min(top, was + r[t.size] / 60 * dt); } }
    inTown(p) { return this.h.players.has(p.key) ? this.towns.find(t => !t.over && dist(p.x, p.y, t.x + .5, t.y + .5) <= T.R) || null : null; } // the town whose store this hero may craft from
    stores() { // each hero is told what the store of the town they stand in holds, so the Craft page can count it
      for (const p of this.h.players.values()) { const t = this.inTown(p), g = t ? MATS.map(id => [id, this.have(t, id)]).filter(e => e[1]) : [], k = t ? t.id + JSON.stringify(g) : ''; if (k === p.stK) continue; p.stK = k; p.send({ t: 'astore', id: t ? t.id : 0, g }); }
    }
    cost(t) { // what the next growth takes: [[item, count], ...]
      return []; // growing costs nothing but the fight (Nick, 2026-12-30). The numbers stay in A.COST in case that changes
      const m = A.MORE[t.num - 1] || 1.5;
      return Object.entries(A.COST[t.size]).map(([k, n]) => [k === 'own' ? RARES[t.k] : k === 'other' ? I[A.OTHER[t.k]] : I[k], Math.round(n * m)]);
    }
    stands(t) { const c = { post: 0, thrower: 0, stakes: 0 }, w = this.h.w, R = T.R; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R && inMap(t.x + dx, t.y + dy)) { const o = w.o[at(t.x + dx, t.y + dy)]; if (o === O.POST) c.post++; else if (o === O.THROWER) c.thrower++; else if (o === O.STAKES) c.stakes++; } return c; }

    // ---- the bell ----
    bell(p, t, now, atC) {
      if (t.size > 2) return tell(p, `${t.name} guards itself now.`);
      if (this.king) return tell(p, 'Not while the King is awake.');
      const over = this.towns.find(o => o.over); if (over) return tell(p, `${over.name} is overrun. Take it back first.`);
      if (this.sg && this.sg.t !== t) return tell(p, `The bell of ${this.sg.t.name} has been rung already. One fight at a time.`);
      if (this.v2 && !this.sg) { // the bell hangs in the church, and is rung there
        if (!this.church(t)) return tell(p, `${t.name} has no bell yet. Build a church near its fire first.`);
        if (!atC) return tell(p, 'The bell hangs in the church. Ring it there.');
      }
      if (!this.sg) {
        // nothing is asked for: whether the town and its heroes are ready is for the players to judge (Nick)
        t.pend = 1; this.sg = { t, on: 0 }; if (this.church(t)) this.h.fx.push(['bell', r32(tx(t.ch) + .5), r32(ty(t.ch) + .5)]); this.say(`${p.name} rang the bell of ${t.name}. The dead will come tonight.`);
      } else if (this.sg.on) return;
      if (now && (!isNight(this.h.t) || this.h.t > .88)) { this.h.t = .645; this.say('The sky goes dark. The dead have heard the bell.'); }
      this.h.dirty = true; this.tellAll(true);
    }
    // ---- an attack on a town ----
    field(t) { // how far every tile round a town is from its fire, for monsters: walls and houses count as slow going, water as none at all
      const w = this.h.w, R = T.R + 14, f = new Map(), fire = at(t.x, t.y), B = [[fire]]; f.set(fire, 0); let n = 0;
      for (let d = 0; d < B.length; d++) for (const i of B[d] || []) {
        if (f.get(i) !== d) continue;
        for (const [dx, dy] of four) {
          const x = tx(i) + dx, y = ty(i) + dy, j = at(x, y); if (!inMap(x, y) || Math.abs(x - t.x) > R || Math.abs(y - t.y) > R || isWater(w.g[j])) continue;
          const o = w.o[j], D = OBJ[o], c = !D || !D.solid ? 1 : D.hard === Infinity || o === O.CHEST || o === O.CHURCH || o === O.CHURCHP ? 0 : this.tw.own.has(j) ? 16 : 7; if (!c) continue;
          const e = d + c; if (f.has(j) && f.get(j) <= e) continue; f.set(j, e); (B[e] || (B[e] = [])).push(j); n++;
        }
      }
      return f;
    }
    begin() {
      const s = this.sg, t = s.t, n = Math.max(1, this.people().length), lvl = this.lvlOf(t);
      Object.assign(s, { on: 1, wave: 0, waves: this.tab('WAVES', t), lvl, max: (A.HEART + A.HEARTL * lvl) * (1 + .2 * (n - 1)), nextAt: performance.now() + 4000, f: this.field(t), fAt: 0, hp: new Map(), start: performance.now(), a: Math.random() * 6.283, n }); s.heart = s.max;
      for (const o of this.towns) if (o.size > 2) { o.shots = Math.max(1, o.shots); o.squad = 1; }
      this.say(`The attack on ${t.name} begins!`); this.tellAll(true);
    }
    wave(s, now) {
      const t = s.t, h = this.h, step = this.v2 ? t.num - 1 : t.size, last = s.wave + 1 >= s.waves, count = this.tab('WAVE', t) + this.tab('EACH', t) * (Math.max(1, this.people().length) - 1) + s.wave, turn = s.a + (s.wave ? (Math.random() - .5) * 3 : 0);
      const near = []; for (const [i, d] of s.f) { const r = dist(tx(i), ty(i), t.x, t.y); if (r > 19 && r < 27 && d < 90 && !solidAt(h.w, tx(i), ty(i)) && adiff(Math.atan2(ty(i) - t.y, tx(i) - t.x), turn) < .6) near.push(i); }
      const from = near.length ? near : [...s.f.keys()].filter(i => dist(tx(i), ty(i), t.x, t.y) > 17 && !solidAt(h.w, tx(i), ty(i)));
      s.wave++; s.nextAt = now + 50000; if (last) s.lastAt = now; if (!from.length) return;
      const c = from[rnd(from.length)], close = from.filter(i => dist(tx(i), ty(i), tx(c), ty(c)) < 5);
      for (let k = 0; k < count; k++) {
        const i = close[rnd(close.length)], boss = last && !k && step > 0, kind = boss || (step && k % 7 === 6) ? 5 : this.R.kind(t.x, t.y, 1, Math.random());
        const m = h.spawn(kind, tx(i) + .5, ty(i) + .5, s.lvl + (boss ? 1 : 0), { siege: t.id, keep: 1, ...(boss || (last && k === 1) ? { elite: 1, aff: 1 + rnd(2) } : null) }); h.fx.push(['rise', r32(m.x), r32(m.y)]);
      }
      this.say(`${last ? 'The last of them come' : s.wave > 1 ? 'More come' : 'They come'} from the ${WAY[Math.round(((turn % 6.283) + 6.283) / .7854) % 8]}.`); this.tellAll(true);
    }
    hitThing(i, d) { // a monster hacks at whatever stands in its way. What falls is put back when the fight is over
      const s = this.sg, o = this.h.w.o[i], D = OBJ[o]; if (!o || !D || D.hard === Infinity || o === O.CHEST) return;
      const base = o === O.STONEWALL ? 110 : o === O.BRICKWALL ? 170 : o === O.WOODWALL || o === O.DOOR ? 55 : o === O.POST || o === O.THROWER ? 80 : o === O.STAKES ? 40 : 45, hp = (s.hp.has(i) ? s.hp.get(i) : base * (1 + .18 * s.lvl) * (1 + V.FORTH * this.def)) - d;
      this.h.fx.push(['nova', r32(tx(i) + .5), r32(ty(i) + .5), 5, 6]); if (hp > 0) return s.hp.set(i, hp);
      s.hp.delete(i); s.t.broken.push([i, o]); const g = this.h.grow.get(i); this.h.grow.delete(i); this.h.set(i, 0); if (g) s.t.regrow = [...(s.t.regrow || []), [i, g]]; s.fAt = 0;
    }
    mend(t, force) { // everything broken in a fight goes back where it stood
      t.broken = t.broken.filter(([i, o]) => { if (this.h.w.o[i]) return false; if (!force && OBJ[o].solid && this.h.busy(i)) return true; this.h.set(i, o); return false; });
      for (const [i, g] of t.regrow || []) if (this.h.w.o[i] === O.BUSH || this.h.w.o[i] === O.SAPLING) this.h.grow.set(i, g); t.regrow = null;
    }
    siege(dt, now) {
      const s = this.sg, h = this.h; if (!s) return; const t = s.t;
      for (const p of this.people()) p.slept = false; // nobody sleeps through this
      if (!s.on) { if (isNight(h.t) && h.t < .9 && h.players.size) this.begin(); return; }
      if (h.t > .93 || h.t < .6) h.t = .93; // the night lasts as long as the fight
      if (now - s.fAt > 1500) { s.fAt = now; s.f = this.field(t); }
      const left = h.mobs.filter(m => m.siege === t.id && !m.gone); s.left = left.length;
      if (s.heart <= 0) return this.lose(s, left);
      if (s.wave < s.waves && (now > s.nextAt || (s.wave && left.length <= 1))) return this.wave(s, now);
      if (s.wave >= s.waves && !left.length) return this.win(t, false);
      if (s.lastAt && now - s.lastAt > 200000) for (const m of left) { m.gone = 1; h.fx.push(['die', r32(m.x), r32(m.y), m.kind]); } // stragglers that never found the way in go back to the dark
    }
    lose(s, left) {
      const t = s.t, hold = this.tab('HOLD', t); this.sg = null; t.pend = 0; t.over = { n: Math.max(hold, Math.min(left.length, hold + 4)), lvl: s.lvl, out: 1 }; let n = t.over.n;
      for (const m of left) if (n-- > 0) { m.siege = 0; m.hold = t.id; } else m.gone = 1;
      this.holders(t, Math.max(0, n)); this.flee(t); this.tw.stock.clear();
      this.say(`${t.name} is overrun. Kill everything that holds it and the town is yours again.`); this.h.dirty = true; this.homeSet(); this.tw.sendTowns(); this.tellAll(true);
    }
    holdSpots(t) { const c = []; for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) { const x = t.x + dx, y = t.y + dy; if (Math.abs(dx) + Math.abs(dy) > 1 && inMap(x, y) && !solidAt(this.h.w, x, y) && this.h.w.g[at(x, y)] !== G.FLOOR) c.push([x, y]); } return c; } // open ground about the fire of a lost town
    holders(t, n) { // the ones who hold a lost town stand about its fire
      const c = this.holdSpots(t);
      for (let k = 0; k < n && c.length; k++) { const [x, y] = c[rnd(c.length)]; this.h.spawn(k ? this.R.kind(t.x, t.y, 1, Math.random()) : 5, x + .5, y + .5, t.over.lvl, { hold: t.id, keep: 1, ...(k ? null : { elite: 1, aff: 1 }) }); }
    }
    held(t) { // they are only on the map while someone is near, and never more of them than were left
      const h = this.h, here = h.mobs.filter(m => m.hold === t.id && !m.gone), d = this.people().reduce((n, p) => Math.min(n, dist(p.x, p.y, t.x, t.y)), 999);
      if (t.over.out && d > 48) { t.over.n = Math.max(1, here.length); for (const m of here) m.gone = 1; t.over.out = 0; } else if (!t.over.out && d < 34) { t.over.out = 1; this.holders(t, t.over.n); return; }
      if (t.over.out && here.length) t.over.n = here.length; else if (t.over.out && !here.length && d < 34) this.win(t, true);
    }
    win(t, back) {
      const h = this.h, tw = this.tw, step = this.v2 ? t.num - 1 : t.size, pay = this.tab('PAY', t), xp = this.tab('XP', t), lvl = this.lvlOf(t); this.sg = null; t.over = null; t.pend = 0; t.size = this.v2 ? 3 : Math.min(3, t.size + 1); t.tier = t.size; t.wonAt = tw.clock;
      for (const m of h.mobs) if (m.siege === t.id || m.hold === t.id) m.gone = 1;
      this.mend(t, false); if (this.v2) { tw.works(t, 1); t.works = 3; } else tw.works(t, t.size); t.next = tw.clock + 10; this.home(t); this.homeSet();
      for (const p of this.people()) {
        const silver = this.v2 ? pay : Math.round(pay * (1 + t.k * .4)), left = addTo(p.inv, I.coin, silver); if (left) h.dropNear(p, [I.coin, left], 0, p);
        h.dropNear(p, rollItem(lvl + 1, p.c.mf, p.cls, 2, 1 + (step > 1 ? 1 : 0), p.lvl), 0, p); h.inv(p); h.gain(p, Math.round(need(p.lvl) * xp));
      }
      if (t.size > 2) { t.shots = 1; t.squad = 1; }
      this.say(this.v2 ? `${back ? `${t.name} is free again` : `${t.name} has held its night`}. Its fire can’t be put out now. It is a town, and it will never be attacked again.` : `${back ? `${t.name} is free again` : `${t.name} has held`}, and grows into a ${SIZE[t.size].toLowerCase()}.${t.size > 2 ? ' From now on it guards itself.' : ''}`);
      if (t.size === 1 || this.v2) this.joinUp(t); h.dirty = true; tw.sendTowns(); this.tellAll(true); this.resheet(true);
    }
    // ---- townsfolk of a lost town wait by another fire ----
    refuge() { const o = this.towns.filter(o => !o.over).sort((a, b) => b.size - a.size)[0]; return o ? [o.x, o.y] : [Math.floor(CX), Math.floor(CY)]; }
    flee(t) { const [x, y] = this.refuge(); for (const n of this.tw.folkOf(t)) { if (n.st === 'lost' || n.st === 'follow') continue; if (n.st === 'come' || n.st === 'build') n.st = 'idle'; const i = this.tw.spot(x, y + 1, 9, n); n.path = []; n.ring = -1; if (i >= 0) { n.x = tx(i) + .5; n.y = ty(i) + .5; n.at = n.away = i; } } }
    home(t) { const tw = this.tw; for (const n of tw.folkOf(t)) { if (n.away === undefined) continue; delete n.away; n.at = -1; n.ring = -1; const i = n.st === 'fixed' ? tw.spot(tx(n.post), ty(n.post), 9, n) : tw.gather(t, n); if (i >= 0) { n.x = tx(i) + .5; n.y = ty(i) + .5; n.at = i; } if (n.plot >= 0 && !t.plots[n.plot].built) { n.st = 'come'; tw.walk(n, tw.stand(t, n), t); } } }

    // ---- how marching monsters, those who hold a town, and anything near a squad behave. True: this one is dealt with ----
    drive(m, tg, bd, eye, dt, now) {
      const def = MOBS[m.kind], h = this.h; if (m.calm) return false;
      if (this.units.length && !def.boss) {
        let u = null, ud = m.rage > now || m.siege || m.hold ? 9 : 6; for (const q of this.units) { if (q.hp <= 0) continue; const d = dist(q.x, q.y, m.x, m.y) * (q.k === 2 ? .4 : 1); if (d < ud) { ud = d; u = q; } }
        if (u && (!tg || ud < bd * .9)) { this.fight(m, def, u, dt, now); return true; }
      }
      if (def.boss) {
        const u = this.units.find(q => q.hp > 0 && dist(q.x, q.y, m.x, m.y) < 3.2); if (u && now > (m.sweepAt || 0)) { m.sweepAt = now + 1800; for (const q of this.units) if (dist(q.x, q.y, m.x, m.y) < 3.2) this.hurtUnit(q, m.dmg * .7); h.fx.push(['nova', r32(m.x), r32(m.y), 26, 2]); }
        return false;
      }
      if (m.siege) {
        const s = this.sg; if (!s || !s.on || s.t.id !== m.siege) return false;
        const fd = dist(m.x, m.y, s.t.x + .5, s.t.y + .5);
        if (tg && eye && bd < (def.ranged ? 7 : 4.5) && !(fd < 2 && bd > 2)) return false;
        if (fd < 1.5 + m.r) { m.a = Math.atan2(s.t.y + .5 - m.y, s.t.x + .5 - m.x); if (now > m.cdAt) { m.cdAt = now + def.cd * 1000; s.heart -= m.dmg; h.fx.push(['nova', r32(s.t.x + .5), r32(s.t.y + .5), 10, 4]); } return true; }
        this.march(m, def, s.f, dt, now); return true;
      }
      if (m.hold && !tg) {
        const t = this.tw.town(m.hold); if (!t) return false; const d = dist(m.x, m.y, t.x + .5, t.y + .5);
        if (now > m.next) { m.next = now + 1500 + Math.random() * 3000; m.go = Math.random() < .5; m.a = d > 8 ? Math.atan2(t.y - m.y, t.x - m.x) : Math.random() * 6.283; if (d > 8) m.go = true; } if (m.go) this.step(m, Math.cos(m.a), Math.sin(m.a), m.sp * .4 * dt);
        if (d <= 8 || d < (m.hd || 0) - .5) { m.hd = d; m.hs = 0; } else if ((m.hs = (m.hs || 0) + dt) > 6) { const c = this.holdSpots(t); if (c.length) { const [x, y] = c[rnd(c.length)]; m.x = x + .5; m.y = y + .5; h.fx.push(['rise', r32(m.x), r32(m.y)]); } m.hd = 0; m.hs = 0; } // drawn off and caught behind something on the way back: it stands by the fire again
        return true;
      }
      return false;
    }
    step(m, dx, dy, d) { const w = this.h.w; let ok = 0; if (!solidAt(w, Math.floor(m.x + dx * d), Math.floor(m.y))) { m.x += dx * d; ok++; } if (!solidAt(w, Math.floor(m.x), Math.floor(m.y + dy * d))) { m.y += dy * d; ok++; } return ok; }
    march(m, def, f, dt, now) {
      const cx = Math.floor(m.x), cy = Math.floor(m.y), here = f.get(at(cx, cy)); let best = -1, bv = here === undefined ? 1e9 : here;
      for (const [dx, dy] of four) { const j = at(cx + dx, cy + dy), v = f.get(j); if (v !== undefined && v < bv) { bv = v; best = j; } }
      const t = this.sg.t, gx = best < 0 ? t.x + .5 : tx(best) + .5, gy = best < 0 ? t.y + .5 : ty(best) + .5, a = Math.atan2(gy - m.y, gx - m.x), sp = m.sp * (now < m.chill ? .45 : 1) * dt; m.a = a;
      if (best >= 0 && solidAt(this.h.w, tx(best), ty(best))) { if (Math.abs(gx - m.x) + Math.abs(gy - m.y) < 1.1 + m.r) { if (now > m.cdAt) { m.cdAt = now + def.cd * 1000; m.shotAt = now + 250; this.hitThing(best, m.dmg * (m.kind === 5 ? 2 : 1)); } return; } }
      const x = m.x, y = m.y; this.step(m, Math.cos(a), Math.sin(a), sp); if (Math.hypot(m.x - x, m.y - y) < sp * .3) { m.stuck = (m.stuck || 0) + dt; if (m.stuck > 2.5 && best >= 0) { m.stuck = 0; if (!solidAt(this.h.w, tx(best), ty(best))) { m.x = gx; m.y = gy; } } } else m.stuck = 0;
    }
    fight(m, def, u, dt, now) {
      const d = dist(u.x, u.y, m.x, m.y), a = Math.atan2(u.y - m.y, u.x - m.x), reach = def.ranged ? 6.5 : m.r + .8; m.a = a;
      if (d > reach) { this.step(m, Math.cos(a), Math.sin(a), m.sp * (now < m.chill ? .45 : 1) * dt); return; }
      if (now < m.cdAt) return; m.cdAt = now + def.cd * 1000; m.shotAt = now + 250; if (def.ranged) this.arrow(m.x, m.y, u.x, u.y, 4); this.hurtUnit(u, m.dmg * .8);
    }
    arrow(x, y, X, Y, kind) { const d = dist(x, y, X, Y), a = Math.atan2(Y - y, X - x); this.h.fx.push(['pr', this.h.nextJ++, kind, r32(x), r32(y), Math.round(a * 100), 130, Math.max(1, Math.round((d - 1) * 10))]); }
    hurtUnit(u, n) { if (u.hp <= 0) return; u.hp -= n; if (u.hp <= 0) this.h.fx.push(['die', r32(u.x), r32(u.y), 0]); }
    hand(min, max) { return { sid: '~town', k: 0, dead: 0, hp: 1, c: { min, max, crit: 0, leech: 0, life: 1 } }; } // whoever strikes for a town

    // ---- defences ----
    defend(dt, now) {
      const h = this.h, w = h.w; if (!h.mobs.length) return;
      for (const t of this.towns) {
        if (t.over) continue; const foes = h.mobs.filter(m => !m.gone && !m.calm && dist(m.x, m.y, t.x + .5, t.y + .5) < T.R + 9); if (!foes.length) { t.armsAt = 0; continue; }
        if (!(now - t.armsAt < 4000)) { t.armsAt = now; t.arms = []; const R = T.R; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R) { const i = at(t.x + dx, t.y + dy), o = w.o[i]; if (o === O.POST || o === O.THROWER || o === O.STAKES) t.arms.push(i); } }
        const L = Math.max(zone(t.x, t.y), this.sg && this.sg.t === t && this.sg.lvl || 0), k = this.v2 ? 1 + V.FORTD * this.def : 1 + .15 * t.size;
        for (const i of t.arms) {
          const o = w.o[i], x = tx(i) + .5, y = ty(i) + .5; if (now < (this.arms.get(i) || 0)) continue;
          if (o === O.POST) { let m = null, bd = 8.5; for (const q of foes) { const d = dist(q.x, q.y, x, y); if (!q.gone && d < bd) { bd = d; m = q; } } if (!m) continue; this.arms.set(i, now + 1500 + Math.random() * 200); this.arrow(x, y, m.x, m.y, 0); h.strike(this.hand((4 + 1.7 * L) * k, (7 + 2.6 * L) * k), m, 1, now); }
          else if (o === O.THROWER) {
            let b = null, bn = 0; for (const q of foes) { const d = dist(q.x, q.y, x, y); if (q.gone || d < 2.5 || d > 12) continue; const n = foes.filter(e => dist(e.x, e.y, q.x, q.y) < 2).length; if (n > bn) { bn = n; b = q; } } if (!b) continue;
            this.arms.set(i, now + 5000); const X = b.x, Y = b.y; this.arrow(x, y, X, Y, 2); this.soon(dist(x, y, X, Y) / 13 * 1000, n => this.burst(X, Y, 1.9, (10 + 4 * L) * k, n));
          } else if (o === O.STAKES) { let hit = 0; for (const q of foes) if (!q.gone && dist(q.x, q.y, x, y) < .75) { hit = 1; q.chill = Math.max(q.chill, now + 900); h.strike(this.hand(3 + L, 5 + 1.6 * L), q, 1, now); } if (hit) this.arms.set(i, now + 800); }
        }
      }
    }
    burst(x, y, r, d, now, eff) { this.h.fx.push(['nova', r32(x), r32(y), Math.round(r * 10), 2]); for (const m of this.h.near(x, y, r)) this.h.strike(this.hand(d * .85, d * 1.15), m, 1, now, eff); }
    soon(ms, fn) { this.late.push([performance.now() + ms, fn]); }

    // ---- roads ----
    nodes() { return [...this.towns.filter(t => t.size > 0).map(t => at(t.x, t.y)), ...this.beacons]; }
    part(i) { const seen = new Set([i]), q = [i]; for (let k = 0; k < q.length; k++) for (const l of this.links) for (const [a, b] of [[l.a, l.b], [l.b, l.a]]) if (a === q[k] && !seen.has(b)) { seen.add(b); q.push(b); } return seen; }
    way(from, to) { // the tiles a road takes between two lights: over grass, through trees, across narrow water, round everything anybody built
      const w = this.h.w, x0 = Math.min(tx(from), tx(to)) - 6, x1 = Math.max(tx(from), tx(to)) + 6, y0 = Math.min(ty(from), ty(to)) - 6, y1 = Math.max(ty(from), ty(to)) + 6, f = new Map([[from, 0]]), prev = new Map(), B = [[from]];
      for (let d = 0; d < B.length; d++) for (const i of B[d] || []) {
        if (f.get(i) !== d) continue; if (i === to) { const p = []; for (let j = prev.get(i); j !== from && j !== undefined; j = prev.get(j)) p.push(j); return p.reverse(); }
        for (const [dx, dy] of four) {
          const x = tx(i) + dx, y = ty(i) + dy, j = at(x, y); if (!inMap(x, y) || x < x0 || x > x1 || y < y0 || y > y1 || this.tw.mouth(j)) continue; let c;
          if (j === to) c = 1; else if (isWater(w.g[j])) c = 5; else { const o = w.o[j]; c = !o || o === O.STAKES ? (w.g[j] === G.PATH || this.road.has(j) ? 1 : 2) : this.tw.open(j) ? 3 : 0; }
          if (!c) continue; const e = d + c; if (f.has(j) && f.get(j) <= e) continue; f.set(j, e); prev.set(j, i); (B[e] || (B[e] = [])).push(j);
        }
      }
      return null;
    }
    canBeacon(i) { // '' and the road to lay, or why not
      const x = tx(i), y = ty(i), near = this.nodes().filter(j => j !== i && dist(x, y, tx(j), ty(j)) <= A.STEP).sort((a, b) => dist(x, y, tx(a), ty(a)) - dist(x, y, tx(b), ty(b)));
      if (!near.length) return [this.towns.some(t => t.size > 0) ? 'Too far from the last light. Set it within 15 steps of a hamlet or another beacon.' : 'Roads start from a hamlet. Grow a town first.'];
      for (const j of near) { const p = this.way(j, i); if (p && this.wet(p) < 9) return ['', j, p]; }
      return ['The settlers see no way to lay a road there.'];
    }
    wet(p) { let n = 0, m = 0; for (const i of p) { n = isWater(this.h.w.g[i]) ? n + 1 : 0; m = Math.max(m, n); } return m; }
    link(a, b, path) { this.links.push({ a, b, path, k: 0 }); for (const i of path) this.road.add(i); }
    beacon(p, i, r) { this.beacons.add(i); this.link(r[1], i, r[2]); this.joinUp(null, i); this.h.dirty = true; this.tellAll(true); }
    joinUp(t, i) { // a new light, or a camp that has become a hamlet: join it to every light within reach that no road leads to yet
      const me = t ? at(t.x, t.y) : i, mineP = () => this.part(me);
      for (const j of this.nodes().filter(j => j !== me && dist(tx(me), ty(me), tx(j), ty(j)) <= A.STEP).sort((a, b) => dist(tx(me), ty(me), tx(a), ty(a)) - dist(tx(me), ty(me), tx(b), ty(b)))) { if (mineP().has(j)) continue; const p = this.way(j, me); if (p && this.wet(p) < 9) this.link(j, me, p); }
    }
    pave(dt) {
      if ((this.paveT = (this.paveT || 0) + dt) < A.PAVE) return; this.paveT = 0; const h = this.h, w = h.w; let n = 0;
      for (const l of this.links) {
        if (l.k >= l.path.length || n++ > 1) continue;
        for (let k = 0; k < 4 && l.k < l.path.length; k++) { const i = l.path[l.k++], g = isWater(w.g[i]) ? G.FLOOR : w.g[i] === G.PATH || w.g[i] === G.FLOOR ? undefined : G.PATH, o = w.o[i] && this.tw.open(i) ? 0 : undefined; if (g === undefined && o === undefined) continue; h.grow.delete(i); h.set(i, o, g); break; }
        if (l.k >= l.path.length) { h.dirty = true; const all = new Set(this.towns.filter(t => t.size && this.net(t).length > 1)); const fresh = [...all].filter(t => t.joined !== this.net(t).length); if (fresh.length) { for (const t of all) t.joined = this.net(t).length; this.say(`The road is finished. ${[...all].map(t => t.name).join(' and ')} share their stores.`); } this.tellAll(true); }
      }
    }

    // ---- war calls ----
    reach(p) { // may help be called to where this hero stands, and by which towns
      const full = this.v2 ? [] : this.towns.filter(t => t.size > 2); if (!full.length) return [];
      if (this.king && dist(p.x, p.y, this.R.court[0], this.R.court[1]) < 26) return full;
      return full.filter(t => { if (dist(p.x, p.y, t.x, t.y) < A.NEAR) return true; const N0 = this.net(t); if (N0.some(o => dist(p.x, p.y, o.x, o.y) < A.NEAR)) return true; const part = this.part(at(t.x, t.y)); return [...part].some(i => dist(p.x, p.y, tx(i), ty(i)) < A.ROAD); });
    }
    call(p, t, what, x, y) {
      const now = performance.now(), busy = !!(this.king || (this.sg && this.sg.on));
      if (!this.reach(p).includes(t)) return tell(p, `Too far from ${t.name} and its roads.`);
      if (now < t.cd[what]) return tell(p, 'Not ready yet.');
      if (what === 0) {
        if (t.shots < 1) return tell(p, `${t.name} has nothing left to send. Its store makes more.`);
        if (t.shots < 2 && !busy) return tell(p, `${t.name} keeps its last one for an attack or the King.`);
        if (!Number.isFinite(x) || !Number.isFinite(y) || dist(x, y, p.x, p.y) > 11) { x = p.x + Math.cos(p.a) * 4; y = p.y + Math.sin(p.a) * 4; }
        t.shots--; t.cd[0] = now + A.SHOTC * 1000; this.strikeAt(t, p, x, y);
      } else {
        if (!t.squad) return tell(p, `The ${SQUADS[t.k].n.toLowerCase()} are not ready.`);
        t.squad = 0; t.squadT = 0; t.cd[1] = now + A.SQUADC * 1000; this.muster(t, p);
      }
      this.say(`${p.name} calls on ${t.name}: ${what ? SQUADS[t.k].n : STRIKE[t.k].n}!`); this.h.dirty = true; this.tellAll(true);
    }
    might() { const l = this.people().map(p => p.lvl); return l.length ? Math.max(...l) : 1; }
    strikeAt(t, p, x, y) {
      const h = this.h, L = this.might(), id = h.nextJ++, X = r32(x), Y = r32(y);
      if (t.k === 0) { h.fx.push(['zone', id, X, Y, 35, 4, 3000]); for (let k = 0; k < 6; k++) this.soon(300 + k * 480, n => { for (const m of h.near(x, y, 3.5)) h.strike(this.hand(5 + 2.6 * L, 8 + 3.8 * L), m, 1, n); }); }
      if (t.k === 1) { h.fx.push(['zone', id, X, Y, 16, 6, 900]); this.soon(900, n => { const m = h.near(x, y, 4.5).sort((a, b) => b.max - a.max)[0]; if (!m) return; if (m.shield) { m.shield = 0; this.say('The rune bolt breaks the King’s shield!'); } h.fx.push(['nova', r32(m.x), r32(m.y), 22, 1]); h.strike(this.hand(40 + 20 * L, 50 + 26 * L), m, 1, n); }); }
      if (t.k === 2) { h.fx.push(['zone', id, X, Y, 28, 5, 1200]); this.soon(1200, n => { for (const m of h.near(x, y, 2.8)) { h.strike(this.hand(25 + 12 * L, 32 + 16 * L), m, 1, n, { stun: 2.5 }); if (!m.gone && MOBS[m.kind].boss) { m.stun = n + 3000; m.wind = 0; } } }); }
      if (t.k === 3) { h.fx.push(['zone', id, X, Y, 45, 0, 6000]); for (let k = 0; k < 6; k++) this.soon(200 + k * 1000, () => { for (const q of h.players.values()) if (dist(q.x, q.y, x, y) < 4.7) { if (q.dead) { h.respawn(q, true); this.say(`The mist raises ${q.name}.`); } h.heal(q, q.c.life * .12); } }); }
    }
    muster(t, p) {
      const h = this.h, L = this.might(), S = SQUADS[t.k], now = performance.now();
      for (let n = 0; n < S.c; n++) { const a = n * 6.283 / S.c; let x = p.x + Math.cos(a) * 1.4, y = p.y + Math.sin(a) * 1.4; if (solidAt(h.w, Math.floor(x), Math.floor(y))) { x = p.x; y = p.y; } const hp = (30 + 14 * L) * S.hp; this.units.push({ id: 5000 + (this.n = this.n % 900 + 1), k: t.k, t: t.id, n, x, y, a: p.a, hp, max: hp, dmg: (5 + 2.4 * L) * S.dmg, lead: p, till: now + A.ALIVE * 1000, cdAt: now + 400 + n * 150 }); h.fx.push(['rise', r32(x), r32(y)]); }
    }
    squadTick(dt, now) {
      const h = this.h; if (!this.units.length) return;
      for (const u of this.units) {
        if (u.hp <= 0) continue; const S = SQUADS[u.k]; if (!u.lead || !h.players.has(u.lead.key)) u.lead = this.people()[0]; const p = u.lead;
        if (!p || (now > u.till && !this.king)) { u.hp = 0; h.fx.push(['rise', r32(u.x), r32(u.y)]); continue; }
        if (dist(u.x, u.y, p.x, p.y) > 18) { u.x = p.x; u.y = p.y; }
        if (u.k === 3 && now > u.cdAt) { let q = null; for (const o of h.players.values()) if (dist(o.x, o.y, u.x, u.y) < 7 && (o.dead || o.hp < o.c.life * .85) && (!q || (o.dead ? 1 : 0) > (q.dead ? 1 : 0) || o.hp / o.c.life < q.hp / q.c.life)) q = o; if (q) { u.cdAt = now + (q.dead ? 4000 : 1800); if (q.dead) { h.respawn(q, true); this.say(`The menders raise ${q.name}.`); } else h.heal(q, q.c.life * .12); h.fx.push(['nova', r32(q.x), r32(q.y), 12, 3]); continue; } }
        let m = null, bd = 9.5; for (const q of h.mobs) { if (q.gone || q.calm || dist(q.x, q.y, p.x, p.y) > 13) continue; const d = dist(q.x, q.y, u.x, u.y); if (d < bd) { bd = d; m = q; } }
        const a0 = now / 4000 + u.n * 1.6, gx = m ? m.x : p.x + Math.cos(a0) * 1.8, gy = m ? m.y : p.y + Math.sin(a0) * 1.8, d = dist(gx, gy, u.x, u.y), a = Math.atan2(gy - u.y, gx - u.x), reach = m ? S.range + m.r : .4; u.mv = 0;
        if (m) u.a = a; if (d > reach) { u.a = a; u.mv = 1; this.step(u, Math.cos(a), Math.sin(a), Math.min(d, (m ? 3.6 : 4.4) * dt)); }
        else if (m && now > u.cdAt) { u.cdAt = now + S.cd * 1000; u.sw = now; if (S.range > 3) this.arrow(u.x, u.y, m.x, m.y, u.k === 3 ? 6 : 0); h.strike(this.hand(u.dmg * .8, u.dmg * 1.2), m, 1, now); if (u.k === 2 && !m.gone && !MOBS[m.kind].boss) m.pull = u; }
      }
      this.units = this.units.filter(u => u.hp > 0);
    }
    price(t, what) { const c = what ? A.SQUAD : A.SHOT; return [[RARES[t.k], c.own], [I[A.COM[t.k]], c.com]]; }
    stock(dt) { // a full town makes its own strikes and readies its squad, from its store
      const now = performance.now(); if (this.v2) return;
      for (const t of this.towns) {
        if (t.size < 3) continue; const pay = w => { const c = this.price(t, w); if (c.some(([id, n]) => this.have(t, id) < n)) return false; for (const [id, n] of c) this.spend(t, id, n); this.h.dirty = true; return true; };
        if (t.shots < A.SHOTS && (t.shotT += dt) > A.SHOTT) { t.shotT = 0; if (pay(0)) t.shots++; }
        if (!t.squad && !this.units.some(u => u.t === t.id) && (t.squadT += dt) > A.SQUADT && pay(1)) { t.squad = 1; t.squadT = 0; }
      }
    }
    arm(p, t, what) { // players ask for it at once, at twice the goods
      if (this.v2 || t.size < 3 || t.over) return; if (what ? t.squad || this.units.some(u => u.t === t.id) : t.shots >= A.SHOTS) return;
      const c = this.price(t, what), short = c.find(([id, n]) => this.have(t, id) < n * 2); if (short) return tell(p, `That takes ${short[1] * 2} ${ITEMS[short[0]].name.toLowerCase()} from the store.`);
      for (const [id, n] of c) this.spend(t, id, n * 2); if (what) t.squad = 1; else t.shots++; this.h.dirty = true; this.tellAll(true);
    }

    // ---- wayfires: a scroll opens a way to the nearest town, and back to where it was read ----
    floor(d, k) { const st = d >= 0 && this.h.dg ? this.h.dg[d] : null; return st ? st.realms.get(k) || null : null; }
    wayOpen(p) {
      const h = this.h, r = p.realm || null, [px, py] = r ? h.mouths[r.d] || [CX, CY] : [p.x, p.y], w = r ? r.w : h.w;
      const t = this.towns.filter(t => !t.over).sort((a, b) => dist(px, py, a.x, a.y) - dist(px, py, b.x, b.y))[0]; if (!t) return tell(p, this.towns.length ? 'Every town is overrun. No fire answers.' : 'No town stands yet. No fire answers.'), false;
      if (!r && dist(p.x, p.y, t.x + .5, t.y + .5) < 8) return tell(p, `You are in ${t.name} already.`), false;
      let ai = -1; for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 0]]) { const x = Math.floor(p.x) + dx, y = Math.floor(p.y) + dy, i = at(x, y); if (inMap(x, y) && !w.o[i] && !isWater(w.g[i]) && !solidAt(w, x, y) && (r || !this.tw.mouth(i))) { ai = i; break; } }
      const bi = this.tw.spot(t.x, t.y + 2, 6, null, i => !this.ways.some(q => q.b === i)); if (ai < 0 || bi < 0) return tell(p, 'There is no room for a wayfire here.'), false;
      const old = this.ways.find(q => q.sid === p.sid); if (old) this.wayClose(old);
      const rec = { sid: p.sid, name: p.name, d: r ? r.d : -1, k: r ? r.k : 0, e: r ? r.st.epoch : 0, a: ai, b: bi, t: t.id }; this.ways.push(rec);
      (r || h).set(ai, O.WAY); h.set(bi, O.WAY); (r || h).fx.push(['nova', r32(tx(ai) + .5), r32(ty(ai) + .5), 14, 1]);
      tell(p, `A wayfire opens to ${t.name}. It closes when you come back through it.`); return true;
    }
    wayClose(q) { const h = this.h, r = this.floor(q.d, q.k); if (q.d < 0) { if (h.w.o[q.a] === O.WAY) h.set(q.a, 0); } else if (r && r.st.epoch === q.e && r.w.o[q.a] === O.WAY) r.set(q.a, 0); if (h.w.o[q.b] === O.WAY) h.set(q.b, 0); this.ways = this.ways.filter(o => o !== q); }
    wayUse(p, i) { // stepping into one end comes out at the other
      const h = this.h, r = p.realm || null, q = this.ways.find(q => r ? q.d === r.d && q.k === r.k && q.a === i && q.e === r.st.epoch : q.b === i || (q.d < 0 && q.a === i));
      if (!q) { (r || h).set(i, 0); return; }
      const put = j => { p.x = tx(j) + .5; p.y = ty(j) + .5; p.tp = 1; p.open = -1; p.send({ t: 'go', x: p.x, y: p.y }); };
      if (r || (q.d < 0 && q.a === i)) { if (r) h.surface(p); put(q.b); return; } // to the town
      if (q.d < 0) put(q.a);
      else {
        if (h.dg[q.d].epoch !== q.e) { tell(p, 'The dungeon has changed since. The way back is gone.'); return this.wayClose(q); }
        h.move(p, q.d, q.k, 'up'); const f = p.realm; if (f && !solidAt(f.w, tx(q.a), ty(q.a))) { if (!f.w.o[q.a] && p.sid !== q.sid) f.set(q.a, O.WAY); put(q.a); }
      }
      if (p.sid === q.sid) this.wayClose(q);
    }
    // ---- the seals and the King ----
    seal(d) { if (this.seals & 1 << d) return; this.seals |= 1 << d; const n = [0, 1, 2].filter(k => this.seals & 1 << k).length; this.say(`${n === 3 ? 'You have all three seals. Now the stone in the King’s court will call him out.' : `A seal of the King is yours. ${n} of 3.`}`); this.h.dirty = true; this.tellAll(true); }
    summon(p) {
      const h = this.h, w = h.w; if (this.king) return;
      if (this.seals !== 7) { const n = [0, 1, 2].filter(k => this.seals & 1 << k).length; return tell(p, `Three hollows are cut in the stone. You hold ${n} of the 3 seals. The masters of the dungeons keep them.`); }
      if (!this.towns.some(t => t.size > 2)) return tell(p, 'The seals fit, but nothing stirs. A full town must stand behind you.');
      if (this.sg || this.towns.some(t => t.over)) return tell(p, 'Not while a town is under attack or overrun.');
      if (this.tried === this.tw.day) return tell(p, 'The stone is cold. Try again after the next dawn.');
      this.tried = this.tw.day; if (!isNight(h.t)) h.t = .645;
      for (const t of this.towns) if (t.size > 2) { t.shots = Math.max(1, t.shots); t.squad = 1; t.cd = [0, 0]; }
      const [x, y] = h.throne(), m = h.spawn(6, x, y, A.KING, { act: 1, keep: 1 }); m.hp = m.max = m.max * A.KINGHP; this.king = { m, at: performance.now(), sh: 0, alone: 0 };
      h.fx.push(['nova', r32(x), r32(y), 60, 0], ['rise', r32(x), r32(y)]); this.say(this.v2 ? 'The Hollow King rises.' : 'The Hollow King rises. Every full town stands ready to answer you.'); h.dirty = true; this.tellAll(true);
    }
    kingTick(dt, now) {
      const K = this.king, h = this.h; if (!K) return; const m = K.m, [cx, cy] = this.R.court;
      if (m.gone) { this.king = null; return; }
      if (h.t > .93 || h.t < .6) h.t = .93;
      const near = this.people().filter(p => !p.dead && dist(p.x, p.y, cx, cy) < 24); K.alone = near.length ? 0 : K.alone + dt;
      if (K.alone > 9) { this.king = null; for (const q of h.mobs) if (q === m || q.guard) { q.gone = 1; h.fx.push(['die', r32(q.x), r32(q.y), q.kind]); } this.say('The Hollow King sinks back into the dark. The seals are still yours. Try again after dawn.'); h.t = .95; this.tellAll(true); return; }
      if (K.sh < A.SHIELD.length && m.hp < m.max * A.SHIELD[K.sh]) {
        K.sh++; m.shield = 1; const n = 3 + this.people().length; for (let k = 0; k < n; k++) { const a = k * 6.283 / n + .4, x = cx + .5 + Math.cos(a) * 5, y = cy + .5 + Math.sin(a) * 5; if (solidAt(h.w, Math.floor(x), Math.floor(y))) continue; const g = h.spawn(k % 3 === 2 ? 5 : k % 3 ? 3 : 0, x, y, A.KING - 5, { guard: 1, keep: 1, rage: now + 60000 }); h.fx.push(['rise', r32(g.x), r32(g.y)]); }
        this.say('The King hides behind his guard. Kill them, or break the shield.');
      }
      if (m.shield) { if (!h.mobs.some(q => q.guard && !q.gone)) { m.shield = 0; this.say('His guard is dead. The shield falls.'); } else if (now > (K.fxAt || 0)) { K.fxAt = now + 900; h.fx.push(['nova', r32(m.x), r32(m.y), 16, 0]); } }
    }
    onKill(m) {
      if (!m.act) { if (!m.siege && !m.hold && Math.random() < .06) this.h.dropNear(m, [I.way, 1], 0); return; } this.king = null; for (const q of this.h.mobs) if (q.guard && !q.gone) { q.gone = 1; this.h.fx.push(['die', r32(q.x), r32(q.y), q.kind]); }
      const first = !this.done; this.done = 1; this.h.dirty = true;
      for (const p of this.people()) this.h.dropNear(m, rollItem(A.KING, p.c.mf, p.cls, 5, first ? 3 : 2, p.lvl), 0, p);
      this.say(first ? 'The Hollow King is dead. But that night, the dead rise anyway. Speak to Ceckard Dain.' : 'The King falls again.'); this.tellAll(true, first ? 1 : 0);
    }

    // ---- the clock ----
    tick(dt) {
      const now = performance.now(), h = this.h;
      if (this.late.length) { const due = this.late.filter(e => e[0] <= now); if (due.length) { this.late = this.late.filter(e => e[0] > now); for (const e of due) e[1](now); } }
      this.defend(dt, now); this.squadTick(dt, now); this.pave(dt); this.kingTick(dt, now);
      if ((this.slowT += dt) < .5) return; const sl = this.slowT; this.slowT = 0;
      this.siege(sl, now); this.gather(sl); this.stock(sl);
      if (this.v2) for (const t of this.towns) if (t.ch) { if (h.w.o[t.ch] === O.CHURCH) this.shoo(t.ch); else this.unchurch(t.ch); }
      for (const t of this.towns) { if (t.over) this.held(t); else if (t.broken.length && !(this.sg && this.sg.on && this.sg.t === t)) this.mend(t, false); }
      const f = this.first(); if (this.v2) this.chain();
      if (f && !f.over && !this.v2) for (const r of FIXED) if (!(this.mask & BIT[r.key]) && (A.COMPANY[r.key] ? this.tw.clock - f.born > A.COMPANY[r.key] : f.size > 0)) { this.companion(r.key, true); break; }
      if ((this.growT = (this.growT || 0) + sl) > 12) { this.growT = 0; for (let k = 0; k < 400; k++) { const i = rnd(N), b = h.w.bo[i]; if (b < 50 || b > 53 || h.w.o[i] || h.w.g[i] !== h.w.bg[i] || this.tw.own.has(i) || h.busy(i) || this.people().some(p => dist(p.x, p.y, tx(i), ty(i)) < 9)) continue; h.set(i, b); break; } } // the rare things grow back, slowly
      this.tellAll(false); this.resheet(false); this.stores();
      for (const q of this.ways) if (![...(h.everyone || h.players).values()].some(p => p.sid === q.sid)) this.wayClose(q); // its owner has left the world
    }

    // ---- telling the screens ----
    status() {
      const s = this.sg, now = performance.now();
      return { t: 'act', ...(this.v2 ? { v: 2, def: this.def, ask: this.asking() } : null), s: this.seals, d: this.done, can: this.tried === this.tw.day ? 0 : 1, king: this.king ? 1 : 0,
        l: this.towns.map(t => [t.id, t.k, t.size, t.over ? t.over.n : 0, this.net(t).map(o => o.id), t.size > 2 && !this.v2 ? [t.shots, t.squad || (this.units.some(u => u.t === t.id) ? 2 : 0), Math.max(0, Math.ceil((t.cd[0] - now) / 1000)), Math.max(0, Math.ceil((t.cd[1] - now) / 1000))] : 0, ...(this.v2 ? [this.church(t) ? 2 : 1, t.size < 3 && !t.pend && !t.over && !this.king && !this.sg ? this.church(t) : 0] : [])]), /* the last: the tile of a church whose bell can be rung now */
        g: s ? [s.t.id, s.on ? 1 : 0, s.wave || 0, s.waves || 0, s.left || 0, s.on ? Math.max(0, Math.ceil(s.heart / s.max * 20)) : 20] : 0, b: [...this.beacons] };
    }
    tellAll(force, won) { const m = this.status(), k = JSON.stringify(m); if (!force && k === this.sentK) return; this.sentK = k; for (const p of (this.h.everyone || this.h.players).values()) p.send(won ? { ...m, won: 1 } : m); }
    sheet(p, t, re) { // the panel at a town's fire
      p.look = t.id; const c = this.cost(t), st = this.stands(t), all = this.net(t), ids = new Set(MATS.filter(id => all.some(o => o.store[id] >= 1)));
      const m = { t: 'town1', a: 1, ...(this.v2 ? { v: 2, dl: this.def } : null), id: t.id, name: t.name, k: t.k, size: t.size, pop: this.v2 ? this.tw.folkOf(t).length : this.tw.pop(t), most: this.v2 ? 2 : A.FOLK[t.size], cost: c.map(([id, n]) => [id, this.have(t, id), n]), def: [], has: Object.entries(st).filter(e => e[1]).map(([k, n]) => [I[k], n]), lvl: t.size < 3 ? this.lvlOf(t) : 0, waves: t.size < 3 ? this.tab('WAVES', t) : 0,
        st: [...ids].map(id => [id, this.have(t, id), all.reduce((n, o) => n + this.cap(o, id), 0)]), pend: this.sg ? (this.sg.t === t ? (this.sg.on ? 2 : 1) : 3) : 0, over: t.over ? t.over.n : 0,
        to: all.slice(1).map(o => [o.id, o.name, o.size]), war: t.size > 2 && !this.v2 ? [t.shots, t.squad, this.price(t, 0).map(([id, n]) => [id, n * 2]), this.price(t, 1).map(([id, n]) => [id, n * 2])] : 0, first: this.towns.length, ...(this.v2 ? { rb: 1, ch: this.church(t) ? 2 : 1, atc: this.nearChurch(p, t) ? 1 : 0 } : null) };
      const k = JSON.stringify(m); if (re && k === p.lookK) return; p.lookK = k; p.send(re ? { ...m, re: 1 } : m);
    }
    resheet(force) { for (const p of this.h.players.values()) { if (!p.look) continue; const t = this.tw.town(p.look); if (!t || (dist(p.x, p.y, t.x + .5, t.y + .5) > 6 && !this.nearChurch(p, t))) { p.look = 0; continue; } if (force) p.lookK = ''; this.sheet(p, t, true); } }
    snapUnits() { const ps = this.people(); return this.units.filter(u => ps.some(p => dist(p.x, p.y, u.x, u.y) < 24)).slice(0, 18).map(u => [u.id, u.k, r32(u.x), r32(u.y), Math.ceil(u.hp / u.max * 10), Math.round(u.a * 10), performance.now() - (u.sw || 0) < 300 ? 1 : 0]); }
  }

  // ---- joining the game. Runs once, when this file loads ----
  function install() {
    const attach = Towns.attach; Towns.attach = (h, save) => { const tw = attach(h, save); if (h.wild >= 3) new ActHost(tw, save && save.tw && save.tw.act); return tw; };
    const P = Towns.prototype, on = (k, fn) => { const was = P[k]; P[k] = function (...a) { return this.act ? fn.call(this, this.act, was, ...a) : was.apply(this, a); }; };
    on('save', function (A0, was) { const s = was.call(this); s.act = A0.save(); return s; });
    on('tick', function (A0, was, dt) { was.call(this, dt); A0.tick(dt); });
    on('canFound', function (A0, was, i) { return A0.canFound(i); });
    on('found', function (A0, was, p, i) { return A0.found(p, i); });
    on('dissolve', function (A0, was, t, p) { return A0.dissolve(t, p); });
    on('consider', function (A0, was, t) { return A0.consider(t); });
    on('settled', function (A0, was, n) { return A0.v2 ? !!this.town(n.town) : was.call(this, n); }); // in a world of kind 4 they talk and trade while their house goes up
    on('giver', function (A0, was, q) { return A0.v2 ? (TOWN.QUESTS[q.k].kind === 'act' ? A0.giverFor(q) : A0.giverOf(this.town(q.town))) : was.call(this, q); });
    on('offers', function (A0, was, t, role) { return A0.v2 ? A0.offers2(t, role) : was.call(this, t, role); });
    on('accept', function (A0, was, p, n, k) { return A0.v2 ? A0.accept2(p, n, k) : was.call(this, p, n, k); });
    on('finish', function (A0, was, q, p) { return A0.v2 && TOWN.QUESTS[q.k].kind === 'act' ? A0.finishQ(q) : was.call(this, q, p); });
    on('abandon', function (A0, was, p, id) { const q = this.quests.find(q => q.id === id); return A0.v2 && q && TOWN.QUESTS[q.k].kind === 'act' ? tell(p, 'This one cannot be put down.') : was.call(this, p, id); });
    on('questTick', function (A0, was) { was.call(this); if (A0.v2) A0.marks(); });
    on('work', function (A0, was, t, dt) { if (!t.over && !(A0.sg && A0.sg.on && A0.sg.t === t)) was.call(this, t, dt); });
    on('sheet', function (A0, was, p, t) { p.lookK = ''; A0.sheet(p, t); });
    on('stand', function (A0, was, t, n) { return n.away !== undefined ? n.away : was.call(this, t, n); });
    on('gather', function (A0, was, t, n) { return n.away !== undefined ? n.away : was.call(this, t, n); });
    on('fixture', function (A0, was, t, x, y, o, steps) { return A0.road.has(at(x, y)) ? false : was.call(this, t, x, y, o, steps); });
    on('guard', function (A0, was, i) { return was.call(this, i) || (A0.road.has(i) || A0.beacons.has(i) ? 'The road is for everyone. It stays.' : ''); });
    on('claims', function (A0, was, x, y, r) { // lit ground, where nothing rises: towns that are not overrun, roads' beacons, and the clearing until there is a fire
      if (A0.towns.some(t => !t.over && Math.hypot(x - t.x - .5, y - t.y - .5) < T.R + r - 4)) return true;
      if (!A0.towns.length) return Math.hypot(x - CX - .5, y - CY - .5) < 10 + r - 4;
      for (const i of A0.beacons) if (Math.hypot(tx(i) + .5 - x, ty(i) + .5 - y) < r) return true; return false;
    });
    on('sendTowns', function (A0, was, p) { const all = this.list; this.list = all.filter(t => !t.hidden); try { was.call(this, p); } finally { this.list = all; } });
    on('hello', function (A0, was, p) { was.call(this, p); p.stK = undefined; p.send(A0.status()); if (!A0.towns.length) tell(p, 'No town stands here yet. Make a Campfire and set it down in the calm land.'); });
    on('onKill', function (A0, was, h, m) { was.call(this, h, m); if (h === this.h) A0.onKill(m); });
    on('onEvent', function (A0, was, name, info) { was.call(this, name, info); if (name === 'cleared' && info) A0.seal(info.d); });
    const HP = Host.prototype;
    HP.drive = function (...a) { const A0 = actOf(this); return A0 ? A0.drive(...a) : false; };
    const start = HP.start; HP.start = function () { const A0 = actOf(this); if (A0 && A0.first() && A0.first().over) { const [x, y] = A0.refuge(); for (const [dx, dy] of four) if (!solidAt(this.w, x + dx, y + dy)) return [x + dx + .5, y + dy + .5]; return [x + .5, y + .5]; } return start.call(this); };
    const respawn = HP.respawn; HP.respawn = function (p, here) { const A0 = actOf(this), x0 = p.x, y0 = p.y; respawn.call(this, p, here); if (!A0 || here) return; const g = A0.sg && A0.sg.on && A0.sg.t; if (g && dist(x0, y0, g.x, g.y) < 32) { const [x, y] = A0.tw.freeNear(g.x, g.y + 1); p.x = x + .5; p.y = y + .5; p.tp = 1; p.send({ t: 'go', x: p.x, y: p.y }); return; } const t = A0.towns.find(t => t.over && dist(p.x, p.y, t.x, t.y) < T.R + 4); if (t) { [p.x, p.y] = this.start(); p.send({ t: 'go', x: p.x, y: p.y }); } }; // nobody wakes among the ones who hold a town
    const strike = HP.strike; HP.strike = function (p, m, mult, now, eff) { return strike.call(this, p, m, m.shield ? mult * .08 : mult, now, eff); };
    const snapshot = HP.snapshot; HP.snapshot = function (...a) { const s = snapshot.apply(this, a), A0 = actOf(this); if (A0 && A0.units.length) s.u = A0.snapUnits(); return s; };

    const place = OPS.place; OPS.place = (h, p, m) => {
      const A0 = actOf(h), i = m && m.i, s = m && m.s, it = h.reach(p, i) && slotNo(s) && p.inv[s] ? ITEMS[p.inv[s][0]] : null;
      if (it && (it.id >= 124 && it.id <= 127 || it.id === 129) && !A0) return tell(p, 'It has no use in this world.');
      if (!A0 || !it) return place(h, p, m);
      if (it.hearth || it.vigil) {
        if (it.hearth && A0.towns.length) return tell(p, 'A campfire will not draw settlers twice. Build a vigil fire at a workbench.');
        const no = A0.tw.guard(i) || A0.canFound(i); if (no) return tell(p, no);
        const was = p.inv[s]; if (it.vigil) return place(h, p, m); place(h, p, m); if (p.inv[s] !== was && h.w.o[i] === O.LANTERN) A0.found(p, i); return;
      }
      if (it.place === O.BEACON) {
        const o = h.w.o[i]; if (isWater(h.w.g[i]) || (o && o !== O.TALL && o !== O.FLOWER)) return tell(p, 'There is no room there.');
        const r = A0.canBeacon(i); if (r[0]) return tell(p, r[0]); place(h, p, m); if (h.w.o[i] === O.BEACON) A0.beacon(p, i, r); return;
      }
      if (it.place === O.CHURCH) {
        if (!A0.v2) return tell(p, 'It has no use in this world.');
        const c = i, x = tx(c), y = ty(c), t = A0.towns.filter(t => dist(x, y, t.x, t.y) <= 5.5).sort((a, b) => dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y))[0];
        if (!t) return tell(p, 'A church belongs beside a town’s fire, within 5 steps of it.');
        if (A0.church(t)) return tell(p, `${t.name} has its church already.`);
        if (t.over || (A0.sg && A0.sg.t === t)) return tell(p, 'Not while the dead are coming for this town.');
        if (Math.max(Math.abs(x - t.x), Math.abs(y - t.y)) < 3) return tell(p, 'Leave a little room around the fire. Set the church 3 to 5 steps from it.');
        if (!A0.room(c)) return tell(p, 'A church needs clear ground three steps wide.');
        if (A0.around(c).some(j => h.mobs.some(e => Math.floor(e.x) === tx(j) && Math.floor(e.y) === ty(j)))) return tell(p, 'Something is standing there.');
        place(h, p, { ...m, i: c }); if (h.w.o[c] === O.CHURCH) { for (const j of A0.around(c)) if (h.w.o[j]) h.set(j, 0); A0.settle(c); A0.raise(p, t, c); } return;
      }
      if ((it.place === O.POST || it.place === O.THROWER || it.place === O.STAKES) && !A0.towns.some(t => dist(tx(i), ty(i), t.x, t.y) <= T.R)) return tell(p, 'Defences belong in a town, within 15 steps of its fire.');
      place(h, p, m);
    };
    const mid = (h, p, m) => { // a tap on a church's wall is a tap on the church
      const A0 = actOf(h); if (!A0 || !m || !h.reach(p, m.i) || h.w.o[m.i] !== O.CHURCHP) return m; const c = A0.around(m.i).find(j => j >= 0 && h.w.o[j] === O.CHURCH); if (c === undefined) { h.set(m.i, 0); return null; } return { ...m, i: c }; };
    const hit = OPS.hit; OPS.hit = (h, p, m) => {
      m = mid(h, p, m); if (!m) return; const A0 = actOf(h), ch = A0 && h.w.o[m.i] === O.CHURCH ? m.i : -1; if (ch >= 0) { hit0(h, p, m); if (h.w.o[ch] !== O.CHURCH) A0.unchurch(ch); return; } hit0(h, p, m); }; const hit0 = (h, p, m) => {
      const A0 = actOf(h); if (A0 && m && h.reach(p, m.i) && h.w.o[m.i] === O.CHURCH) { const c = A0.towns.find(t => A0.church(t) === m.i); if (c && (c.pend || c.over || (A0.sg && A0.sg.t === c))) return tell(p, 'Not while its bell is calling the dead.'); }
      const t = A0 && A0.sg && A0.sg.on && m && h.reach(p, m.i) && OBJ[h.w.o[m.i]] && OBJ[h.w.o[m.i]].built && dist(tx(m.i), ty(m.i), A0.sg.t.x, A0.sg.t.y) < T.R + 2; if (t) return tell(p, 'Not while they are at the walls.'); hit(h, p, m);
    };
    const use = OPS.use; OPS.use = (h, p, m) => { m = mid(h, p, m); if (!m) return; const A0 = actOf(h); if (A0 && m && h.reach(p, m.i) && h.w.o[m.i] === O.WAY) return A0.wayUse(p, m.i);
      if (A0 && m && h.reach(p, m.i) && h.w.o[m.i] === O.CHURCH) { const t = A0.towns.find(t => A0.church(t) === m.i); if (!t) return tell(p, 'This church has no fire beside it. Light one within 5 steps, or take the church up.'); if (t.over) return tell(p, `${t.name} is overrun.`); return A0.tw.sheet(p, t); } if (A0 && m && h.reach(p, m.i) && h.w.o[m.i] === O.KINGSTONE) return A0.summon(p); use(h, p, m); if (A0 && (A0.sg || A0.king) && p.slept) { p.slept = false; tell(p, A0.king ? 'Nobody sleeps while the King is awake.' : 'Nobody sleeps tonight. They are coming.'); } };
    const eat = OPS.eat; OPS.eat = (h, p, m) => { // reading a wayfire scroll, above ground or below
      const s = m && slotNo(m.s) ? p.inv[m.s] : null; if (!s || !ITEMS[s[0]].scroll) return eat(h, p, m);
      const A0 = actOf(h.top || h), now = performance.now(); if (!A0) return tell(p, 'It has no use in this world.'); if (p.dead || now < (p.wayAt || 0)) return;
      p.wayAt = now + 1500; if (A0.wayOpen(p)) { if (!--s[1]) p.inv[m.s] = 0; h.inv(p); }
    };
    if (typeof DungeonHost !== 'undefined') { const op = DungeonHost.prototype.op; DungeonHost.prototype.op = function (key, m) { // a wayfire on a dungeon floor
      const p = this.everyone.get(key), r = p && p.realm, A0 = r && m && m.t === 'use' && !p.dead && actOf(this); if (A0 && r.reach(p, m.i) && r.w.o[m.i] === O.WAY) return A0.wayUse(p, m.i); return op.call(this, key, m); }; }
    const craft0 = OPS.craft, craft = (h, p, m) => { // in a town, what the bag lacks is taken from the town's store (and the stores joined to it by road)
      const A0 = actOf(h), t = A0 && A0.inTown(p), R = RECIPES[m.r];
      const short = t ? R.need.map(([id, n]) => [id, Math.max(0, n - countOf(p.inv, id))]).filter(e => e[1]) : [];
      if (!short.length || short.some(([id, k]) => A0.have(t, id) < k)) return craft0(h, p, m);
      if (!nearStation(h.w, p.x, p.y, R.station)) return tell(p, `Stand near a ${STATION[R.station].toLowerCase()}.`);
      const trial = copyInv(p.inv); for (const [id, n] of R.need) { const k = n - (short.find(e => e[0] === id) || [0, 0])[1]; if (k) takeFrom(trial, id, k); }
      if (addTo(trial, R.out, R.n)) return tell(p, 'Your bag is full.');
      p.inv = trial; for (const [id, k] of short) A0.spend(t, id, k); p.send({ t: 'made', id: R.out, n: R.n }); h.inv(p); h.dirty = true; A0.stores(); A0.resheet(false);
    };
    OPS.craft = (h, p, m) => {
      const R = m && Number.isInteger(m.r) ? RECIPES[m.r] : null, act = h.wild >= 3 || (h.top && h.top.wild >= 3); if (!R) return;
      if (R.act && !act) return tell(p, 'That cannot be made in this world.');
      if (act && R.old) return tell(p, 'Here a vigil fire takes heartwood.');
      if (act && R.out === I.hearth && actOf(h) && actOf(h).towns.length) return tell(p, 'The first fire is lit already.');
      if (R.church) { const A0 = actOf(h); if (!A0 || !A0.v2) return tell(p, A0 ? 'That cannot be made in this world.' : 'That only works above ground.'); if (A0.towns.length !== R.church || A0.towns.every(t => A0.church(t))) return tell(p, 'No town is waiting for a church.'); }
      if (ITEMS[R.out].pot && (h.wild >= 4 || (h.top && h.top.wild >= 4))) return tell(p, 'Only an apothecary can brew that. One comes to the town in the Marsh when it has held its night.');
      if (!R.act || !ITEMS[R.out].gear) return craft(h, p, m);
      const had = p.inv.slice(); craft(h, p, m); // arms and armour of the rare things carry power, as strong as whoever made them
      const s = p.inv.find((s, i) => s && s[0] === R.out && !had.some(q => q && q === s) && s[3] && !s[3][0] && !(had[i] && JSON.stringify(had[i]) === JSON.stringify(s))); if (s) { const it = ITEMS[R.out], l = clamp(p.lvl + 1, 6, MAXLVL); s[3] = [1, l, rnd(60000), rollPowers(it.slot, l, 2), ...(it.wpn ? [l] : [])]; h.inv(p); }
    };
    const wake0 = Host.prototype.respawn; Host.prototype.respawn = function (p, here) {
      const A0 = !here && actOf(this), w = A0 && A0.v2 ? A0.wake(p) : null; if (!w) return wake0.call(this, p, here);
      p.dead = 0; p.hp = p.c.life; p.mp = Math.max(p.mp, p.c.mana * .5); p.tp = 1; p.x = w[0]; p.y = w[1]; p.send({ t: 'go', x: p.x, y: p.y }); tell(p, `You wake at the church of ${w[2].name}.`);
    };
    const op = fn => (h, p, m) => { const A0 = actOf(h); if (!A0) return h.top && h.top.wild >= 3 ? tell(p, 'That only works above ground.') : undefined; const t = A0.tw.town(m.id); if (t && !t.fixed) fn(A0, p, t, m); };
    const by = fn => op((A0, p, t, m) => { if (dist(p.x, p.y, t.x + .5, t.y + .5) > 6) return; if (t.over) return tell(p, `${t.name} is overrun.`); fn(A0, p, t, m); A0.h.dirty = true; A0.resheet(false); });
    Object.assign(OPS, {
      agive: by((A0, p, t) => { // everything the next growth still needs that this hero carries
        let n = 0; for (const [id, want] of A0.cost(t)) { const k = Math.min(want - A0.have(t, id), countOf(p.inv, id)); if (k <= 0) continue; const back = A0.put(t, id, k); takeFrom(p.inv, id, k - back); n += k - back; }
        if (n) A0.h.inv(p); else tell(p, 'You carry nothing the store still needs.'); }),
      aput: by((A0, p, t, m) => { if (!MAT.has(m.i)) return; const k = countOf(p.inv, m.i), back = A0.put(t, m.i, k); if (back === k) return tell(p, k ? 'The store holds no more of that.' : 'You carry none.'); takeFrom(p.inv, m.i, k - back); A0.h.inv(p); }),
      atake: by((A0, p, t, m) => { if (!MAT.has(m.i)) return; const k = Math.min(int(m.n, 1, m.i === I.coin ? 999 : 99, 10), A0.have(t, m.i)); if (!k) return; const left = addTo(p.inv, m.i, k); if (left === k) return tell(p, 'Your bag is full.'); A0.spend(t, m.i, k - left); A0.h.inv(p); }),
      abell: op((A0, p, t, m) => { const atC = A0.nearChurch(p, t); if (!atC && dist(p.x, p.y, t.x + .5, t.y + .5) > 6) return; if (t.over) return tell(p, `${t.name} is overrun.`); A0.bell(p, t, !!m.now, atC); A0.h.dirty = true; A0.resheet(false); }),
      aarm: by((A0, p, t, m) => A0.arm(p, t, m.w ? 1 : 0)),
      aride: by((A0, p, t, m) => {
        const to = A0.net(t).find(o => o.id === m.to); if (!to || to === t) return; if (A0.sg && A0.sg.on && A0.sg.t !== to) return tell(p, 'Not while a town is under attack.'); if (to.over) return tell(p, `${to.name} is overrun. Go on foot.`);
        const i = A0.tw.spot(to.x, to.y + 1, 6, null), [x, y] = i >= 0 ? [tx(i), ty(i)] : A0.tw.freeNear(to.x, to.y + 1); p.x = x + .5; p.y = y + .5; p.tp = 1; p.look = 0; p.send({ t: 'go', x: p.x, y: p.y }); tell(p, `You take the road to ${to.name}.`); }),
      acall: op((A0, p, t, m) => { if (t.size > 2 && !A0.v2) A0.call(p, t, m.w ? 1 : 0, +m.x, +m.y); })
    });

    // ---- the screen's side: TownClient learns the act ----
    const C = TownClient.prototype;
    const msg = C.msg; C.msg = function (m) {
      if (m && REG) Act.screen = this;
      if (m && m.t === 'act') { this.act = { v2: m.v === 2, def: m.def | 0, ask: m.ask || 0, seals: m.s, done: !!m.d, can: !!m.can, king: !!m.king, towns: m.l.map(([id, k, size, over, net, war, ch, rb]) => ({ id, k, size, over, net, war, ch: ch | 0, rb })), sg: m.g ? { id: m.g[0], on: !!m.g[1], wave: m.g[2], waves: m.g[3], left: m.g[4], hp: m.g[5] / 2 } : null, beacons: m.b || [], at: performance.now() }; return true; }
      if (m && m.t === 'astore') { this.stock = { id: m.id | 0, g: new Map(Array.isArray(m.g) ? m.g : []) }; return true; }
      if (m && m.t === 'town1' && m.re && !(this.sheet && this.sheet.id === m.id)) return true;
      return msg.call(this, m);
    };
    const near = (l, x, y) => l.filter(Boolean).sort((a, b) => dist(a[0], a[1], x, y) - dist(b[0], b[1], x, y))[0] || null;
    const lost = t => t ? { x: t.x, y: t.y } : null, count = s => [0, 1, 2].filter(k => s & 1 << k).length;
    const GOAL = C.goal = function () { // what there is to do next in the act: one or two rows at the top of the quest list
      const a = this.act; if (!a || !REG) return []; const T0 = a.towns, by = id => this.towns.get(id), full = T0.some(t => t.size > 2), out = [], w = Act.world, me = Act.me || [CX, CY];
      const row = (title, line, where, cnt, done) => out.push({ id: 'a' + out.length, title, line, count: cnt || '', done: !!done, where: where || null, act: 1 });
      const over = T0.find(t => t.over), sg = a.sg && by(a.sg.id);
      if (a.king) row('The Hollow King', a.v2 ? 'He is awake. Stand together, and kill his guard when he hides behind it.' : 'He is awake. Call on your towns with the horn.', { x: REG.court[0], y: REG.court[1] });
      else if (over) { const t = by(over.id); row(`${t ? t.name : 'A town'} is overrun`, a.v2 ? 'Kill everything that holds it, and the town is yours as if it had held.' : 'Kill everything that holds it, and it grows as if it had won.', lost(t), `${over.over} left`); }
      else if (sg) row(a.sg.on ? `Hold ${sg.name}` : `${sg.name} is waiting for night`, a.sg.on ? 'Keep the dead away from the fire. If it goes out, the town is lost.' : 'The dead come at nightfall. Build defences, or ring the bell again to call them now.', lost(sg), a.sg.on ? `Wave ${Math.max(1, a.sg.wave)} of ${a.sg.waves}` : '');
      if (!T0.length) row('A fire against the dark', a.v2 ? 'You came looking for Gravehaven and have not found it. Night is coming. Make a Campfire and set it down in the calm land.' : 'Make a Campfire and set it down in the calm land. Settlers will follow the light.');
      if (a.v2 && a.ask && !a.king && !over && !sg) { const t = by(a.ask[1]); row(`${a.ask[0]} has work for you`, `Speak to them${t ? ' in ' + t.name : ''}. Look for the mark over their head.`, t ? { x: t.x, y: t.y } : null); }
      if (a.v2) { if (a.done && !a.king) row('Act one is done', 'Something is knocking behind the King’s stone. You can call the King out again each day.', null, '', true); return out; } // there the quests themselves say what comes next
      if (!T0.length) ; else if (!T0.some(t => t.size)) row('Grow into a hamlet', 'Set down what defences you can, then ring the bell at the fire. They come that night.', lost(by(T0[0].id)));
      else if (!full) { const b = [...T0].sort((x, y) => y.size - x.size)[0], t = by(b.id); row(`Raise ${t ? t.name : 'a town'} to a full town`, `It is a ${SIZE[b.size].toLowerCase()} now. Only a full town can stand against the King.`, lost(t), `${b.size} of 3`); }
      if (T0.some(t => t.size) && T0.length < A.MAX && !a.done) row(T0.length < 2 ? 'A second fire' : 'A third fire', 'Craft a vigil fire from heartwood and carry it to a region with no town. Beacons bring a road.', null, `${T0.length} of ${A.MAX}`);
      if (T0.length && !a.done && a.seals !== 7) { const m = w && w.mouths ? near(w.mouths.map((m, d) => m && !(a.seals & 1 << d) ? m : null), me[0], me[1]) : null; row('The King’s three seals', 'The master of each dungeon keeps one: in the Barrows, the Hills and the Marsh.', m && { x: m[0], y: m[1] }, `${count(a.seals)} of 3`); }
      if (!a.done && a.seals === 7 && full && !a.king) row('The King’s stone', a.can ? 'Touch the stone in his court at the far end of the Barrows. Bring everyone.' : 'The stone is cold until dawn.', { x: REG.court[0], y: REG.court[1] });
      if (a.done && !a.king) row('Act one is done', 'The gate to the next land is still shut. The King can be called again each day.', null, '', true);
      return out;
    };
    const journal = C.journal; C.journal = function () { const l = journal.call(this); if (this.act && this.act.v2) for (const r of l) { const q = this.quests.find(q => q.id === r.id); if (q && TOWN.QUESTS[q.k].kind === 'act') { r.drop = null; if (r.done && TOWN.QUESTS[q.k].what === 'next') { r.line = 'Speak to the one who answers the new fire.'; r.where = { x: q.x, y: q.y }; } } } return GOAL.call(this).concat(l); }; // the main line cannot be given up
    C.stockOf = function (id) { return this.stock && this.stock.id ? this.stock.g.get(id) || 0 : 0; }; // how much of a thing the store of the town this hero stands in holds
    C.calls = function () { // the horn: every strike and squad the towns can send
      const a = this.act; if (!a) return []; const past = Math.floor((performance.now() - a.at) / 1000), out = [];
      for (const t of a.towns) if (t.war) { const n = (this.towns.get(t.id) || {}).name || '', [shots, sq, c0, c1] = t.war;
        out.push({ id: t.id, k: t.k, w: 0, name: STRIKE[t.k].n, note: STRIKE[t.k].d, town: n, left: shots, wait: Math.max(0, c0 - past), ready: shots > 0 && c0 - past <= 0 }, { id: t.id, k: t.k, w: 1, name: SQUADS[t.k].n, note: SQUADS[t.k].d, town: n, left: sq === 1 ? 1 : 0, out: sq === 2, wait: Math.max(0, c1 - past), ready: sq === 1 && c1 - past <= 0 }); }
      return out;
    };
    const sheetView = C.sheetView; C.sheetView = function () { const s = this.sheet; return s && s.a ? { act: s, title: `${s.v === 2 ? (s.size > 2 ? 'Town' : 'Camp') : SIZE[s.size]} in ${REGIONS[s.k].name}`, comfort: [], rename: null } : sheetView.call(this); }; // towns keep the name they were given (Nick, 2026-12-31)
    const talkView = C.talkView; C.talkView = function () { // what the specialists of a world of kind 4 do, in words and with the message each button sends
      const v = talkView.call(this), m = this.talking; if (v && this.act && this.act.v2) v.quests.forEach(q => { if (q.story) q.drop = null; }); // the main line cannot be given up
      if (v && m && this.act && this.act.v2 && m.hi >= 0 && !m.busy) { // their own words, by how far the town has come (TOWN.ACTSAY), and the parts of the story they tell by now (TOWN.TALES)
        const a = this.act, n = this.folk.get(m.n), role = n && ROLES[n.role], t = n && a.towns.find(t => t.id === n.town), held = a.towns.filter(t => t.size > 2).length;
        const say = role && (TOWN.ACTSAY || {})[role.key], l = say && t && ((a.done && say.end) || (t.size > 2 && say.town) || say.camp || say.town);
        if (l && m.fin === undefined) v.line = TOWN.fill(l[m.hi % l.length], { town: v.town });
        if (role) { v.lore = (TOWN.TALES || []).filter(x => x.by === role.key && held >= (x.held || 0) && (!x.end || a.done)).map(x => ({ title: x.title, text: x.text })); v.loreTitle = 'The story so far'; }
      }
      if (!v || !m || !m.sv) return v; v.svcFirst = true; const def = m.sv[0] | 0, me = this, nm = id => ITEMS[id].name.toLowerCase();
      const has = (inv, id, n) => countOf(inv || [], id) + me.stockOf(id) >= n, q = s => s && s[3] ? s[3][0] : 0, gear = s => s && ITEMS[s[0]].gear;
      const S2 = {
        fortify: { ic: I.post, label: def >= V.FORT.length ? 'Defences at their strongest' : 'Stronger defences', verb: 'Do it', note: def >= V.FORT.length ? `Level ${def} of ${V.FORT.length}. There is no more to be done.` : `To level ${def + 1} of ${V.FORT.length}. Every arrow post, stone thrower and stake in every town hits harder and stands longer.`, cost: () => def >= V.FORT.length ? '' : `${V.FORT[def]} ${nm(I.heart)}`, can: inv => def < V.FORT.length && has(inv, I.heart, V.FORT[def]) },
        temper: { label: 'Temper it', needsItem: true, cost: s => gear(s) && (ITEMS[s[0]].dmg || ITEMS[s[0]].arm) && plusOf(s) < V.TEMPER.length ? `${V.TEMPER[plusOf(s)]} ${nm(I.blue)}` : '' },
        brewh: { ic: I.hpot, label: 'Health potions', verb: 'Brew', note: `Makes ${V.BREWN}. Restores nearly half your life.`, cost: () => `${V.BREW} ${nm(I.mire)}`, can: inv => has(inv, I.mire, V.BREW) },
        brewm: { ic: I.mpot, label: 'Mana potions', verb: 'Brew', note: `Makes ${V.BREWN}. Restores half your mana.`, cost: () => `${V.BREW} ${nm(I.mire)}`, can: inv => has(inv, I.mire, V.BREW) },
        carve: { label: 'Carve power into it', needsItem: true, cost: s => gear(s) && q(s) < 2 ? `${V.CARVE[q(s)]} ${nm(I.salt)}` : '' },
        recut: { label: 'Cut its powers anew', needsItem: true, cost: s => gear(s) && q(s) > 0 && q(s) < 3 ? `${V.RECUT[q(s) - 1]} ${nm(I.salt)}` : '' } };
      const DOES = { temper: `Tempering makes a weapon hit harder and armour guard better, up to ${V.TEMPER.length} times. It costs ${nm(I.blue)}. Tap the thing in your bag below.`, carve: `Carving gives plain gear a power, or magic gear a second set. Cutting anew rolls the powers again. Both cost ${nm(I.salt)}. Tap the thing in your bag below.` };
      for (const x of v.services) if (DOES[x.key]) v.does = DOES[x.key];
      v.services = v.services.map(x => S2[x.key] ? { key: x.key, op: x.op, needsItem: false, ...S2[x.key] } : x); return v;
    };
    const snap = C.snap; C.snap = function (s) { snap.call(this, s); this.units = (s && s.u || []).map(([id, k, x, y, hp, a, sw]) => ({ id, k, x: x / 32, y: y / 32, hp, a: a / 10, sw: !!sw })); };
  }
  install();
  // For the page: the middle of the church a hero at px, py sets down by pointing at tile i. That tile, or two steps off when it is nearer, so that the hero is not walled in.
  const churchC = (px, py, i) => { const fx = Math.floor(px), fy = Math.floor(py), dx = tx(i) - fx, dy = ty(i) - fy; if (Math.max(Math.abs(dx), Math.abs(dy)) >= 2 || (!dx && !dy)) return i; const x = fx + Math.sign(dx) * 2, y = fy + Math.sign(dy) * 2; return inMap(x, y) ? at(x, y) : i; };
  return { A, SIZE, STRIKE, SQUADS, RAREKEY, MATS, DEFS, CAST, ActHost, churchC, screen: null, world: null, me: null };
})();
if (typeof module !== 'undefined') module.exports = Act;
