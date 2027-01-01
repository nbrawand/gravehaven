'use strict';
// MattBox dungeons, part 1 of 2: the rules every device needs. Tiles, monsters, relics, where the mouths are in the
// open land, and the floor layouts. No drawing and no host logic in this file.
// Like game.js, layouts use only whole-number hashing, so every phone and browser builds the identical floor.
//
//   const Dungeon = makeDungeon({ W, H, N, G, O, OBJ, MOBS, UNIQ, ITEMS, I });   // adds its tiles, monsters and relics to those tables
//
function makeDungeon(game) {
  let { W, H, N } = game; const { G, O, OBJ, MOBS, UNIQ, ITEMS, I } = game;
  const at = (x, y) => y * W + x;

  // ---- numbers that are saved or sent, so never renumber ----
  const DG = { FLOOR: 10, VOID: 11, RITE: 12 };                         // ground: flagstones, the dark behind the walls, the boss's circle
  const DO = { MOUTH: 34, WALL: 40, DOWN: 41, UP: 42, SEAL: 43, FONT: 44 }; // objects. Only MOUTH ever stands in the open land.
  const KIND = { PALL: 10, WIGHT: 11, HUSK: 12, ABBOT: 13, SLAG: 14, HOUND: 15, TENDER: 16, KILN: 17, HUSHED: 18, SINGER: 19, THRALL: 20, VESPER: 21 };
  const RELIC0 = 9;                                                      // first relic number used here

  // ---- the three dungeons ----
  // ring: how far from the first fire the mouth lies. grid: columns and rows of rooms on each floor. lvl: monster level on each floor.
  // packs: [weight, first floor it shows up on, [kind, fewest, most, or], ...]. A kind with no art yet falls back to `or`.
  // keeper: the pack whose named leader holds the seal on the last floor shut.
  const DUNGEONS = [
    { key: 'vaults', name: 'The Weeping Vaults', theme: 0, ring: [20, 30], floors: 3, lvl: [4, 6, 8], grid: [[3, 3], [4, 3], [4, 4]],
      boss: KIND.ABBOT, bossLvl: 9, room: [6, 10], water: 0, keeper: [0, 1, [KIND.PALL, 3, 3]], blurb: 'Burial halls under the hills, where the dead were laid in rows and did not stay.',
      packs: [[3, 1, [0, 4, 5]], [3, 1, [KIND.PALL, 2, 3]], [3, 1, [KIND.WIGHT, 2, 3], [0, 2, 2]], [2, 1, [KIND.HUSK, 3, 4]],
        [2, 2, [KIND.PALL, 1, 2], [KIND.WIGHT, 2, 2]], [2, 1, [1, 3, 3]], [1, 2, [KIND.HUSK, 2, 3], [KIND.PALL, 1, 1]]] },
    { key: 'cinder', name: 'Cinderdeep', theme: 1, ring: [36, 47], floors: 4, lvl: [9, 11, 13, 15], grid: [[4, 3], [4, 4], [4, 4], [5, 4]],
      boss: KIND.KILN, bossLvl: 16, room: [7, 10], water: 0, keeper: [0, 1, [KIND.SLAG, 4, 4]], blurb: 'A mine that burned for a hundred years. The seams are rich. The miners never left.',
      packs: [[3, 1, [KIND.SLAG, 3, 4]], [3, 1, [KIND.HOUND, 3, 4]], [3, 1, [KIND.TENDER, 2, 2], [KIND.SLAG, 2, 2]], [2, 1, [2, 5, 7]],
        [2, 2, [KIND.HOUND, 2, 3], [KIND.TENDER, 2, 2]], [1, 1, [4, 3, 4, KIND.SLAG]], [1, 3, [5, 1, 2, KIND.SLAG], [KIND.HOUND, 2, 2]]] },
    { key: 'choir', name: 'The Starless Choir', theme: 2, ring: [50, 64], floors: 5, lvl: [14, 17, 20, 23, 26], grid: [[4, 3], [4, 4], [4, 4], [5, 4], [5, 4]],
      boss: KIND.VESPER, bossLvl: 27, room: [7, 10], water: .45, keeper: [0, 1, [KIND.THRALL, 2, 2], [KIND.HUSHED, 2, 2]], blurb: 'A drowned undercroft where something still keeps the hours, and sings them.',
      packs: [[3, 1, [KIND.HUSHED, 3, 4]], [3, 1, [KIND.SINGER, 1, 1], [0, 3, 3]], [2, 1, [KIND.THRALL, 2, 2]], [2, 1, [KIND.THRALL, 1, 1], [KIND.HUSHED, 2, 3]],
        [2, 2, [KIND.SINGER, 2, 2], [KIND.THRALL, 1, 1]], [1, 1, [3, 3, 4, KIND.HUSHED]], [1, 3, [KIND.SINGER, 1, 1], [KIND.HUSHED, 3, 4]]] }
  ];
  // The relics a boss can leave: [name, base item, powers as in UNIQ]. The power numbers index AFF in game.js.
  const RELICS = [
    [0, 'Weeping Edge', 'blade4', [2, 45, 6, 3, 0, 40]], [0, 'Vigil', 'sceptre4', [2, 40, 1, 40, 8, 40]],
    [0, "Pallbearer's Tread", 'boots3', [5, 18, 12, 8, 3, 10]], [0, "The Abbot's Tithe", 'ring1', [9, 30, 0, 25, 1, 15]],
    [1, "Kilnmother's Brand", 'staff4', [2, 70, 15, 12, 4, 10]], [1, 'Emberstring', 'bow4', [2, 60, 14, 22, 15, 8]],
    [1, 'Slagplate', 'armor4', [3, 25, 0, 60, 16, 10]],
    [2, 'Last Hymn', 'amulet1', [2, 35, 8, 60, 13, 14, 0, 40]], [2, 'Starless Mantle', 'armor4', [3, 30, 0, 90, 7, 12, 12, 12]],
    [2, 'Nocturne', 'ring1', [4, 12, 6, 2, 14, 12, 2, 20]]
  ];

  // ---- install: add this file's tiles, monsters and relics to the game's tables. Safe to call twice. ----
  function install() {
    Object.assign(G, { DFLOOR: DG.FLOOR, DVOID: DG.VOID, DRITE: DG.RITE });
    Object.assign(O, { MOUTH: DO.MOUTH, DWALL: DO.WALL, DDOWN: DO.DOWN, DUP: DO.UP, DSEAL: DO.SEAL, DFONT: DO.FONT });
    const fixed = (id, name) => { OBJ[id] = { name, hard: Infinity, drop: [], solid: 1, dungeon: 1 }; };
    fixed(DO.MOUTH, 'Dungeon mouth'); fixed(DO.WALL, 'Dungeon wall'); fixed(DO.DOWN, 'Stair down'); fixed(DO.UP, 'Stair up');
    fixed(DO.SEAL, 'Sealed door'); fixed(DO.FONT, 'Pale font');
    // Same shape as MOBS in game.js, plus: like (an older monster to draw until this one has art), shot (what its missiles look like),
    // ai (a trick of its own, run by the realm), dboss (a dungeon boss: not the Hollow King, so none of his rules apply).
    const mob = (kind, d) => { MOBS[kind] = { dg: 1, ...d }; };
    mob(KIND.PALL, { n: 'Pallbearer', hp: 34, dmg: 9, sp: 1.6, xp: 14, cd: 1.6, r: .46, mat: ['cloth', .5], like: 5 });
    mob(KIND.WIGHT, { n: 'Candle wight', hp: 13, dmg: 5, sp: 1.9, xp: 11, cd: 1.9, r: .32, ranged: 1, shot: 2, mat: ['coal', .25], like: 1 });
    mob(KIND.HUSK, { n: 'Tallow husk', hp: 18, dmg: 4, sp: 2.2, xp: 9, cd: 1.2, r: .38, ai: 'burst', like: 0 });
    mob(KIND.ABBOT, { n: 'Abbot Morrow', hp: 300, dmg: 12, sp: 2, xp: 420, cd: 1.5, r: .75, dboss: 1, calls: KIND.PALL, like: 6 });
    mob(KIND.SLAG, { n: 'Slagback', hp: 30, dmg: 7, sp: 2.2, xp: 13, cd: 1.2, r: .42, mat: ['ore', .35], like: 4 });
    mob(KIND.HOUND, { n: 'Kiln hound', hp: 15, dmg: 6, sp: 2.9, xp: 9, cd: 1, r: .34, ai: 'lunge', mat: ['coal', .3], like: 2 });
    mob(KIND.TENDER, { n: 'Furnace tender', hp: 16, dmg: 5, sp: 1.8, xp: 12, cd: 2.1, r: .34, ranged: 1, shot: 2, fan: 3, mat: ['bar', .12], like: 1 });
    mob(KIND.KILN, { n: 'The Kilnmother', hp: 330, dmg: 5, sp: 1.7, xp: 700, cd: 2, r: .85, ranged: 1, shot: 2, fan: 3, dboss: 1, calls: KIND.HOUND, like: 6 });
    mob(KIND.HUSHED, { n: 'Hushed one', hp: 14, dmg: 9, sp: 3.3, xp: 12, cd: 1, r: .3, mat: ['glim', .12], like: 3 });
    mob(KIND.SINGER, { n: 'Gravesinger', hp: 20, dmg: 6, sp: 1.8, xp: 16, cd: 2.2, r: .34, ranged: 1, shot: 7, ai: 'caller', calls: 0, mat: ['glim', .2], like: 1 });
    mob(KIND.THRALL, { n: 'Bell thrall', hp: 60, dmg: 11, sp: 1.6, xp: 26, cd: 1.8, r: .55, ai: 'slam', mat: ['bar', .3], like: 5 });
    mob(KIND.VESPER, { n: 'Vesper, the Last Cantor', hp: 360, dmg: 20, sp: 3, xp: 1100, cd: 1.3, r: .75, dboss: 1, calls: KIND.HUSHED, like: 6 });
    RELICS.forEach(([, name, key, powers], n) => {
      const was = UNIQ[RELIC0 + n];
      if (was && was[0] !== name) throw new Error(`Relic number ${RELIC0 + n} is taken by "${was[0]}". Dungeon relics need ${RELIC0} to ${RELIC0 + RELICS.length - 1}.`);
      if (!I[key]) throw new Error('No such item for a relic: ' + key);
      UNIQ[RELIC0 + n] = [name, key, powers];
    });
  }
  install();
  const relicsOf = d => RELICS.map((r, n) => r[0] === d ? RELIC0 + n : -1).filter(n => n >= 0);

  // ---- whole-number randomness ----
  function mix(a, b, c, d) {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177) ^ Math.imul(d | 0, 1597334677);
    h = Math.imul(h ^ (h >>> 13), 1103515245); h = Math.imul(h ^ (h >>> 16), 2246822519);
    return (h ^ (h >>> 15)) >>> 0;
  }
  function rng(a, b, c, d) { // a stream of numbers from 0 up to (not including) 1
    let s = mix(a, b, c, d);
    return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ---- mouths: where each dungeon opens in the open land ----
  // The host chooses the sites once, keeps them in the save and tells every device (see DungeonHost), so a mouth never
  // moves and never lands on anything players built. Candidates come from the map as it was made (bg, bo), in a fixed order.
  // ok(x, y) is the host's extra test for a site; a dungeon with no acceptable site gets null, and no mouth.
  // keep is a list chosen earlier: its entries stay where they are and only the missing ones are looked for.
  const SITE = 2, CLEAR = 4; // a mouth's site is the tiles within SITE of its centre; nothing built may lie within CLEAR of it
  function mouths(w, ok, keep) {
    const c = W >> 1, out = DUNGEONS.map((D, d) => keep && keep[d] || null), isW = g => g === G.WATER || g === G.DEEP;
    const land = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const i = at(x + dx, y + dy); if (isW(w.bg[i]) || w.bo[i] === O.EDGE) return false; } return true; };
    const far = (l, x, y, d) => l.every(s => !s || (s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y) >= d * d);
    if (w.reg) return mouths3(w, ok, out, land, far);
    const homes = (w.houses || []).map(h => [h.x + (h.w >> 1), h.y + (h.h >> 1)]);
    DUNGEONS.forEach((D, d) => {
      let best = out[d];
      for (let wide = 0; wide < 6 && !best; wide++) for (let t = 0; t < 500 && !best; t++) {
        const x = 8 + mix(t, d, w.seed, 901) % (W - 16), y = 8 + mix(t, d, w.seed, 907) % (H - 16), r2 = (x - c) * (x - c) + (y - c) * (y - c);
        const lo = Math.max(14, D.ring[0] - wide * 7), hi = D.ring[1] + wide * 7;
        if (r2 < lo * lo || r2 > hi * hi || !land(x, y, 3)) continue;
        if (!far(w.sites || [], x, y, 9) || !far(homes, x, y, 9) || !far(w.boss ? [w.boss] : [], x, y, 16) || !far(out, x, y, 16)) continue;
        if (ok && !ok(x, y)) continue;
        best = [x, y];
      }
      out[d] = best;
    });
    return out;
  }
  function mouths3(w, ok, out, land, far) { // an act world: one dungeon in each outer region, where heroes can walk to it, and clear of the ground meant for the region's town
    const seen = walkable(w), R = game.region(w);
    DUNGEONS.forEach((D, d) => {
      const k = R.v2 ? [2, 3, 1][d] : d + 1; // vaults in the Barrows, Cinderdeep in the Hills, the Choir in the Marsh. In a world of kind 4: Hills, Marsh, Barrows
      for (let wide = 0; wide < 5 && !out[d]; wide++) for (let t = 0; t < 900 && !out[d]; t++) {
        const x = 8 + mix(t, d, w.seed, 901) % (W - 16), y = 8 + mix(t, d, w.seed, 907) % (H - 16), r2 = (x - R.c) * (x - R.c) + (y - R.c) * (y - R.c), lo = 62 - wide * 2, hi = 88 + wide * 6;
        if (w.reg[at(x, y)] !== k || r2 < lo * lo || r2 > hi * hi || !seen[at(x, y)] || !seen[at(x, y + 1)] || !land(x, y, 3)) continue;
        if (!far([R.town[k]], x, y, 28 - wide * 2) || !far(w.sites || [], x, y, 9) || !far([w.boss], x, y, 18) || !far(out, x, y, 16) || (ok && !ok(x, y))) continue;
        out[d] = [x, y];
      }
    });
    return out;
  }
  function walkable(w) { // every tile of the made map that can be walked to from the middle
    const seen = new Uint8Array(N), q = [at(W >> 1, H >> 1)]; seen[q[0]] = 1;
    for (let n = 0; n < q.length; n++) for (const j of [q[n] - 1, q[n] + 1, q[n] - W, q[n] + W]) { if (j < 0 || j >= N || seen[j]) continue; const o = OBJ[w.bo[j]]; if (w.bg[j] === G.WATER || w.bg[j] === G.DEEP || (o && o.solid)) continue; seen[j] = 1; q.push(j); }
    return seen;
  }
  // A list of mouths from a save or from the host, made safe: three entries, each [x, y] well inside the map or null.
  const cleanMouths = l => DUNGEONS.map((D, d) => { const m = Array.isArray(l) ? l[d] : null; return Array.isArray(m) && Number.isInteger(m[0]) && Number.isInteger(m[1]) && m[0] >= 4 && m[1] >= 4 && m[0] < W - 4 && m[1] < H - 4 ? [m[0], m[1]] : null; });
  // Put the mouths on a world: the list the host chose, or (with no list, for tests and brand-new worlds) the first candidates.
  // It writes the made map as well as the live one, so a mouth never shows up in packDiff. Stamping twice is harmless.
  function stampMouths(w, list) {
    list = list ? cleanMouths(list) : mouths(w);
    const put = (i, g, o) => { if (g !== undefined) w.g[i] = w.bg[i] = g; if (o !== undefined) w.o[i] = w.bo[i] = o; };
    for (const m of list) {
      if (!m) continue; const [x, y] = m;
      for (let dy = -SITE; dy <= SITE; dy++) for (let dx = -SITE; dx <= SITE; dx++) put(at(x + dx, y + dy), dx * dx + dy * dy <= 5 ? G.PATH : undefined, 0);
      put(at(x, y), G.PATH, DO.MOUTH); put(at(x - 2, y), undefined, O.LANTERN); put(at(x + 2, y), undefined, O.LANTERN);
    }
    w.mouths = list;
    return list;
  }
  const mouthAt = (w, i) => (w.mouths || []).findIndex(m => m && at(m[0], m[1]) === i);
  // Which mouth's site a tile belongs to, or -1. Nothing on a site may be broken, dug or built on.
  const siteAt = (w, i) => { const x = i % W, y = Math.floor(i / W); return (w.mouths || []).findIndex(m => m && Math.abs(m[0] - x) <= SITE && Math.abs(m[1] - y) <= SITE); };

  // ---- floors ----
  const C = 14; // a floor is a grid of cells this many tiles across; each cell holds one room or one crossing
  const walk = (f, i) => !f.o[i] || f.o[i] === O.LANTERN ? f.g[i] === DG.FLOOR || f.g[i] === DG.RITE : false;
  // Every tile you can walk to from a start tile. open: treat sealed doors as open.
  function flood(f, start, open) {
    const seen = new Uint8Array(N), q = [start]; seen[start] = 1;
    for (let n = 0; n < q.length; n++) {
      const i = q[n], x = i % W;
      for (const j of [i - W, i + W, x ? i - 1 : -1, x < W - 1 ? i + 1 : -1]) {
        if (j < 0 || j >= N || seen[j]) continue;
        if (walk(f, j) || (open && f.o[j] === DO.SEAL)) { seen[j] = 1; q.push(j); }
      }
    }
    return seen;
  }
  // Steps from a start tile to every tile, -1 where there is no way. Used by tests and by anything that needs a route.
  function steps(f, start, open) {
    const d = new Int16Array(N).fill(-1), q = [start]; d[start] = 0;
    for (let n = 0; n < q.length; n++) {
      const i = q[n], x = i % W;
      for (const j of [i - W, i + W, x ? i - 1 : -1, x < W - 1 ? i + 1 : -1]) if (j >= 0 && j < N && d[j] < 0 && (walk(f, j) || (open && f.o[j] === DO.SEAL))) { d[j] = d[i] + 1; q.push(j); }
    }
    return d;
  }

  function build(seed, d, k, epoch, attempt) {
    const D = DUNGEONS[d], last = k === D.floors, [cols, rows] = D.grid[k - 1], theme = D.theme;
    const R = rng(seed, d * 31 + k, epoch, attempt), ri = n => Math.floor(R() * n);
    const SW = cols * C + 2, SH = rows * C + 2, x0 = (W - SW) >> 1, y0 = (H - SH) >> 1;
    const g = new Uint8Array(N).fill(DG.VOID), o = new Uint8Array(N).fill(DO.WALL), keep = new Uint8Array(N);
    const f = { d, k, epoch, attempt, theme, last, lvl: D.lvl[k - 1], x0, y0, w: SW, h: SH, g, o, rooms: [], seal: [], coffers: [], fonts: [], up: -1, down: -1, chamber: null };
    const open = (x, y, gg) => { const i = at(x, y); g[i] = gg || DG.FLOOR; o[i] = 0; };
    const shut = i => { g[i] = DG.VOID; o[i] = DO.WALL; };
    const cellX = c => x0 + 1 + c * C, cellY = r => y0 + 1 + r * C, ci = (c, r) => r * cols + c;

    // 1. a room, a crossing or a share of the boss's chamber for every cell
    const nodes = [], cell = new Array(cols * rows).fill(-1);
    if (last) {
      const bc = R() < .5 ? 0 : cols - 2, br = R() < .5 ? 0 : rows - 2, cx = cellX(bc) + C, cy = cellY(br) + C;
      nodes.push({ id: 0, kind: 'boss', cx, cy, x: cx - 9, y: cy - 9, w: 19, h: 19, links: [] });
      for (const [c, r] of [[bc, br], [bc + 1, br], [bc, br + 1], [bc + 1, br + 1]]) cell[ci(c, r)] = 0;
    }
    const spare = []; for (let n = 0; n < cols * rows; n++) if (cell[n] < 0) spare.push(n);
    for (let n = spare.length - 1; n > 0; n--) { const m = ri(n + 1), t = spare[n]; spare[n] = spare[m]; spare[m] = t; }
    const want = Math.max(4, Math.round(spare.length * .74));
    spare.forEach((n, j) => {
      const c = n % cols, r = Math.floor(n / cols), id = nodes.length; cell[n] = id;
      if (j < want) {
        const [lo, hi] = D.room, w = lo + ri(hi - lo + 1), h = lo + ri(hi - lo + 1);
        nodes.push({ id, kind: 'room', x: cellX(c) + 2 + ri(C - 3 - w), y: cellY(r) + 2 + ri(C - 3 - h), w, h, links: [] });
      } else nodes.push({ id, kind: 'cross', x: cellX(c) + 5 + ri(2), y: cellY(r) + 5 + ri(2), w: 3, h: 3, links: [] });
    });

    // 2. join them: a tree that reaches everything, a few extra ways round, and exactly one way into the chamber
    const edges = [], doors = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (const [dc, dr] of [[1, 0], [0, 1]]) {
      const c2 = c + dc, r2 = r + dr; if (c2 >= cols || r2 >= rows) continue;
      const a = cell[ci(c, r)], b = cell[ci(c2, r2)]; if (a === b) continue;
      const e = { a, b, c: c2, r: r2, horiz: dc === 1, on: false };
      (last && (a === 0 || b === 0) ? doors : edges).push(e);
    }
    const inTree = new Set([last ? 1 : 0]);
    for (;;) {
      const next = edges.filter(e => inTree.has(e.a) !== inTree.has(e.b)); if (!next.length) break;
      const e = next[ri(next.length)]; e.on = true; inTree.add(e.a); inTree.add(e.b);
    }
    for (const e of edges) if (!e.on && R() < .2) e.on = true;
    if (last) doors[ri(doors.length)].on = true;
    const live = () => [...edges, ...doors].filter(e => e.on);
    for (let again = true; again;) { // a crossing that leads nowhere is just a dead end: take it away
      again = false;
      for (const n of nodes) {
        if (n.kind !== 'cross' || n.gone) continue;
        const mine = live().filter(e => e.a === n.id || e.b === n.id);
        if (mine.length < 2) { n.gone = true; for (const e of mine) e.on = false; again = true; }
      }
    }
    for (const e of live()) { nodes[e.a].links.push(e.b); nodes[e.b].links.push(e.a); }

    // 3. carve the rooms
    for (const n of nodes) {
      if (n.gone) continue;
      if (n.kind === 'boss') { for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) if (dx * dx + dy * dy <= 86) open(n.cx + dx, n.cy + dy, dx * dx + dy * dy <= 22 ? DG.RITE : DG.FLOOR); }
      else for (let y = n.y; y < n.y + n.h; y++) for (let x = n.x; x < n.x + n.w; x++) open(x, y);
    }

    // 4. carve the passages, two tiles wide, with one bend where the two ends do not line up
    const span = (n, tall) => { const len = tall ? n.h : n.w, lo = len >= 5 ? 1 : 0; return [(tall ? n.y : n.x) + lo, (tall ? n.y : n.x) + len - 2 - lo]; };
    const hall = (xa, ya, xb, yb) => { for (let y = Math.min(ya, yb); y <= Math.max(ya, yb); y++) for (let x = Math.min(xa, xb); x <= Math.max(xa, xb); x++) { if (o[at(x, y)] === DO.WALL) open(x, y); keep[at(x, y)] = 2; } };
    for (const e of live()) {
      const A = nodes[e.a], B = nodes[e.b], hz = e.horiz;
      // p: where the passage leaves each end, along the wall. q: the first tile outside that wall.
      let pa, pb, qa, qb;
      if (A.kind === 'boss') { pa = (hz ? A.cy : A.cx) - 1; qa = (hz ? A.cx : A.cy) + 10; } else { const [lo, hi] = span(A, hz); pa = lo + ri(hi - lo + 1); qa = hz ? A.x + A.w : A.y + A.h; }
      if (B.kind === 'boss') { pb = (hz ? B.cy : B.cx) - 1; qb = (hz ? B.cx : B.cy) - 10; } else { const [lo, hi] = span(B, hz); pb = lo + ri(hi - lo + 1); qb = (hz ? B.x : B.y) - 1; }
      if (A.kind !== 'boss' && B.kind !== 'boss') { const [la, ha] = span(A, hz), [lb, hb] = span(B, hz), lo = Math.max(la, lb), hi = Math.min(ha, hb); if (lo <= hi && R() < .75) pa = pb = lo + ri(hi - lo + 1); }
      const m = hz ? cellX(e.c) : cellY(e.r); // the line between the two cells; the bend runs along it
      if (hz) { hall(qa, pa, m, pa + 1); hall(m - 1, pa, m, pb + 1); hall(m - 1, pb, qb, pb + 1); }
      else { hall(pa, qa, pa + 1, m); hall(pa, m - 1, pb + 1, m); hall(pb, m - 1, pb + 1, qb); }
      if (A.kind === 'boss') f.seal.push(hz ? at(qa, pa) : at(pa, qa), hz ? at(qa, pa + 1) : at(pa + 1, qa));
      if (B.kind === 'boss') f.seal.push(hz ? at(qb, pb) : at(pb, qb), hz ? at(qb, pb + 1) : at(pb + 1, qb));
    }
    for (let i = 0; i < N; i++) if (keep[i] === 2) { const x = i % W, y = Math.floor(i / W); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = at(x + dx, y + dy); if (!keep[j]) keep[j] = 1; } }

    // 5. who is who: the way in, the way on, the keeper, the treasure
    const rooms = nodes.filter(n => n.kind === 'room' && !n.gone);
    const hops = from => { const dist = new Map([[from.id, 0]]), q = [from]; for (let n = 0; n < q.length; n++) for (const l of q[n].links) if (!dist.has(l)) { dist.set(l, dist.get(q[n].id) + 1); q.push(nodes[l]); } return dist; };
    const farthest = (from, ok) => { const dist = hops(from); let best = null, bd = -1; for (const n of rooms) if (ok(n) && dist.get(n.id) > bd) { bd = dist.get(n.id); best = n; } return best; };
    let entry, goal;
    if (last) { goal = nodes[0]; entry = farthest(goal, () => true); }
    else { entry = farthest(farthest(rooms[ri(rooms.length)], () => true), () => true); goal = farthest(entry, n => n !== entry); }
    entry.kind = 'entry'; if (!last) goal.kind = 'goal';
    if (last) { const kp = farthest(entry, n => n.kind === 'room'); if (kp) kp.kind = 'keeper'; }
    const leaves = rooms.filter(n => n.kind === 'room' && n.links.length === 1), plain = () => rooms.filter(n => n.kind === 'room');
    const vaults = leaves.slice(0, 2); if (!vaults.length && plain().length > 2) vaults.push(plain()[ri(plain().length)]);
    for (const n of vaults) n.kind = 'vault';
    if (plain().length > 1 && R() < .8) plain()[ri(plain().length)].kind = 'font';
    for (const n of rooms) if (n.kind === 'room') n.kind = 'hall';

    // 6. the look of the place
    const ring = (n, x, y) => Math.min(x - n.x, y - n.y, n.x + n.w - 1 - x, n.y + n.h - 1 - y);
    if (theme === 1) for (const n of rooms) { // a mine: the rooms are rough caves
      for (let y = n.y; y < n.y + n.h; y++) for (let x = n.x; x < n.x + n.w; x++) {
        const i = at(x, y), rg = ring(n, x, y), corner = (x === n.x || x === n.x + n.w - 1) && (y === n.y || y === n.y + n.h - 1);
        if (!keep[i] && (rg === 0 && (corner || R() < .38) || rg === 1 && n.w >= 8 && n.h >= 8 && R() < .12)) shut(i);
      }
    }
    if (theme === 2) for (const n of rooms) { // a flooded undercroft: black water cuts some rooms in two, with one bridge
      if (n.kind === 'entry' || R() >= D.water || n.w < 8 || n.h < 7) continue;
      const tall = n.w >= n.h, len = tall ? n.h : n.w, mid = (tall ? n.x + (n.w >> 1) : n.y + (n.h >> 1)) - 1, bridge = 1 + ri(len - 4);
      for (let t = 0; t < len; t++) for (let u = 0; u < 2; u++) {
        if (t >= bridge && t < bridge + 3) continue;
        const i = tall ? at(mid + u, n.y + t) : at(n.x + t, mid + u); if (!keep[i]) { g[i] = G.DEEP; o[i] = 0; }
      }
      n.water = 1;
    }
    // Something solid may only stand where all eight tiles around it are open floor. Then it can never block a way through.
    const clear = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = at(x + dx, y + dy); if (o[i] || (g[i] !== DG.FLOOR && g[i] !== DG.RITE)) return false; } return !keep[at(x, y)]; };
    const stand = (x, y, oo) => { if (!clear(x, y)) return -1; o[at(x, y)] = oo; return at(x, y); };
    const centre = n => { // the nearest spot to the middle of a room where something solid may stand
      const mx = n.x + (n.w >> 1), my = n.y + (n.h >> 1);
      for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && clear(mx + dx, my + dy) && clear(mx + dx, my + dy + 1)) return [mx + dx, my + dy];
      return null;
    };
    for (const n of [entry, ...rooms.filter(r => r !== entry)]) {
      const c = n.kind === 'hall' ? null : centre(n);
      if (n.kind === 'entry' && c) { // the stair, and beside it a font to drink from between fights
        f.up = stand(c[0], c[1], DO.UP); f.entry = [c[0], c[1] + 1];
        for (const [dx, dy] of [[2, 0], [-2, 0], [2, 1], [-2, 1]]) { const i = stand(c[0] + dx, c[1] + dy, DO.FONT); if (i >= 0) { f.fonts.push(i); break; } }
      }
      if (n.kind === 'goal' && c) { f.down = stand(c[0], c[1], DO.DOWN); f.downAt = [c[0], c[1] + 1]; }
      if (n.kind === 'vault' && c) { const i = stand(c[0], c[1], O.COFFER); if (i >= 0) f.coffers.push(i); }
      if (n.kind === 'font' && c) { const i = stand(c[0], c[1], DO.FONT); if (i >= 0) f.fonts.push(i); }
      if (theme !== 1 && n.w >= 8 && n.h >= 8 && !n.water && R() < (theme === 2 ? .8 : .5)) for (const [px, py] of [[n.x + 2, n.y + 2], [n.x + n.w - 3, n.y + 2], [n.x + 2, n.y + n.h - 3], [n.x + n.w - 3, n.y + n.h - 3]]) stand(px, py, O.PILLAR);
      if (theme === 0 && n.kind !== 'entry') for (let t = ri(4); t > 0; t--) stand(n.x + 1 + ri(n.w - 2), n.y + 1 + ri(n.h - 2), O.GRAVE);
      const lamp = (x, y) => { const i = at(x, y); if (!o[i] && g[i] === DG.FLOOR) o[i] = O.LANTERN; };
      if (n.kind === 'entry') { lamp(n.x + 1, n.y + 1); lamp(n.x + n.w - 2, n.y + 1); lamp(n.x + 1, n.y + n.h - 2); lamp(n.x + n.w - 2, n.y + n.h - 2); }
      else if (R() < .5) lamp(n.x + 1 + ri(n.w - 2), n.y + 1 + ri(n.h - 2));
    }
    if (last) {
      const b = nodes[0]; f.chamber = { x: b.cx, y: b.cy, r: 9 }; f.boss = [b.cx, b.cy];
      for (const [dx, dy] of [[4, 4], [-4, 4], [4, -4], [-4, -4]]) stand(b.cx + dx, b.cy + dy, O.PILLAR);
      for (const [dx, dy] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) o[at(b.cx + dx, b.cy + dy)] = O.LANTERN;
      for (const i of f.seal) o[i] = DO.SEAL;
    }
    if (theme === 1) for (const n of rooms) { // seams in the cave walls: the one thing in a dungeon that can be mined
      for (let y = n.y - 1; y <= n.y + n.h; y++) for (let x = n.x - 1; x <= n.x + n.w; x++) {
        const i = at(x, y); if (o[i] !== DO.WALL || keep[i]) continue;
        if (![i - 1, i + 1, i - W, i + W].some(j => !o[j] && g[j] === DG.FLOOR) || R() >= .08) continue;
        const q = R(); g[i] = DG.FLOOR; o[i] = k >= 3 && q < .2 ? O.GLIM : q < .5 ? O.COPPER : q < .8 ? O.COAL : O.ROCK;
      }
    }

    // 7. wall up anything that cannot be reached, then describe the rooms for whoever fills them
    if (f.entry) {
      const seen = flood(f, at(f.entry[0], f.entry[1]), true);
      for (let i = 0; i < N; i++) if (!seen[i]) { if (walk(f, i) || (o[i] === O.LANTERN)) shut(i); else if (g[i] === G.DEEP && ![i - 1, i + 1, i - W, i + W].some(j => seen[j])) shut(i); }
    }
    const spot = n => { // somewhere to stand in the room, as near its middle as the furniture allows
      const mx = n.x + (n.w >> 1), my = n.y + (n.h >> 1);
      for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && walk(f, at(mx + dx, my + dy))) return [mx + dx, my + dy];
      return [mx, my];
    };
    const depth = hops(entry);
    for (const n of [...rooms, ...(last ? [nodes[0]] : [])]) f.rooms.push({ id: n.id, kind: n.kind, x: n.x, y: n.y, w: n.w, h: n.h, at: spot(n), far: depth.get(n.id) | 0, exits: n.links.length });
    return f;
  }

  // Everything that must be true of a floor. An empty list means it is sound.
  function check(f) {
    const bad = [], D = DUNGEONS[f.d];
    if (!f.entry || f.up < 0) return ['no way in'];
    const start = at(f.entry[0], f.entry[1]); if (!walk(f, start)) return ['the arrival tile is blocked'];
    const shutD = steps(f, start, false), openD = steps(f, start, true);
    for (const r of f.rooms) {
      const i = at(r.at[0], r.at[1]);
      if (openD[i] < 0) bad.push(`room ${r.id} (${r.kind}) cannot be reached`);
      if (r.kind === 'boss' ? shutD[i] >= 0 : shutD[i] < 0) bad.push(r.kind === 'boss' ? 'the chamber can be reached past the seal' : `room ${r.id} (${r.kind}) is behind the seal`);
    }
    if (f.last) { if (f.seal.length !== 2 || !f.chamber) bad.push('the last floor needs a sealed chamber'); if (!f.rooms.some(r => r.kind === 'keeper')) bad.push('no keeper room'); }
    else if (f.down < 0 || shutD[at(f.downAt[0], f.downAt[1])] < 0) bad.push('no way down');
    let n = 0;
    for (let i = 0; i < N; i++) {
      const x = i % W, y = Math.floor(i / W), inside = x > f.x0 && y > f.y0 && x < f.x0 + f.w - 1 && y < f.y0 + f.h - 1;
      if (f.o[i] !== DO.WALL && !inside) { bad.push('the floor leaks past its border'); break; }
      if (walk(f, i)) { n++; if (openD[i] < 0) { bad.push('there is floor nobody can reach'); break; } }
    }
    if (n < 300) bad.push('too small: ' + n + ' tiles');
    const goal = f.last ? at(f.rooms.find(r => r.kind === 'boss').at[0], f.rooms.find(r => r.kind === 'boss').at[1]) : at(f.downAt[0], f.downAt[1]);
    if (openD[goal] < 24) bad.push('the way through is too short: ' + openD[goal]);
    if (f.rooms.filter(r => r.kind !== 'entry' && r.kind !== 'boss').length < 3) bad.push('too few rooms');
    if (!f.fonts.length) bad.push('no font by the stair');
    if (f.lvl !== D.lvl[f.k - 1]) bad.push('wrong level');
    return bad;
  }
  const cache = new Map();
  // An act world's map is larger, and its three dungeons climb more gently, so that the last of them is not beyond heroes who have only played act 1.
  const LEVELS = DUNGEONS.map(D => [D.lvl, D.bossLvl]), ACTLEVELS = [[[4, 6, 8], 9], [[8, 10, 11, 13], 14], [[12, 14, 15, 17, 18], 19]];
  if (game.SIZERS) game.SIZERS.push((w, h, n) => { W = w; H = h; N = n; cache.clear(); DUNGEONS.forEach((D, d) => { [D.lvl, D.bossLvl] = (w > 144 ? ACTLEVELS : LEVELS)[d]; }); });
  // The floor every device agrees on: dungeon d (0, 1, 2), floor k (1 is the top), and how many times the dungeon has been cleared.
  function makeFloor(seed, d, k, epoch) {
    const key = [seed, d, k, epoch].join();
    if (cache.has(key)) return cache.get(key);
    if (!DUNGEONS[d] || k < 1 || k > DUNGEONS[d].floors) throw new Error('No such floor');
    for (let a = 0; a < 40; a++) { const f = build(seed | 0, d, k, epoch | 0, a); if (!check(f).length) { if (cache.size > 24) cache.clear(); cache.set(key, f); return f; } }
    throw new Error(`No sound layout for dungeon ${d} floor ${k}`); // the layout tests show this is never reached
  }
  // A floor in the shape game.js expects of a world, so a Host and the drawing code can use it unchanged. Always a fresh copy.
  const floorWorld = (f, seed) => ({ seed, bg: f.g.slice(), bo: f.o.slice(), g: f.g.slice(), o: f.o.slice(), sites: [], boss: f.boss || [f.entry[0], f.entry[1]], houses: [], floor: f });
  const floorName = (d, k) => `${DUNGEONS[d].name}, ${k === DUNGEONS[d].floors ? 'the last floor' : 'floor ' + k}`;
  function ascii(f) { // for looking at a floor in a terminal
    const ch = { [DO.UP]: '<', [DO.DOWN]: '>', [DO.SEAL]: 'S', [DO.FONT]: 'f', [O.COFFER]: 'c', [O.PILLAR]: 'o', [O.GRAVE]: '+', [O.LANTERN]: '*', [O.ROCK]: '%', [O.COAL]: '%', [O.COPPER]: '%', [O.GLIM]: '$' }, rows = [];
    for (let y = f.y0; y < f.y0 + f.h; y++) {
      let s = '';
      for (let x = f.x0; x < f.x0 + f.w; x++) { const i = at(x, y), oo = f.o[i]; s += oo === DO.WALL ? ([i - 1, i + 1, i - W, i + W].some(j => f.o[j] !== DO.WALL) ? '#' : ' ') : ch[oo] || (f.g[i] === G.DEEP ? '~' : f.g[i] === DG.RITE ? ':' : '.'); }
      rows.push(s);
    }
    return rows.join('\n');
  }

  return { DG, DO, KIND, DUNGEONS, RELICS, RELIC0, relicsOf, install, mix, rng, mouths, cleanMouths, stampMouths, mouthAt, siteAt, SITE, CLEAR, makeFloor, floorWorld, floorName, check, walk, flood, steps, ascii, build };
}
if (typeof module !== 'undefined') module.exports = makeDungeon;
