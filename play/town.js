'use strict';
// MattBox towns: the rules. A vigil fire founds a homestead; what players build there and the deeds they do give it renown;
// renown and time bring settlers, who raise their own houses tile by tile; settlers keep shops and hand out quests.
// Loads after game.js and town-data.js. It needs no edits inside game.js: Towns.install() (run at the bottom of this file)
// wraps the few Host methods and OPS it has to hear from, and the only line the game adds is Towns.attach(host, save)
// straight after `new Host(save)`. The only global this file makes is Towns. See README.md for the full list of joins.
const Towns = (() => {
  const { NAME, T, ROLES, ROLE, QUESTS, BUILD, COMFORT, DEED } = TOWN; // NAME: the first town's name, which is the game's
  const tx = i => i % W, ty = i => Math.floor(i / W);
  const inMap = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1;
  const NATURAL = new Set([O.NONE, O.TREE, O.PINE, O.BRANCH, O.PEBBLES, O.TALL, O.BERRY, O.BUSH, O.ROCK, O.COAL, O.COPPER, O.FLOWER, RARE.HEART, RARE.SALT, RARE.BLUE, RARE.MIRE]); // what settlers may clear to build
  const made = g => g === G.FLOOR || g === G.PATH;
  const isWall = o => o === O.WOODWALL || o === O.STONEWALL || o === O.BRICKWALL;
  const FRONT = [[0, 1], [-1, 0], [0, -1], [1, 0]]; // the way a house faces for each quarter turn
  const RING = [[0, 2], [2, 0], [0, -2], [-2, 0], [1, 2], [2, -1], [-1, -2], [-2, 1], [2, 1], [1, -2], [-2, -1], [-1, 2], [1, 1], [-1, -1], [1, -1], [-1, 1]]; // where folk stand at the fire
  const int = (v, a, b, d) => Number.isFinite(+v) ? clamp(Math.floor(+v), a, b) : d;

  // Where every tile of a house lands on the map. rot 0 faces south, 1 west, 2 north, 3 east.
  function layout(bkey, x0, y0, rot) {
    const t = BUILD[bkey].t, h = t.length, w = t[0].length, cells = [], roofs = []; let door = null;
    const turn = (c, r) => rot === 0 ? [c, r] : rot === 1 ? [h - 1 - r, c] : rot === 2 ? [w - 1 - c, h - 1 - r] : [r, w - 1 - c];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const [dx, dy] = turn(c, r), ch = t[r][c]; cells.push([x0 + dx, y0 + dy, ch, r]); if (ch === 'D') door = [x0 + dx, y0 + dy]; }
    for (let r = 0, from = 0, span = ''; r <= h - 1; r++) { // roofs: runs of rows whose walls reach equally far
      const row = r < h - 1 ? t[r] : '', a = row.search(/[#DW]/), b = row.length - 1 - row.split('').reverse().join('').search(/[#DW]/), s = a < 0 ? '' : a + ',' + b;
      if (s !== span) {
        if (span) { const [c0, c1] = span.split(',').map(Number), p = turn(c0, from), q = turn(c1, r - 1); roofs.push({ x: x0 + Math.min(p[0], q[0]), y: y0 + Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]) + 1, h: Math.abs(p[1] - q[1]) + 1 }); }
        span = s; from = r;
      }
    }
    const [fx, fy] = FRONT[rot];
    return { x: x0, y: y0, w: rot & 1 ? h : w, h: rot & 1 ? w : h, rot, cells, roofs, door, porch: [door[0] + fx, door[1] + fy], home: [door[0] - fx, door[1] - fy] };
  }
  // What one letter of a house plan puts on the map: [object, ground]. undefined leaves that layer alone.
  const cellTile = (ch, wall) => ch === '#' ? [wall, G.PATH] : ch === '.' ? [0, G.FLOOR] : ch === 'D' ? [O.DOOR, G.FLOOR] : ch === 'W' ? [O.WINDOW, G.PATH]
    : ch === 'b' ? [O.BED, G.FLOOR] : ch === 'k' ? [O.KILN, G.FLOOR] : ch === 'n' ? [O.BENCH, G.FLOOR] : ch === 'L' ? [O.LANTERN, G.PATH]
    : ch === ',' ? [0, G.PATH] : ch === 'g' ? [O.GRAVE, undefined] : ch === 'p' ? [O.PILLAR, G.PATH] : [0, undefined];
  const ORDER = ' .#WDbknL,gp'; // the order a house goes up in: clear, floor, walls, door, furniture, yard

  class Towns {
    static attach(h, save) { h.town = new Towns(h, save && save.tw); Towns.live = h.town; return h.town; }

    constructor(h, s) {
      this.h = h; this.clock = 0; this.day = 0; this.list = []; this.folk = new Map(); this.quests = []; this.own = new Map();
      this.deeds = { ruins: 0, king: 0 }; this.story = {}; this.stock = new Map(); this.laid = new Map(); this.falls = 0; this.nextN = 10; this.nextQ = 1; this.nextT = 1;
      this.wasNight = isNight(h.t); this.slowT = 0; this.surveyT = 9; this.watchT = 0; this.dirty = new Set();
      // The first town, where everyone starts. It is town 0 and it never changes.
      const e = { id: 0, name: NAME, x: CX, y: CY, fixed: 1, cool: {}, plots: [], fix: [], jobs: [], tier: 0, deeds: 0 };
      this.list.push(e);
      ROLES.filter(r => r.fixed).forEach((r, k) => { // each on open ground of the square, well clear of every door
        const n = { id: k + 1, town: 0, role: r.i, name: r.names[0], x: 0, y: 0, a: 1.57, plot: -1, st: 'fixed', path: [], mark: 0, at: -1, post: at(CX + r.fixed[0], CY + r.fixed[1]) };
        let i = this.spot(CX + r.fixed[0], CY + r.fixed[1], 9, n); if (i < 0) { const [x, y] = this.freeNear(CX + r.fixed[0], CY + r.fixed[1]); i = at(x, y); }
        n.x = tx(i) + .5; n.y = ty(i) + .5; n.at = i; n.a = Math.atan2(CY + .5 - n.y, CX + .5 - n.x); this.folk.set(n.id, n);
      });
      if (s && typeof s === 'object') this.load(s);
    }

    // ---- saving ----
    save() {
      const homes = this.list.filter(t => !t.fixed);
      return { v: 1, clock: Math.round(this.clock), day: this.day, deeds: this.deeds, story: this.story, nextN: this.nextN, nextQ: this.nextQ, nextT: this.nextT, cool0: this.list[0].cool,
        towns: homes.map(t => ({ id: t.id, name: t.name, x: t.x, y: t.y, born: Math.round(t.born), last: Math.round(t.last), deeds: t.deeds, works: t.works, cool: t.cool,
          plots: t.plots.map(p => [p.role, p.b, p.x, p.y, p.rot, p.built ? 1 : 0]), fix: t.fix, rd: [...t.road].map(i => b36(i, ixLen())).join(''), ...(t.size === undefined ? null : { size: t.size }) })),
        folk: [...this.folk.values()].filter(n => n.st !== 'fixed').map(n => [n.id, n.town, n.role, n.name, n.plot, n.st === 'lost' || n.st === 'follow' ? 1 : 0, +n.x.toFixed(1), +n.y.toFixed(1)]),
        q: this.quests.map(q => [q.id, q.k, q.town, q.st, q.prog, q.need, q.a, q.x, q.y, q.s || 0, q.npc || 0]) };
    }
    load(s) { // a save is only ever trusted as far as it can be checked
      this.clock = int(s.clock, 0, 1e9, 0); this.day = int(s.day, 0, 1e7, 0);
      this.deeds = { ruins: int(s.deeds && s.deeds.ruins, 0, 999, 0), king: int(s.deeds && s.deeds.king, 0, 999, 0) };
      if (s.story && typeof s.story === 'object') for (const q of QUESTS) if (q.story && s.story[q.key]) this.story[q.key] = 1;
      const cool = c => { const o = {}; if (c && typeof c === 'object') for (const q of QUESTS) if (Number.isFinite(c[q.key])) o[q.key] = c[q.key]; return o; };
      this.list[0].cool = cool(s.cool0);
      for (const v of Array.isArray(s.towns) ? s.towns.slice(0, this.h.wild >= 3 ? 4 : T.MAX) : []) {
        if (!v || !inMap(v.x | 0, v.y | 0) || this.list.some(t => t.id === v.id) || !Number.isInteger(v.id) || v.id < 1) continue;
        const t = this.blank(v.id, cleanName(v.name, 'Homestead'), v.x | 0, v.y | 0);
        t.born = int(v.born, 0, 1e9, 0); t.last = int(v.last, 0, 1e9, 0); t.deeds = int(v.deeds, 0, 9999, 0); t.works = int(v.works, 0, 3, 0); t.cool = cool(v.cool); t.next = this.clock + 5;
        this.list.push(t); this.own.set(at(t.x, t.y), t.id);
        for (const p of Array.isArray(v.plots) ? v.plots.slice(0, 24) : []) {
          if (!Array.isArray(p) || !ROLES[p[0]] || !BUILD[p[1]] || !inMap(p[2] | 0, p[3] | 0)) continue;
          const L = layout(p[1], p[2] | 0, p[3] | 0, p[4] & 3); if (L.cells.some(([x, y]) => !inMap(x, y))) continue;
          t.plots.push({ role: p[0], b: p[1], x: L.x, y: L.y, rot: L.rot, built: 1, was: p[5] ? 1 : 0, L }); for (const [x, y] of L.cells) this.own.set(at(x, y), t.id);
        }
        for (const f of Array.isArray(v.fix) ? v.fix.slice(0, 60) : []) if (Array.isArray(f) && Number.isInteger(f[0]) && f[0] >= 0 && f[0] < N && (f[1] === O.LANTERN || f[1] === O.PILLAR)) { t.fix.push([f[0], f[1]]); this.own.set(f[0], t.id); }
        if (typeof v.rd === 'string') for (let k = 0, ix = ixLen(); k + ix <= v.rd.length && k < 2000; k += ix) { const i = parseInt(v.rd.slice(k, k + ix), 36); if (i >= 0 && i < N && !this.own.has(i)) t.road.add(i); }
        if (t.size !== undefined) t.size = int(v.size, 0, 3, 0);
        t.tier = this.tierOf(t);
        // whatever was half done when the world was last saved is finished now
        if (this.h.w.o[at(t.x, t.y)] !== O.LANTERN) this.put([at(t.x, t.y), O.LANTERN], true);
        t.plots.forEach(p => { for (const st of this.buildSteps(t, p, p.was)) this.put(st, true); });
        for (const [i, o] of t.fix) this.put([i, o], true);
        if (t.works < t.tier) for (let k = t.works + 1; k <= t.tier; k++) this.works(t, k);
        this.roofs(t);
      }
      for (const f of Array.isArray(s.folk) ? s.folk.slice(0, 60) : []) {
        if (!Array.isArray(f) || !Number.isInteger(f[0]) || f[0] < 10 || this.folk.has(f[0]) || !ROLES[f[2]] || ROLES[f[2]].fixed) continue;
        const t = this.town(f[1]); if (!t || t.fixed) continue;
        const plot = Number.isInteger(f[4]) && t.plots[f[4]] && t.plots[f[4]].role === f[2] ? f[4] : -1, lost = f[5] === 1;
        if (plot < 0 && !lost && !ROLES[f[2]].rescue) continue;
        const n = { id: f[0], town: t.id, role: f[2], name: ROLES[f[2]].names.includes(f[3]) ? f[3] : ROLES[f[2]].names[0], x: 0, y: 0, a: 1.57, plot, st: lost ? 'lost' : 'idle', path: [], mark: 0, at: -1 };
        const [x, y] = lost && inMap(f[6] | 0, f[7] | 0) ? [f[6] | 0, f[7] | 0] : plot >= 0 ? t.plots[plot].L.porch : [t.x, t.y + 2];
        const [fx, fy] = this.freeNear(x, y); n.x = fx + .5; n.y = fy + .5; this.folk.set(n.id, n);
      }
      for (const n of this.folk.values()) if (n.st !== 'fixed') { // nobody wakes in a doorway, whatever the save says
        const t = this.town(n.town), here = at(Math.floor(n.x), Math.floor(n.y)), to = n.st === 'lost' ? (this.fit(here) ? here : this.spot(tx(here), ty(here), 9, n)) : n.plot >= 0 ? this.stand(t, n) : this.gather(t, n);
        if (to >= 0) { n.x = tx(to) + .5; n.y = ty(to) + .5; n.at = to; n.a = Math.atan2(t.y + .5 - n.y, t.x + .5 - n.x); }
      }
      for (const v of Array.isArray(s.q) ? s.q.slice(0, 40) : []) {
        if (!Array.isArray(v) || !QUESTS[v[1]] || !this.town(v[2])) continue;
        const q = { id: int(v[0], 1, 1e9, 0), k: v[1], town: v[2], st: v[3] === 2 ? 2 : 1, prog: int(v[4], 0, 999, 0), need: int(v[5], 1, 999, 1), a: Array.isArray(v[6]) ? v[6].slice(0, 2).map(n => int(n, -1, 99999, 0)) : [],
          x: int(v[7], 0, W - 1, 0), y: int(v[8], 0, H - 1, 0), s: Array.isArray(v[9]) ? v[9].slice(0, 20).map(n => int(n, 0, 99, 0)) : 0, npc: int(v[10], 0, 1e9, 0) };
        if (q.id && !this.quests.some(o => o.id === q.id)) this.quests.push(q);
      }
      const top = (a, b) => Math.max(int(a, 1, 1e9, 1), b + 1);
      this.nextN = top(s.nextN, Math.max(9, ...this.folk.keys())); this.nextQ = top(s.nextQ, Math.max(0, ...this.quests.map(q => q.id))); this.nextT = top(s.nextT, Math.max(0, ...this.list.map(t => t.id)));
      for (const n of this.folk.values()) if (n.st === 'lost' && !this.quests.some(q => q.npc === n.id)) this.folk.delete(n.id); // nobody is looking for them any more
    }
    blank(id, name, x, y) { return { id, name, x, y, born: this.clock, last: this.clock, next: this.clock + T.FIRST, deeds: 0, cool: {}, plots: [], fix: [], road: new Set(), works: 0, jobs: [], tier: 0, want: 'soon', acc: 0, sv: null, comfort: 0, ...(this.h.wild >= 3 ? { size: 0 } : null) }; } // size: 0 to 3, only in an act world, where a town grows by its battles (act.js)

    // ---- small answers ----
    town(id) { return this.list.find(t => t.id === id); }
    homes() { return this.list.filter(t => !t.fixed); }
    folkOf(t) { return [...this.folk.values()].filter(n => n.town === t.id); }
    who(t, key) { for (const n of this.folk.values()) if (n.town === t.id && ROLES[n.role].key === key && (t.fixed || n.st === 'fixed' || (n.plot >= 0 && t.plots[n.plot].built))) return n; return null; }
    pop(t) { return t.plots.filter(p => p.built).length; }
    tierOf(t) { if (t.size !== undefined) return t.size; const n = this.pop(t); let k = 0; for (let i = 0; i < T.POP.length; i++) if (n >= T.POP[i]) k = i; return k; }
    renown(t) { return Math.floor(t.comfort || 0) + t.deeds + DEED.pop * this.pop(t) + DEED.ruin * Math.min(DEED.ruins, this.deeds.ruins) + (this.deeds.king ? DEED.king : 0); }
    claims(x, y, r) { return this.list.some(t => !t.fixed && Math.hypot(x - t.x - .5, y - t.y - .5) < T.R + r - 4); } // a claim counts as lit ground: monsters do not rise in it, and idle ones turn back at its edge
    fireAt(i) { return this.list.find(t => !t.fixed && at(t.x, t.y) === i); }
    say(m) { this.h.all({ t: 'say', k: 0, m }); }
    passable(i, blocked, clearing) { const w = this.h.w, o = w.o[i], d = OBJ[o]; return !isWater(w.g[i]) && !(d && d.solid && !(o === O.DOOR && this.own.has(i)) && !(clearing && this.open(i))) && !(blocked && blocked.has(i)); } // villagers open their own doors, never a player's // clearing: trees and rocks count as open, because a road will be cut through them
    // ---- where townsfolk may stand: never in a doorway, never beside one, never on the way out of one ----
    planned() { // the doors of every plot, standing or still to be built
      let k = 0; for (const t of this.list) k += 1000 + t.plots.length;
      if (this.pdK !== k) { this.pdK = k; this.pd = new Set(); for (const t of this.list) for (const p of t.plots) this.pd.add(at(p.L.door[0], p.L.door[1])); }
      return this.pd;
    }
    byDoor(x, y) { // a door within 2 tiles (anyone's, open or shut), or one straight ahead with nothing between
      const w = this.h.w, D = this.planned(), door = j => w.o[j] === O.DOOR || w.o[j] === O.DOOROPEN || D.has(j);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (inMap(x + dx, y + dy) && door(at(x + dx, y + dy))) return true;
      for (const [dx, dy] of FRONT) for (let k = 1; k <= 6; k++) { const X = x + dx * k, Y = y + dy * k; if (!inMap(X, Y)) break; const j = at(X, Y); if (door(j)) return true; if (OBJ[w.o[j]] && OBJ[w.o[j]].solid) break; }
      return false;
    }
    fit(i) { const w = this.h.w, x = tx(i), y = ty(i); return inMap(x, y) && !w.o[i] && !isWater(w.g[i]) && w.g[i] !== G.FLOOR && !this.mouth(i) && !this.byDoor(x, y); } // open ground out of doors
    taken(n) { const out = new Set(); for (const o of this.folk.values()) if (o !== n) out.add(o.at >= 0 ? o.at : at(Math.floor(o.x), Math.floor(o.y))); return out; }
    spot(x, y, r, n, also) { // the nearest tile to x, y where n may stand; -1 if there is none within r
      const taken = this.taken(n), c = [];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (inMap(x + dx, y + dy)) c.push([dx * dx + dy * dy + hash(x + dx, y + dy, 77) * .5, at(x + dx, y + dy)]);
      c.sort((a, b) => a[0] - b[0]);
      for (const [, i] of c) if (!taken.has(i) && this.fit(i) && (!also || also(i))) return i;
      return -1;
    }
    stand(t, n) { // by day, and while building: out in front of their own house, to one side of the way to the door
      const p = t.plots[n.plot]; if (!p) return this.gather(t, n);
      if (p.stand >= 0 && this.fit(p.stand) && !this.taken(n).has(p.stand)) return p.stand;
      if (!(p.standT > this.clock)) {
        const L = p.L, [fx, fy] = FRONT[L.rot], side = n.plot & 1 ? 1 : -1, porch = at(L.porch[0], L.porch[1]), seen = new Set([porch]), q = [porch];
        for (let k = 0; k < q.length; k++) for (const [dx, dy] of FRONT) { const X = tx(q[k]) + dx, Y = ty(q[k]) + dy, j = at(X, Y); if (inMap(X, Y) && Math.abs(X - L.door[0]) <= 8 && Math.abs(Y - L.door[1]) <= 8 && !seen.has(j) && this.passable(j)) { seen.add(j); q.push(j); } }
        p.stand = this.spot(L.door[0] + fx * 3 - fy * 2 * side, L.door[1] + fy * 3 + fx * 2 * side, 5, n, i => seen.has(i) && Math.hypot(tx(i) - t.x, ty(i) - t.y) <= T.R + 2);
        p.standT = this.clock + 20; // if there is nowhere, look again in a while
      }
      return p.stand >= 0 ? p.stand : this.gather(t, n);
    }
    gather(t, n) { // round the fire
      const taken = this.taken(n), k = Math.max(0, this.folkOf(t).indexOf(n));
      if (n.ring >= 0 && this.fit(n.ring) && !taken.has(n.ring)) return n.ring;
      for (let j = 0; j < RING.length; j++) { const [dx, dy] = RING[(k + j) % RING.length], i = at(t.x + dx, t.y + dy); if (!taken.has(i) && this.fit(i)) return n.ring = i; }
      for (const r of [8, T.R + 4]) { const i = this.spot(t.x, t.y + 1, r, n); if (i >= 0) return n.ring = i; }
      return at(Math.floor(n.x), Math.floor(n.y)); // doors on every side: they stay where they are
    }
    freeNear(x, y) { for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && inMap(x + dx, y + dy) && !solidAt(this.h.w, x + dx, y + dy)) return [x + dx, y + dy]; return [x, y]; }
    standing(i) { const x = tx(i), y = ty(i), r = .28; return [...this.h.players.values()].filter(e => e.x + r > x && e.x - r < x + 1 && e.y + r > y && e.y - r < y + 1); }

    // ---- what the folk may touch ----
    // Only land exactly as the world made it (or bare where something was merely gathered), and roads they laid themselves.
    // Anything a player placed, planted, dug or floored is never replaced, removed or built on, and neither is a dungeon mouth.
    open(i) {
      const w = this.h.w, g = w.g[i], o = w.o[i], b = w.bo[i];
      if (this.own.has(i) || isWater(g) || this.mouth(i)) return false;
      if (!(g === w.bg[i] && !made(g)) && !(g === G.PATH && this.list.some(t => t.road && t.road.has(i)))) return false;
      return !o || (NATURAL.has(o) && (o === b || (o === O.BUSH && b === O.BERRY)));
    }
    theirs(t) { // every tile in and just around the claim that players have made their own
      const w = this.h.w, R = T.R + 5, out = [];
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const x = t.x + dx, y = t.y + dy, i = at(x, y);
        if (inMap(x, y) && !this.own.has(i) && (w.g[i] !== w.bg[i] || w.o[i] !== w.bo[i]) && !isWater(w.g[i]) && !this.open(i)) out.push(i);
      }
      return out;
    }
    flood(t, blocked) { // everywhere a player can walk to from outside the claim, if these tiles were walled
      const w = this.h.w, R = T.R + 6, seen = new Set(), q = [];
      const due = new Set(); for (const j of t.jobs) for (let k = j.k; k < j.steps.length; k++) { const o = j.steps[k][1]; if (o && OBJ[o] && OBJ[o].solid && o !== O.DOOR) due.add(j.steps[k][0]); } // walls already planned count as standing
      const pass = i => { const o = w.o[i], d = OBJ[o]; return !isWater(w.g[i]) && !(d && d.solid && o !== O.DOOR) && o !== O.SAPLING && !due.has(i) && !(blocked && blocked.has(i)); }; // a sapling is a tree before long, so it is no way through
      for (let k = -R; k <= R; k++) for (const [x, y] of [[t.x + k, t.y - R], [t.x + k, t.y + R], [t.x - R, t.y + k], [t.x + R, t.y + k]]) { const i = at(x, y); if (inMap(x, y) && !seen.has(i) && pass(i)) { seen.add(i); q.push(i); } }
      for (let k = 0; k < q.length; k++) for (const [dx, dy] of FRONT) { const x = tx(q[k]) + dx, y = ty(q[k]) + dy, j = at(x, y); if (inMap(x, y) && Math.abs(x - t.x) <= R && Math.abs(y - t.y) <= R && !seen.has(j) && pass(j)) { seen.add(j); q.push(j); } }
      return seen;
    }
    reached(set, i) { return set.has(i) || set.has(i - 1) || set.has(i + 1) || set.has(i - W) || set.has(i + W); }
    mouth(i) { // a dungeon mouth's site, with room to spare: 5 by 5, the tile players arrive on, and a tile all round
      const ms = this.h.mouths; if (!Array.isArray(ms)) return false;
      const x = tx(i), y = ty(i); return ms.some(m => Array.isArray(m) && Math.abs(x - m[0]) <= 5 && y - m[1] >= -5 && y - m[1] <= 6);
    }

    // ---- founding ----
    // Why a vigil fire cannot go on tile i, or '' if it can.
    canFound(i) {
      const w = this.h.w, x = tx(i), y = ty(i), R = T.R;
      if (this.homes().length >= T.MAX) return 'This land can keep only three vigil fires burning.';
      if (Math.hypot(x - this.list[0].x, y - this.list[0].y) < T.FAR) return 'Too close to ' + NAME + '. Carry the fire further out.'; // from the first town's own fire, wherever it stands
      if (this.homes().some(t => Math.hypot(x - t.x, y - t.y) < T.APART)) return 'Too close to another vigil fire.';
      if (Math.hypot(x - w.boss[0], y - w.boss[1]) < T.COURT) return 'Nothing will settle this close to the Hollow King.';
      if (w.sites.some(s => Math.hypot(x - s[0], y - s[1]) < T.RUIN)) return 'Too close to the old stones. Folk will not sleep beside a ruin.';
      if (Array.isArray(this.h.mouths) && this.h.mouths.some(m => Array.isArray(m) && Math.hypot(x - m[0], y - m[1]) < T.MOUTH)) return 'Too close to a way down into the dark. Folk will not sleep beside one.';
      if (x < R + 2 || y < R + 2 || x > W - R - 3 || y > H - R - 3) return 'Too close to the edge of the world.';
      let land = 0, all = 0;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R) { const j = at(x + dx, y + dy); all++; if (!isWater(w.g[j]) && NATURAL.has(w.bo[j])) land++; }
      return land < all * T.LAND ? 'There is too little open ground here for a town to grow.' : '';
    }
    found(p, i) {
      const x = tx(i), y = ty(i), used = new Set(this.list.map(t => t.name)); let name = '';
      for (let k = 0; k < TOWN.NAMES.length && (!name || used.has(name)); k++) name = TOWN.NAMES[(Math.floor(hash(x, y, this.h.w.seed) * TOWN.NAMES.length) + k) % TOWN.NAMES.length];
      const t = this.blank(this.nextT++, name, x, y); this.list.push(t); this.own.set(i, t.id);
      t.jobs.push({ plot: -1, soft: 1, steps: this.squareSteps(t, 2.3), k: 0, tries: 0 });
      this.survey(t); this.say(`${p.name} lit a vigil fire. The homestead of ${t.name} is founded.`);
      for (const q of this.quests) if (QUESTS[q.k].kind === 'found') this.ready(q);
      this.sendTowns(); this.sendQuests(); this.h.dirty = true; return t;
    }
    dissolve(t, p) { // only while nobody has come to live there
      const i = at(t.x, t.y); if (addTo(p.inv, I.vigil, 1)) return p.send({ t: 'msg', m: 'Your bag is full.' });
      this.own.delete(i); this.list = this.list.filter(o => o !== t); this.h.set(i, 0); this.h.inv(p);
      this.say(`The vigil fire of ${t.name} has been put out.`); this.sendTowns();
    }
    // Why a player may not break or build on tile i, or ''.
    guard(i) {
      const id = this.own.get(i); if (id === undefined) return '';
      const t = this.town(id); return t ? `That belongs to the folk of ${t.name}.` : '';
    }

    // ---- where houses go ----
    clearFor(t, x0, y0, w, h) { // every tile of the plot must be open ground (or a road the town laid itself), and no house or floor of anyone's may touch it
      const W0 = this.h.w; let trees = 0;
      for (let y = y0 - 1; y <= y0 + h; y++) for (let x = x0 - 1; x <= x0 + w; x++) {
        if (!inMap(x, y)) return -1;
        const i = at(x, y), g = W0.g[i], o = W0.o[i];
        if (this.own.has(i)) return -1;
        if (x < x0 || y < y0 || x >= x0 + w || y >= y0 + h) { if (g === G.FLOOR || (OBJ[o] && OBJ[o].built && o !== O.LANTERN) || o === O.COFFER || o === O.PILLAR || o === O.CHEST || o === O.BED || this.mouth(i)) return -1; continue; }
        if (!this.open(i)) return -1;
        if (o && OBJ[o].solid) trees++;
      }
      return trees;
    }
    findPlot(t, bkey) {
      const b = BUILD[bkey].t, th = b.length, tw = b[0].length, R = T.R, out = [], fx = t.x + .5, fy = t.y + .5;
      for (let rot = 0; rot < 4; rot++) {
        const w = rot & 1 ? th : tw, h = rot & 1 ? tw : th;
        for (let y0 = t.y - R; y0 + h - 1 <= t.y + R; y0++) for (let x0 = t.x - R; x0 + w - 1 <= t.x + R; x0++) {
          const cx = x0 + w / 2 - fx, cy = y0 + h / 2 - fy, d = Math.hypot(cx, cy);
          const toward = -(FRONT[rot][0] * cx + FRONT[rot][1] * cy), across = Math.abs(FRONT[rot][1] * cx - FRONT[rot][0] * cy);
          if (d > R || toward < across * .6) continue; // the door looks toward the fire, more or less
          if (Math.hypot(clamp(fx, x0, x0 + w) - fx, clamp(fy, y0, y0 + h) - fy) < 4.6) continue; // and the square stays open
          const trees = this.clearFor(t, x0, y0, w, h); if (trees < 0) continue;
          const L = layout(bkey, x0, y0, rot), off = Math.min(Math.abs(L.door[0] - t.x), Math.abs(L.door[1] - t.y));
          out.push([d + (off <= 1 ? 0 : 1.5) + (toward < across ? 1 : 0) + trees * .12 + hash(x0, y0, this.h.w.seed + t.id * 7 + rot) * 1.2, L]);
        }
      }
      out.sort((a, b) => a[0] - b[0]);
      const fire = at(t.x, t.y), porches = t.plots.map(p => at(p.L.porch[0], p.L.porch[1])).filter(i => this.route(i, fire, t, null, true));
      const open = this.flood(t), keep = this.theirs(t).filter(i => this.reached(open, i)); // what players can walk up to today, they must still be able to walk up to
      const solid = L => new Set(L.cells.filter(c => !' ,'.includes(c[2])).map(c => at(c[0], c[1]))); // everything of the house that stands in the way, its yard brazier too
      const shuts = blocked => { if (!keep.length) return false; const f = this.flood(t, blocked); return keep.some(i => !this.reached(f, i)); };
      for (const [, L] of out.slice(0, 40)) { // a road must be able to reach the new door, and still reach every door it reaches today
        const blocked = solid(L);
        if (this.route(at(L.porch[0], L.porch[1]), fire, t, blocked, true) && porches.every(i => this.route(i, fire, t, blocked, true)) && !shuts(blocked)) return L;
      }
      for (const [, L] of out.slice(0, 40)) if (!shuts(solid(L))) return L; // players have walled the fire in: the folk settle anyway and find their own way about
      return null;
    }
    // Breadth-first walk between two tiles inside a town. Villagers open doors. Returns the tiles to step on, or null.
    route(from, to, t, blocked, clearing) {
      if (from === to) return [];
      const R = T.R + 4, prev = new Map([[to, -1]]), q = [to];
      for (let k = 0; k < q.length; k++) {
        const i = q[k], x = tx(i), y = ty(i);
        if (i === from) { const path = []; for (let j = prev.get(from); j !== -1; j = prev.get(j)) path.push(j); return path; }
        for (const [dx, dy] of FRONT) {
          const nx = x + dx, ny = y + dy, j = at(nx, ny);
          if (!inMap(nx, ny) || Math.abs(nx - t.x) > R || Math.abs(ny - t.y) > R || prev.has(j) || (j !== from && !this.passable(j, blocked, clearing))) continue;
          prev.set(j, i); q.push(j);
        }
      }
      return null;
    }
    edge(t, porch) { // where a newcomer first comes into sight: walkable from the porch, at the rim of the claim, on the the first town side if it can be
      const R = T.R + 4, seen = new Set([porch]), q = [porch]; let best = -1, bs = -1e9;
      for (let k = 0; k < q.length; k++) {
        const i = q[k], x = tx(i), y = ty(i), d = Math.hypot(x - t.x, y - t.y);
        if (d >= T.R) { const ex = this.list[0].x, ey = this.list[0].y, s = ((ex - t.x) * (x - t.x) + (ey - t.y) * (y - t.y)) / (Math.hypot(ex - t.x, ey - t.y) || 1) + Math.random() * 3; if (s > bs) { bs = s; best = i; } continue; }
        for (const [dx, dy] of FRONT) { const nx = x + dx, ny = y + dy, j = at(nx, ny); if (inMap(nx, ny) && Math.abs(nx - t.x) <= R && Math.abs(ny - t.y) <= R && !seen.has(j) && this.passable(j, null, true)) { seen.add(j); q.push(j); } }
      }
      return best;
    }

    // ---- building: a job is a list of [tile, object, ground] steps, set one at a time ----
    put([i, o, g], force) { // 0 nothing to change, 1 changed, -1 someone is standing in the way
      const h = this.h, w = h.w, no = o === undefined || o === w.o[i], ng = g === undefined || g === w.g[i];
      if (no && ng) return 0;
      if (!no && OBJ[o] && OBJ[o].solid) {
        if (!force && this.standing(i).length) return -1;
        for (const m of h.mobs) if (!m.gone && Math.floor(m.x) === tx(i) && Math.floor(m.y) === ty(i)) m.gone = 1; // a monster in a wall is no monster at all
      }
      if (!no) { h.grow.delete(i); if (w.o[i] === O.CHEST) return 0; }
      h.set(i, no ? undefined : o, ng ? undefined : g); return 1;
    }
    buildSteps(t, plot, standing) { // standing: the house is already up, so only its own tiles are put right, and the grass in its yard is left alone
      const wall = TOWN.wallFor(BUILD[plot.b], t.tier), steps = [];
      if (!standing) for (const [x, y] of plot.L.cells) if (NATURAL.has(this.h.w.o[at(x, y)]) && this.h.w.o[at(x, y)]) steps.push([at(x, y), 0, undefined]);
      for (const want of ORDER) for (const [x, y, ch] of plot.L.cells) {
        if (ch !== want) continue;
        const [o, g] = cellTile(ch, wall);
        if (ch !== ' ') steps.push([at(x, y), o, g]);
      }
      return steps;
    }
    squareSteps(t, r) {
      const steps = [], w = this.h.w, k = Math.ceil(r);
      for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) {
        const i = at(t.x + dx, t.y + dy);
        if ((!dx && !dy) || dx * dx + dy * dy > r * r || !this.open(i)) continue;
        steps.push([i, 0, G.PATH]); t.road.add(i);
      }
      return steps;
    }
    roadSteps(t, plot) { // a road from the door to the square: trees and rocks in the way come down, and bare ground gets flagstones
      const path = this.route(at(plot.L.porch[0], plot.L.porch[1]), at(t.x, t.y), t, null, true), w = this.h.w, steps = [];
      for (const i of path || []) if (this.open(i)) { steps.push([i, 0, w.g[i] === G.PATH ? undefined : G.PATH]); t.road.add(i); } // the road may cross what players made, but it changes none of it
      return steps;
    }
    fixture(t, x, y, o, steps) { // a brazier or a pillar that belongs to the town
      const i = at(x, y), w = this.h.w;
      if (!inMap(x, y) || !this.open(i)) return false;
      if (OBJ[o].solid) { const was = this.flood(t), now = this.flood(t, new Set([i, ...steps.filter(s => s[1] && OBJ[s[1]].solid).map(s => s[0])])); if (this.theirs(t).some(j => this.reached(was, j) && !this.reached(now, j))) return false; } // a pillar never plugs the way to something of a player's, alone or with the others set in the same piece of work
      this.own.set(i, t.id); t.fix.push([i, o]); steps.push([i, o, G.PATH]); return true;
    }
    works(t, tier) { // what the folk do for their town each time it grows
      const steps = [];
      if (tier === 1) { t.jobs.push({ plot: -1, soft: 1, steps: this.squareSteps(t, 3.7), k: 0, tries: 0 }); for (const [dx, dy] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) this.fixture(t, t.x + dx, t.y + dy, O.LANTERN, steps); }
      if (tier === 3) for (const [dx, dy] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) this.fixture(t, t.x + dx, t.y + dy, O.PILLAR, steps);
      if (tier >= 2) for (const p of t.plots) if (p.built) { const wall = TOWN.wallFor(BUILD[p.b], tier); for (const [x, y, ch] of p.L.cells) if (ch === '#' && isWall(this.h.w.o[at(x, y)]) && this.h.w.o[at(x, y)] !== wall) steps.push([at(x, y), wall, undefined]); }
      if (steps.length) t.jobs.push({ plot: -1, steps, k: 0, tries: 0 });
      t.works = Math.max(t.works, tier);
    }
    work(t, dt) {
      if (!t.jobs.length) { t.acc = 0; return; }
      if ((t.acc += dt) < T.STEP) return;
      t.acc = 0;
      const j = t.jobs.find(j => j.plot >= 0 && this.builder(t, j.plot)) || t.jobs.find(j => j.plot < 0); if (!j) return; // a house waits for its builder to reach the door
      while (j.k < j.steps.length) {
        if (j.soft && !this.open(j.steps[j.k][0])) { j.k++; continue; } // a player got to this tile since the road was planned: leave it be
        const r = this.put(j.steps[j.k]);
        if (r < 0) { // someone is standing where a wall goes. Ask for a while, then move them.
          if (++j.tries > 12) for (const p of this.standing(j.steps[j.k][0])) { const [x, y] = this.freeNear(t.x, t.y + 1); p.x = x + .5; p.y = y + .5; p.tp = 1; p.send({ t: 'go', x: p.x, y: p.y }); p.send({ t: 'msg', m: 'The builders move you out of the way.' }); }
          return;
        }
        j.k++; j.tries = 0; if (r) return;
      }
      t.jobs.splice(t.jobs.indexOf(j), 1);
      if (j.plot >= 0 && !t.plots[j.plot].built) this.built(t, j.plot);
    }
    builder(t, idx) { for (const n of this.folk.values()) if (n.town === t.id && n.plot === idx && n.st === 'build') return n; return null; }
    built(t, idx) {
      const plot = t.plots[idx], n = this.builder(t, idx), role = ROLES[plot.role];
      plot.built = 1; plot.standT = 0; if (n) n.st = 'idle';
      for (const p of t.plots) { t.road.delete(at(p.L.porch[0], p.L.porch[1])); if (p.built) { const steps = this.roadSteps(t, p); if (steps.length) t.jobs.push({ plot: -1, soft: 1, steps, k: 0, tries: 0 }); } } // roads to every door, old and new
      this.say(`${n ? n.name : 'A newcomer'} the ${(n && n.title || role.title).toLowerCase()} has settled in ${t.name}.`);
      const tier = this.tierOf(t);
      if (tier > t.tier) { t.tier = tier; this.say(`${t.name} has grown into a ${T.TIER[tier].toLowerCase()}.`); this.works(t, tier); }
      this.roofs(t); this.sendTowns(); this.sendPlots(); this.h.dirty = true;
    }
    roofs(t) { // the art asks for w.houses so it can draw roofs and lift them when you walk in
      const hs = this.h.w.houses; if (!hs) return;
      for (const p of t.plots) if (p.built) for (const r of p.L.roofs) if (!hs.some(o => o.x === r.x && o.y === r.y && o.w === r.w && o.h === r.h)) hs.push({ ...r });
    }

    // ---- settlers ----
    nextRole(t) { return ROLES.find(r => !r.fixed && !r.rescue && !t.plots.some(p => p.role === r.i)) || null; }
    addNpc(t, role, x, y) {
      const taken = new Set([...this.folk.values()].map(n => n.name)); let name = '';
      for (let k = 0; k < role.names.length && (!name || taken.has(name)); k++) name = role.names[(Math.floor(hash(t.x, role.i, this.h.w.seed + t.id) * role.names.length) + k) % role.names.length];
      const n = { id: this.nextN++, town: t.id, role: role.i, name, x: x + .5, y: y + .5, a: 1.57, plot: -1, st: 'idle', path: [], mark: 0, at: -1 };
      this.folk.set(n.id, n); this.sendFolk(); return n;
    }
    settle(t, role, L, npc) { // a newcomer takes a plot, walks to it and starts to build
      const idx = t.plots.length, plot = { role: role.i, b: role.bld, x: L.x, y: L.y, rot: L.rot, built: 0, L }, porch = at(L.porch[0], L.porch[1]);
      t.plots.push(plot); const mine = new Set(L.cells.map(c => at(c[0], c[1])));
      for (const i of mine) { this.own.set(i, t.id); t.road.delete(i); }
      for (const j of t.jobs) if (j.plot < 0) j.steps = j.steps.filter((s, k) => k < j.k || !mine.has(s[0])); // road work still to be done here is called off
      let n = npc;
      if (!n) { const e = this.edge(t, porch); n = this.addNpc(t, role, tx(e < 0 ? porch : e), ty(e < 0 ? porch : e)); this.say(`A stranger is on the road to ${t.name}.`); }
      n.plot = idx; n.st = 'come'; this.walk(n, this.stand(t, n), t);
      t.jobs.push({ plot: idx, steps: this.buildSteps(t, plot), k: 0, tries: 0 }); t.last = this.clock; this.h.dirty = true;
    }
    consider(t) { // is it time for someone new?
      if (this.clock < t.next) return;
      t.next = this.clock + 5;
      if (t.jobs.some(j => j.plot >= 0)) return; // one house at a time
      const homeless = this.folkOf(t).find(n => n.plot < 0 && n.st === 'idle');
      if (homeless) { const L = this.findPlot(t, ROLES[homeless.role].bld); if (L) return this.settle(t, ROLES[homeless.role], L, homeless); } // no room yet: they wait by the fire, and others may still come
      const role = this.nextRole(t);
      if (!role) { t.want = t.plots.some(p => ROLES[p.role].rescue) ? 'full' : 'deed'; t.next = this.clock + 60; return; }
      const spare = this.renown(t) - role.renown;
      if (spare < 0) { t.want = 'renown'; return; }
      t.eta = t.plots.length ? t.last + clamp(T.GAP[1] - T.GAPK * spare, T.GAP[0], T.GAP[1]) * (1 + T.GROW * this.pop(t)) : 0; // word travels slower to a bigger place
      if (this.clock < t.eta) { t.want = 'soon'; return; }
      const L = this.findPlot(t, role.bld);
      if (!L) { t.want = 'room'; t.next = this.clock + 30; return; }
      this.settle(t, role, L); t.want = 'soon';
    }

    // ---- what makes a homestead a home ----
    survey(t) {
      const c = { floor: 0, bed: 0, light: 0, chest: 0, bench: 0, forge: 0, wall: 0, door: 0 }, w = this.h.w, R = T.R;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        if (dx * dx + dy * dy > R * R || !inMap(t.x + dx, t.y + dy)) continue;
        const i = at(t.x + dx, t.y + dy), o = w.o[i]; if (this.own.has(i)) continue; // only what players made, not what the folk built or the land came with
        if (w.g[i] === G.FLOOR && w.bg[i] !== G.FLOOR) c.floor++;
        if (!o || o === w.bo[i]) continue;
        if (o === O.BED || o === O.ROLL) c.bed++; else if (o === O.LANTERN) c.light++; else if (o === O.CHEST) c.chest++; else if (o === O.BENCH) c.bench++; else if (o === O.KILN) c.forge++;
        else if (isWall(o) || o === O.WINDOW) c.wall++; else if (o === O.DOOR || o === O.DOOROPEN) c.door++;
      }
      t.sv = c; t.comfort = COMFORT.reduce((n, [k, per, cap]) => n + Math.min(cap, c[k] * per), 0);
    }
    sheet(p, t) { // what you learn by warming your hands at the vigil fire
      const role = this.nextRole(t);
      p.send({ t: 'town1', id: t.id, name: t.name, tier: t.tier, pop: this.pop(t), renown: this.renown(t), next: role ? role.i : -1, at: role ? role.renown : 0, want: t.want,
        eta: t.want === 'soon' && t.eta ? Math.max(0, Math.round(t.eta - this.clock)) : 0, c: COMFORT.map(([k]) => t.sv ? t.sv[k] : 0) });
    }

    // ---- the clock ----
    tick(dt) {
      const h = this.h, night = isNight(h.t);
      this.clock += dt;
      if (this.wasNight && !night) this.dawn();
      this.wasNight = night;
      for (const t of this.list) if (!t.fixed) this.work(t, dt);
      for (const n of this.folk.values()) this.move(n, dt);
      if ((this.watchT += dt) >= T.WATCH) { this.watchT = 0; this.watch(); }
      if ((this.slowT += dt) < 1) return;
      this.slowT = 0;
      const survey = (this.surveyT += 1) >= 5; if (survey) this.surveyT = 0;
      for (const t of this.list) if (!t.fixed) { if (survey || !t.sv) this.survey(t); this.consider(t); }
      this.routine(); this.questTick();
    }
    dawn() {
      this.day++; this.stock.clear();
      for (const t of this.homes()) if (this.who(t, 'chandler') && t.fix.filter(f => f[1] === O.LANTERN).length < 14) this.lamp(t);
    }
    lamp(t) { // the chandler sets one more brazier by a road
      const w = this.h.w, R = T.R, spots = [];
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const x = t.x + dx, y = t.y + dy, d = Math.hypot(dx, dy), i = at(x, y);
        if (d < 4.6 || d > R || !inMap(x, y) || !this.open(i) || made(w.g[i]) || (w.o[i] && w.o[i] !== O.TALL && w.o[i] !== O.FLOWER)) continue;
        if (!FRONT.some(([ax, ay]) => w.g[at(x + ax, y + ay)] === G.PATH && !w.o[at(x + ax, y + ay)])) continue; // beside a road, not on it
        if ([...this.h.lamps].some(l => Math.hypot(tx(l) - x, ty(l) - y) < 4.5)) continue;
        spots.push([hash(x, y, this.day), x, y]);
      }
      if (!spots.length) return;
      spots.sort((a, b) => a[0] - b[0]); const steps = [];
      if (this.fixture(t, spots[0][1], spots[0][2], O.LANTERN, steps)) { steps[0][2] = undefined; t.jobs.push({ plot: -1, steps, k: 0, tries: 0 }); }
    }
    watch() { // a warden's watch shoots whatever follows you home
      const h = this.h, now = performance.now();
      for (const t of this.homes()) {
        if (!this.who(t, 'warden')) continue;
        let m = null, bd = T.R + 2;
        for (const o of h.mobs) { const d = Math.hypot(o.x - t.x - .5, o.y - t.y - .5); if (!o.gone && d < bd) { bd = d; m = o; } }
        if (!m) continue;
        const z = zone(t.x, t.y);
        h.strike({ sid: '~watch', k: 0, dead: 0, hp: 1, c: { min: 4 + 1.5 * z, max: 8 + 2.5 * z, crit: 0, leech: 0, life: 1 } }, m, 1, now);
      }
    }

    // ---- townsfolk on their feet ----
    walk(n, to, t) {
      const from = at(Math.floor(n.x), Math.floor(n.y)), path = this.route(from, to, t) || this.route(from, to, t, null, true); // round the trees if they can, through them if they must
      n.at = to;
      if (path && path.length) n.path = path; else { n.path = []; n.x = tx(to) + .5; n.y = ty(to) + .5; this.arrived(n); } // no way at all: they turn up anyway
    }
    arrived(n) { // builders look at their work, everyone else toward the fire
      const t = this.town(n.town);
      if (n.st === 'come') n.st = 'build';
      const p = n.st === 'build' && t.plots[n.plot], [lx, ly] = p ? p.L.door : [t.x, t.y];
      n.a = Math.atan2(ly + .5 - n.y, lx + .5 - n.x);
    }
    move(n, dt) {
      if (n.st === 'follow') return this.follow(n, dt);
      let step = T.WALK * dt;
      while (step > 0 && n.path.length) {
        const i = n.path[0], gx = tx(i) + .5, gy = ty(i) + .5, d = Math.hypot(gx - n.x, gy - n.y);
        if (this.h.w.o[i] === O.DOOR && this.own.has(i)) this.h.set(i, O.DOOROPEN);
        if (d > .001) n.a = Math.atan2(gy - n.y, gx - n.x);
        if (d <= step) { n.x = gx; n.y = gy; step -= d; n.path.shift(); if (!n.path.length) this.arrived(n); }
        else { n.x += (gx - n.x) / d * step; n.y += (gy - n.y) / d * step; step = 0; }
      }
    }
    routine() { // by day out in front of their houses, from dusk till dawn keeping vigil round the fire. Nobody ever stops at a door.
      const tm = this.h.t;
      for (const n of this.folk.values()) {
        if (n.path.length || n.st === 'follow' || n.st === 'come') continue;
        const t = this.town(n.town), here = at(Math.floor(n.x), Math.floor(n.y)); let to;
        if (n.st === 'fixed' || n.st === 'lost') { // they keep their post, unless someone hangs a door beside it
          if (this.fit(here)) continue;
          to = n.post >= 0 && this.fit(n.post) ? n.post : this.spot(tx(n.post >= 0 ? n.post : here), ty(n.post >= 0 ? n.post : here), 9, n); if (to < 0) continue;
        } else if (n.st === 'build') to = this.stand(t, n);
        else if (n.st === 'idle') { const late = tm - (n.id % 5) * .006; to = n.plot >= 0 && !(late >= .56 && late < .96) ? this.stand(t, n) : this.gather(t, n); }
        else continue;
        if (n.at !== to || here !== to) this.walk(n, to, t);
      }
    }
    follow(n, dt) { // someone being led home walks exactly where their rescuer walked
      const p = this.h.players.get(n.lead), d = p ? Math.hypot(p.x - n.x, p.y - n.y) : 99;
      if (!p || p.dead || d > 18) { n.st = 'lost'; n.lead = null; n.crumbs = []; if (p && !p.dead) p.send({ t: 'msg', m: `${n.name} has fallen behind. Go back and speak to them.` }); return; }
      const last = n.crumbs[n.crumbs.length - 1];
      if (!last || Math.hypot(p.x - last[0], p.y - last[1]) > .5) { n.crumbs.push([p.x, p.y]); if (n.crumbs.length > 240) n.crumbs.shift(); }
      const t = this.town(n.town);
      if (t && Math.hypot(n.x - t.x - .5, n.y - t.y - .5) < 6) return this.rescued(n, p);
      if (d < 1.4) return;
      let step = T.FOLLOW * dt;
      while (step > 0 && n.crumbs.length) {
        const [gx, gy] = n.crumbs[0], dd = Math.hypot(gx - n.x, gy - n.y);
        if (dd > .001) n.a = Math.atan2(gy - n.y, gx - n.x);
        if (dd <= step) { n.x = gx; n.y = gy; step -= dd; n.crumbs.shift(); } else { n.x += (gx - n.x) / dd * step; n.y += (gy - n.y) / dd * step; step = 0; }
      }
    }
    rescued(n, p) {
      const q = this.quests.find(q => q.npc === n.id), t = this.town(n.town);
      n.st = 'idle'; n.lead = null; n.crumbs = []; n.plot = -1; n.at = -1; t.next = this.clock; // the town finds them a plot at once
      if (q) { q.npc = 0; this.finish(q, p); }
    }
    snap() { // townsfolk near any player, for the picture sent to every screen: [id, x, y, facing, marks]
      const ps = [...this.h.players.values()], out = [];
      for (const n of this.folk.values()) {
        const d = ps.reduce((m, p) => Math.min(m, Math.hypot(p.x - n.x, p.y - n.y)), 99);
        if (d < 26) out.push([d, [n.id, r32(n.x), r32(n.y), Math.round(n.a * 10), n.mark | (n.st === 'build' ? 4 : 0) | (n.path.length || n.st === 'follow' ? 8 : 0) | (n.st === 'lost' ? 16 : 0)]]);
      }
      return out.sort((a, b) => a[0] - b[0]).slice(0, 16).map(e => e[1]);
    }

    // ---- quests ----
    giver(q) { const t = this.town(q.town); return t ? this.who(t, QUESTS[q.k].by) : null; }
    bigHome() { return this.homes().sort((a, b) => this.pop(b) - this.pop(a))[0] || null; }
    args(tpl, t) { // the particulars of a quest today: [a, x, y] or null if it cannot be offered. The same all day, new each dawn.
      const s = this.h.w.seed + t.id * 31, r = hash(this.day, tpl.i, s), r2 = hash(this.day, tpl.i + 50, s), w = this.h.w;
      const count = () => tpl.n[0] + Math.floor(r2 * (tpl.n[1] - tpl.n[0] + 1));
      if (tpl.kind === 'kill') return [[tpl.mob === 'live' ? LIVE[Math.floor(r * LIVE.length)] : tpl.mob, count()], 0, 0];
      if (tpl.kind === 'fetch') { const [k, n] = tpl.items[Math.floor(r * tpl.items.length)]; return [[I[k], n], 0, 0]; }
      if (tpl.kind === 'ruins') return [[count()], 0, 0];
      if (tpl.kind === 'letter') { const to = t.fixed || t.size !== undefined ? this.homes().filter(o => o !== t).find(o => this.who(o, tpl.to)) : this.list[0]; return to && this.who(to, tpl.to) ? [[to.id, ROLE[tpl.to]], to.x, to.y] : null; }
      if (tpl.kind === 'rescue') {
        const home = this.bigHome(); if (!home || this.homes().some(o => o.plots.some(p => p.role === ROLE[tpl.role])) || [...this.folk.values()].some(n => n.role === ROLE[tpl.role])) return null;
        let best = -1, bd = 1e9; w.sites.forEach(([x, y], k) => { const d = Math.hypot(x - home.x, y - home.y); if (d > 14 && d < bd) { bd = d; best = k; } });
        return best < 0 ? null : [[best, home.id], w.sites[best][0], w.sites[best][1]];
      }
      if (tpl.kind === 'hunt') {
        for (let k = 0; k < 160; k++) { // near the town, but never in the gentle land around the start: from there the hunt goes further out
          const a = hash(k, this.day, s + 3) * 6.283, d = 20 + hash(k, this.day, s + 4) * (k < 40 ? 12 : 50), x = Math.floor(t.x + Math.cos(a) * d), y = Math.floor(t.y + Math.sin(a) * d);
          if (x < 3 || y < 3 || x > W - 4 || y > H - 4 || solidAt(w, x, y) || this.h.lit(x + .5, y + .5, 8) || this.h.gentle(x + .5, y + .5) || Math.hypot(x - w.boss[0], y - w.boss[1]) < 14 || this.mouth(at(x, y))) continue;
          return [[LIVE[Math.floor(r * LIVE.length)]], x, y];
        }
        return null;
      }
      if (tpl.kind === 'delve') return [[tpl.d], 0, 0];
      return [[], 0, 0];
    }
    offers(t, role) { // what this villager would ask of you now: [[quest number, a, x, y]]
      const out = [], size = t.fixed ? this.bigHome() : t; if (this.act && this.act.v2) return out; // there the act's own line of quests is all there is (act.js)
      for (const tpl of QUESTS) {
        if (tpl.auto || tpl.by !== role.key || this.quests.some(q => q.k === tpl.i && (q.town === t.id || tpl.story))) continue;
        if (tpl.story ? this.story[tpl.key] : (t.cool[tpl.key] || 0) > this.day) continue;
        const pre = tpl.pre || {};
        if ((pre.story && !this.story[pre.story]) || (pre.home && !this.homes().length) || (pre.pop && !(size && this.pop(size) >= pre.pop)) || (pre.tier && !(size && size.tier >= pre.tier)) || (pre.dungeon && typeof DungeonHost === 'undefined')) continue;
        const a = this.args(tpl, t); if (a) out.push([tpl.i, a[0], a[1], a[2]]);
      }
      return out;
    }
    accept(p, n, k) {
      const t = this.town(n.town), role = ROLES[n.role], o = this.offers(t, role).find(o => o[0] === k), tpl = QUESTS[k]; if (!o) return;
      if (this.quests.length >= 12) return p.send({ t: 'msg', m: 'You have promised enough already. Finish something first.' });
      const q = { id: this.nextQ++, k, town: t.id, st: 1, prog: 0, need: tpl.kind === 'kill' ? o[1][1] : tpl.kind === 'ruins' ? o[1][0] : tpl.kind === 'fetch' ? o[1][1] : tpl.kind === 'build' ? Object.keys(tpl.goal).length : 1, a: o[1], x: o[2], y: o[3], s: 0, npc: 0 };
      if (tpl.kind === 'letter' && addTo(p.inv, I.letter, 1)) return p.send({ t: 'msg', m: 'Your bag is full.' });
      if (tpl.kind === 'letter') this.h.inv(p);
      if (tpl.kind === 'ruins') q.s = [];
      if (tpl.kind === 'rescue') { // the one to be found waits by the ruin's coffer
        const [x, y] = this.freeNear(q.x, q.y + 1), home = this.town(q.a[1]), lost = this.addNpc(home, ROLES[ROLE[tpl.role]], x, y);
        lost.st = 'lost'; q.npc = lost.id; const i = this.fit(at(x, y)) ? -1 : this.spot(x, y, 6, lost); if (i >= 0) { lost.x = tx(i) + .5; lost.y = ty(i) + .5; }
      }
      this.quests.push(q);
      if (tpl.kind === 'found' && this.homes().length > (this.h.wild >= 3 ? 1 : 0)) this.ready(q);
      this.questTick(); this.sendQuests(); this.h.dirty = true;
    }
    ready(q) { if (q.st === 2) return; q.st = 2; const n = this.giver(q); this.say(`"${QUESTS[q.k].title}" is done. Return to ${n ? n.name : 'the one who asked'}.`); this.sendQuests(); }
    questTick() { // quests about what stands in a homestead, and the marks over heads
      for (const q of this.quests) {
        const tpl = QUESTS[q.k], t = this.town(q.town);
        if (tpl.kind === 'build' && t && t.sv) { const was = q.prog; q.prog = Object.entries(tpl.goal).filter(([k, v]) => t.sv[k] >= v).length; if (q.prog >= q.need) this.ready(q); else if (q.prog !== was) this.sendQuests(); }
        if (tpl.kind === 'hunt' && q.st === 1 && !this.h.mobs.some(m => m.quest === q.id && !m.gone)) { // the named one rises when you come near, as ruin guardians do
          const d = [...this.h.players.values()].reduce((m, p) => Math.min(m, Math.hypot(p.x - q.x, p.y - q.y)), 99);
          if (d < 22 && d > 9) this.h.pack(q.x, q.y, q.a[0], zone(q.x, q.y) + 1, 4, 1, { quest: q.id });
        }
      }
      for (const n of this.folk.values()) {
        const t = this.town(n.town); if (!t || n.st === 'lost' || n.st === 'follow' || !(t.fixed || n.st === 'fixed' || (n.plot >= 0 && t.plots[n.plot].built))) { n.mark = 0; continue; }
        const role = ROLES[n.role];
        n.mark = (this.offers(t, role).length ? 1 : 0) | (this.quests.some(q => q.st === 2 && q.town === t.id && QUESTS[q.k].by === role.key) ? 2 : 0);
      }
    }
    credit(q, site) { if (q.st !== 1 || QUESTS[q.k].kind !== 'ruins' || q.s.includes(site)) return; q.s.push(site); q.prog++; if (q.prog >= q.need) this.ready(q); else this.sendQuests(); }
    onKill(h, m) { // h is the host the kill happened on: the world itself, or a dungeon floor
      const def = MOBS[m.kind]; if (!def) return;
      for (const p of h.players.values()) { // grave silver, each player's own
        if (p.dead || Math.hypot(p.x - m.x, p.y - m.y) > 18 || !(def.boss || m.elite || Math.random() < T.COIN)) continue;
        h.dropNear(m, [I.coin, def.boss ? 60 + rnd(60) : m.elite ? 6 + rnd(6) + m.lvl : 1 + rnd(2 + (m.lvl >> 1))], 0, p);
      }
      if (def.boss && h === this.h) this.deeds.king++;
      for (const q of this.quests.slice()) {
        const tpl = QUESTS[q.k]; if (q.st !== 1) continue;
        if (tpl.kind === 'kill' && !def.boss && (q.a[0] === -1 || q.a[0] === m.kind)) { if (++q.prog >= q.need) this.ready(q); else if (q.prog % 3 === 0) this.sendQuests(); }
        else if (tpl.kind === 'hunt' && m.quest === q.id) this.ready(q);
        else if (tpl.kind === 'king' && def.boss && h === this.h) this.ready(q);
        else if (tpl.kind === 'ruins' && m.site !== undefined && m.elite && h === this.h) this.credit(q, m.site);
      }
    }
    onCoffer(i) {
      const site = this.h.w.sites.findIndex(([x, y]) => at(x, y) === i);
      this.deeds.ruins++; for (const q of this.quests.slice()) this.credit(q, site < 0 ? 90 + this.deeds.ruins % 9 : site);
    }
    onEvent(name, info) { // from the dungeons: 'cleared' with { d } finishes a delve quest
      if (name !== 'cleared' || !info) return;
      for (const q of this.quests.slice()) if (q.st === 1 && QUESTS[q.k].kind === 'delve' && q.a[0] === info.d) this.ready(q);
    }
    finish(q, p) { // everyone in the world shares the reward, each with their own roll
      const tpl = QUESTS[q.k], t = this.town(q.town), h = this.h;
      this.quests = this.quests.filter(o => o !== q);
      if (tpl.story) this.story[tpl.key] = 1; else if (t) t.cool[tpl.key] = this.day + 1;
      if (tpl.renown) for (const o of t && !t.fixed ? [t] : this.homes()) o.deeds += tpl.renown;
      for (const pl of h.players.values()) {
        const left = addTo(pl.inv, I.coin, tpl.silver); if (left) h.dropNear(pl, [I.coin, left], 0, pl);
        if (tpl.gear) h.dropNear(pl, rollItem(pl.lvl, pl.c.mf, pl.cls, 2, tpl.gear), 0, pl);
        h.inv(pl); h.gain(pl, Math.round(need(pl.lvl) * tpl.xp));
      }
      this.say(`Quest done: ${tpl.title}.`); this.sendQuests(); this.sendTowns(); h.dirty = true;
    }
    turnIn(p, n, id) {
      const q = this.quests.find(q => q.id === id); if (!q || this.giver(q) !== n) return;
      const tpl = QUESTS[q.k];
      if (tpl.kind === 'fetch') {
        const have = countOf(p.inv, q.a[0]); if (have < q.a[1]) return p.send({ t: 'msg', m: `You still need ${q.a[1] - have} more.` });
        takeFrom(p.inv, q.a[0], q.a[1]);
      } else if (q.st !== 2) return;
      this.finish(q, p); this.talk(p, n, q.k);
    }
    abandon(p, id) {
      const q = this.quests.find(q => q.id === id); if (!q) return;
      this.quests = this.quests.filter(o => o !== q);
      if (q.npc) { this.folk.delete(q.npc); this.sendFolk(); }
      if (QUESTS[q.k].kind === 'letter' && countOf(p.inv, I.letter)) { takeFrom(p.inv, I.letter, 1); this.h.inv(p); }
      this.sendQuests(); this.h.dirty = true;
    }

    // ---- talking, buying and selling ----
    near(p, id) { const n = this.folk.get(id); return n && Math.hypot(n.x - p.x, n.y - p.y) <= T.TALK ? n : null; }
    settled(n) { const t = this.town(n.town); return t && (t.fixed || n.st === 'fixed' || (n.plot >= 0 && t.plots[n.plot].built)); }
    // What a merchant has laid out. Potions and food are always there in full. The rest is drawn at random from their
    // own trade, as far as the town's size allows, and drawn again whenever a player falls. Nothing of it is saved.
    cast(n) { return this.act && this.act.v2 ? this.act.castOf(n) : null; } // in a world of kind 4, what this one is to their town: its quest giver or its specialist (act.js)
    shopOf(n) { const c = this.cast(n); return c ? c.shop || null : ROLES[n.role].shop || null; }
    wares(n) {
      const role = ROLES[n.role], t = this.town(n.town); let w = this.laid.get(n.id);
      if (w && w.falls === this.falls && w.tier === t.tier) return w;
      const can = (this.shopOf(n) || []).filter(e => e[2] <= t.tier), pool = can.filter(e => !e[3] && !TOWN.staple(e[0]));
      const show = role.show ? role.show[Math.min(t.tier, role.show.length - 1)] : Math.max(1, Math.round(pool.length * (.55 + .45 * Math.random())));
      for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]]; }
      const out = new Set(pool.slice(0, show)), rows = [];
      for (const e of can) {
        const it = ITEMS[I[e[0]]], staple = TOWN.staple(e[0]);
        if (!staple && !e[3] && !out.has(e)) continue;
        rows.push(it.gear ? [this.forge(it, t, role), 1] : [TOWN.slotOf(e[0]), staple ? e[1] : Math.max(1, Math.round(e[1] * (.6 + .8 * Math.random())))]);
      }
      this.laidN = (this.laidN | 0) % 900 + 1; // shelf numbers change with every draw, so a press on an old list buys nothing
      w = { falls: this.falls, tier: t.tier, rows, stamp: this.laidN * 100 }; this.laid.set(n.id, w); return w;
    }
    forge(it, t, role) { // arms on a shelf: mostly plain, with more chance of power in a bigger town
      const r = Math.random(), q = Math.max(role.minQ | 0, it.slot > 3 ? 1 : 0, r < .03 * t.tier ? 2 : r < .2 + .1 * t.tier ? 1 : 0);
      if (!q) return TOWN.slotOf(it.key); // plain, as if crafted
      const ilvl = it.slot > 3 ? 2 + 3 * t.tier : it.tier * 3 - 2 + Math.floor(Math.random() * 3);
      return [it.id, 1, 0, [q, ilvl, Math.floor(Math.random() * 60000), rollPowers(it.slot, ilvl, powerCount(q, ilvl))]];
    }
    shelf(n, p) { // [shelf number, item, left today, price, the thing itself if it is a weapon or carries power]
      const w = this.wares(n), t = this.town(n.town), wl = weaponLevel(zone(t.x, t.y), p.lvl); // weapons are as strong as the land about the town and the hero asking for them
      return w.rows.map(([s, per], k) => { const key = n.id + ':' + (w.stamp + k), row = [w.stamp + k, s[0], this.stock.has(key) ? this.stock.get(key) : per, TOWN.buyPrice(s)]; if (ITEMS[s[0]].wpn) row.push([s[0], 1, 0, [...s[3].slice(0, 4), wl]]); else if (s[3] && s[3][0]) row.push(s); return row; });
    }
    onDeath(p) { // a player has fallen: potions and food are back in full, and every other shelf is laid out anew
      this.falls++; this.stock.clear(); this.laid.clear();
      if ([...this.folk.values()].some(n => this.shopOf(n) && this.settled(n))) this.say('Word of the fall goes round. The merchants lay out fresh wares.');
    }
    talk(p, n, fin) {
      const role = ROLES[n.role], t = this.town(n.town), msg = { t: 'npc', n: n.id, hi: (this.day + n.id) % role.hi.length };
      if (n.st === 'lost') { n.st = 'follow'; n.lead = p.key; n.crumbs = []; msg.hi = -1; p.send(msg); return p.send({ t: 'msg', m: `${n.name} will follow you. Lead them to ${t.name}.` }); }
      if (n.st === 'follow') { msg.hi = -2; return p.send(msg); }
      for (const q of this.quests.slice()) { // a letter for this very person?
        if (QUESTS[q.k].kind === 'letter' && q.a[0] === n.town && q.a[1] === n.role && countOf(p.inv, I.letter)) { takeFrom(p.inv, I.letter, 1); this.h.inv(p); this.finish(q, p); fin = q.k; }
      }
      if (fin !== undefined) msg.fin = fin;
      if (!this.settled(n)) { msg.busy = 1; return p.send(msg); } // still building: a greeting and nothing more
      const cast = this.cast(n);
      if (this.shopOf(n)) msg.shop = this.shelf(n, p);
      if (cast) { if (cast.svc) { msg.svc = cast.svc; msg.sv = this.act.svcInfo(p, n); } } else if (role.svc) msg.svc = role.svc;
      msg.q = this.offers(t, role).map(([k, a, x, y]) => [k, 0, 0, 0, 0, a[0] ?? 0, a[1] ?? 0, x, y])
        .concat(this.quests.filter(q => this.act && this.act.v2 ? this.giver(q) === n : q.town === t.id && QUESTS[q.k].by === role.key).map(q => [q.k, QUESTS[q.k].kind === 'fetch' ? (countOf(p.inv, q.a[0]) >= q.a[1] ? 2 : 1) : q.st, q.id, q.prog, q.need, q.a[0] ?? 0, q.a[1] ?? 0, q.x, q.y]));
      p.send(msg);
    }
    pay(inv, n) { if (countOf(inv, I.coin) < n) return false; takeFrom(inv, I.coin, n); return true; }
    buy(p, n, k, c) {
      const row = this.shelf(n, p).find(r => r[0] === k); if (!row) { p.send({ t: 'msg', m: 'The shelves have been laid out anew. Look again.' }); return this.talk(p, n); }
      c = int(c, 1, 99, 1); if (c > row[2]) return p.send({ t: 'msg', m: row[2] ? `Only ${row[2]} left today.` : 'Sold out. Come back after dawn.' });
      const trial = copyInv(p.inv);
      if (!this.pay(trial, row[3] * c)) return p.send({ t: 'msg', m: 'You have not the silver.' });
      if (addTo(trial, row[1], c, 0, row[4] ? JSON.parse(JSON.stringify(row[4][3])) : undefined)) return p.send({ t: 'msg', m: 'Your bag is full.' });
      p.inv = trial; this.stock.set(n.id + ':' + k, row[2] - c); p.send({ t: 'made', id: row[1], n: c }); this.h.inv(p); this.talk(p, n);
    }
    sell(p, n, i, half) {
      const role = ROLES[n.role], s = slotNo(i) && p.inv[i]; if (!s || !this.shopOf(n)) return;
      const it = ITEMS[s[0]], c = half ? Math.ceil(s[1] / 2) : s[1], gain = it.coin || it.quest ? 0 : TOWN.sellPrice(role, s, c);
      if (gain < 1) return p.send({ t: 'msg', m: TOWN.value(s) && !it.coin && !it.quest ? 'That is not worth a coin. Bring more of it.' : 'I have no use for that.' });
      const trial = copyInv(p.inv); if (c === s[1]) trial[i] = 0; else trial[i][1] -= c;
      if (addTo(trial, I.coin, gain)) return p.send({ t: 'msg', m: 'Your bag is full.' });
      p.inv = trial; p.send({ t: 'made', id: I.coin, n: gain }); this.h.inv(p);
    }
    service(p, n, what, i) {
      const role = ROLES[n.role], h = this.h, cast = this.cast(n), list = cast ? cast.svc : role.svc; if (!list || !list.includes(what)) return;
      if (cast && this.act.service(p, n, what, i)) return; // the specialists of the act have work of their own
      const s = slotNo(i) && p.inv[i], it = s && ITEMS[s[0]], trial = copyInv(p.inv), poor = () => p.send({ t: 'msg', m: 'You have not the silver.' });
      if (what === 'repair') {
        if (!s || !it.tool || s[2] >= it.dur) return p.send({ t: 'msg', m: 'There is nothing there to mend.' });
        if (!this.pay(trial, TOWN.repairCost(s))) return poor();
        trial[i][2] = it.dur; p.inv = trial; p.send({ t: 'made', id: s[0], n: 1 });
      } else if (what === 'reforge') {
        if (!s || !it.gear || !s[3] || s[3][0] < 1 || s[3][0] > 2) return p.send({ t: 'msg', m: 'Bring me a thing with power in it. Not a relic. Those have made up their minds.' });
        const [silver, shards] = TOWN.reforgeCost(s);
        if (countOf(trial, I.glim) < shards) return p.send({ t: 'msg', m: `That takes ${shards} rune shard${shards > 1 ? 's' : ''} as well.` });
        if (!this.pay(trial, silver)) return poor();
        takeFrom(trial, I.glim, shards); trial[i] = reroll(s, s[3][0], s[3][1]);
        p.inv = trial; p.send({ t: 'made', id: s[0], n: 1, name: itemName(p.inv[i]) });
      } else if (what === 'seal') {
        if (!this.pay(trial, TOWN.sealPrice(p.lvl))) return poor();
        const g = rollItem(p.lvl, p.c.mf, p.cls, 2.2, 1); if (addTo(trial, g[0], 1, 0, g[3])) return p.send({ t: 'msg', m: 'Your bag is full.' });
        p.inv = trial; p.send({ t: 'made', id: g[0], n: 1, name: itemName(g) });
      }
      h.inv(p);
    }

    // ---- telling the screens. Small messages, numbers only; the words are in town-data.js on every device. ----
    sendTowns(p) { const m = { t: 'towns', l: this.list.map(t => [t.id, t.name, t.x, t.y, t.tier, t.fixed ? 3 : this.pop(t), t.fixed ? 1 : 0]) }; p ? p.send(m) : this.h.all(m); }
    sendFolk(p) { const l = [...this.folk.values()].map(n => n.title ? [n.id, n.town, n.role, n.name, n.title] : [n.id, n.town, n.role, n.name]); for (let k = 0; k < l.length || !k; k += 8) { const m = { t: 'folk', l: l.slice(k, k + 8), o: k }; p ? p.send(m) : this.h.all(m); } }
    sendPlots(p) { const l = []; for (const t of this.homes()) for (const q of t.plots) if (q.built) for (const r of q.L.roofs) l.push([r.x, r.y, r.w, r.h]); for (let k = 0; k < l.length || !k; k += 16) { const m = { t: 'plots', l: l.slice(k, k + 16), o: k }; p ? p.send(m) : this.h.all(m); } }
    sendQuests(p) { const l = this.quests.map(q => [q.id, q.k, q.st, q.prog, q.need, q.town, q.a[0] ?? 0, q.a[1] ?? 0, q.x, q.y]); for (let k = 0; k < l.length || !k; k += 6) { const m = { t: 'quests', l: l.slice(k, k + 6), o: k }; p ? p.send(m) : this.h.all(m); } }
    hello(p) { this.sendTowns(p); this.sendFolk(p); this.sendPlots(p); this.sendQuests(p); }

    // ---- joining the game: wrap what must be heard from. Runs once, when this file loads. ----
    static install() {
      if (Towns.installed) return; Towns.installed = true;
      const P = Host.prototype, mine = h => h.town && h.town.h === h ? h.town : null;
      const tick = P.tick; P.tick = function (dt) { tick.call(this, dt); const t = mine(this); if (t) t.tick(dt); };
      const save = P.save; P.save = function () { const s = save.call(this), t = mine(this); if (t) s.tw = t.save(); return s; };
      const join = P.join; P.join = function (key, hello, send) { join.call(this, key, hello, send); const t = mine(this), p = this.players.get(key); if (t && p) t.hello(p); };
      const kill = P.kill; P.kill = function (m, p, now) { kill.call(this, m, p, now); const t = this.town || Towns.live; if (t) t.onKill(this, m); }; // dungeon floors are hosts too
      const hurt = P.hurt; P.hurt = function (p, n, now, m) { const was = p.dead; hurt.call(this, p, n, now, m); if (!was && p.dead) { const t = this.town || Towns.live; if (t) t.onDeath(p); } }; // a fall anywhere, dungeons included
      const lit = P.lit; P.lit = function (x, y, r) { const t = mine(this); return lit.call(this, x, y, r) || !!(t && t.claims(x, y, r)); };
      const snapshot = P.snapshot; P.snapshot = function () { const s = snapshot.call(this), t = mine(this); if (t) s.n = t.snap(); return s; };
      const quiet = (p, m) => { const now = performance.now(); if (p.guardAt === undefined || now - p.guardAt > 2500) { p.guardAt = now; p.send({ t: 'msg', m }); } };
      const place = OPS.place; OPS.place = (h, p, m) => {
        const t = mine(h), i = m && m.i, s = m && m.s;
        if (!t || !h.reach(p, i) || !slotNo(s) || !p.inv[s]) return place(h, p, m);
        const it = ITEMS[p.inv[s][0]], no = t.guard(i) || (it.vigil ? t.canFound(i) : '');
        if (no) return quiet(p, no);
        if (it.hearth && !h.wild) return quiet(p, NAME + ' has its fire already. This one will not take.'); // a campfire founds a town only in a world that has none
        const was = p.inv[s]; place(h, p, m);
        if (it.vigil && p.inv[s] !== was && h.w.o[i] === O.LANTERN) t.found(p, i);
      };
      const hit = OPS.hit; OPS.hit = (h, p, m) => {
        const t = mine(h), i = m && m.i;
        if (t && h.reach(p, i)) {
          const f = t.fireAt(i);
          if (f && !f.plots.length && h.w.o[i] === O.LANTERN) return t.dissolve(f, p);
          if (f) return quiet(p, `${t.pop(f) || 'Someone'} ${t.pop(f) > 1 ? 'souls live' : 'lives'} by this fire now. It cannot be moved.`);
          const no = t.guard(i); if (no) return quiet(p, no);
        }
        hit(h, p, m);
      };
      const use = OPS.use; OPS.use = (h, p, m) => {
        const t = mine(h), i = m && m.i, was = t && h.reach(p, i) ? h.w.o[i] : -1;
        use(h, p, m);
        if (was === O.COFFER && h.w.o[i] !== O.COFFER) t.onCoffer(i);
        if (was === O.LANTERN) { const f = t.fireAt(i); if (f) { t.survey(f); t.sheet(p, f); } }
      };
      // what a player can ask of the town
      const op = fn => (h, p, m) => { const t = mine(h); if (t) fn(t, p, m); };
      const face = (t, p, m) => { const n = Number.isInteger(m.n) ? t.near(p, m.n) : null; if (!n) p.send({ t: 'msg', m: 'Walk a little closer.' }); return n; };
      Object.assign(OPS, {
        talk: op((t, p, m) => { const n = face(t, p, m); if (n) t.talk(p, n); }),
        qtake: op((t, p, m) => { const n = face(t, p, m); if (n && Number.isInteger(m.k) && QUESTS[m.k] && t.settled(n)) { t.accept(p, n, m.k); t.talk(p, n); } }),
        qdone: op((t, p, m) => { const n = face(t, p, m); if (n && Number.isInteger(m.q)) t.turnIn(p, n, m.q); }),
        qdrop: op((t, p, m) => { if (Number.isInteger(m.q)) t.abandon(p, m.q); }),
        buy: op((t, p, m) => { const n = face(t, p, m); if (n && Number.isInteger(m.k) && t.settled(n)) t.buy(p, n, m.k, m.c); }),
        sell: op((t, p, m) => { const n = face(t, p, m); if (n && t.settled(n)) t.sell(p, n, m.i, !!m.half); }),
        svc: op((t, p, m) => { const n = face(t, p, m); if (n && typeof m.s === 'string' && t.settled(n)) t.service(p, n, m.s, m.i); }),
        tname: op(() => {}), // towns can no longer be renamed (Nick, 2026-12-31); an older page that still asks is not answered
      });
      try { const lines = itemLines; itemLines = s => TOWN.itemNote(s[0]) ? [TOWN.itemNote(s[0])] : lines(s); } catch (e) { /* the bag will simply say less about town items */ }
      if (typeof DungeonHost !== 'undefined' && DungeonHost.prototype.dungeonEvent) { const ev = DungeonHost.prototype.dungeonEvent; DungeonHost.prototype.dungeonEvent = function (name, info) { ev.call(this, name, info); if (Towns.live) Towns.live.onEvent(name, info); }; }
    }
  }
  Towns.layout = layout;
  Towns.install();
  return Towns;
})();
if (typeof module !== 'undefined') module.exports = Towns;
