'use strict';
// MattBox, the new start: a world made with it (`wild: 1` in its save) has no town. Heroes wake in a clearing with their
// weapon and a bedroll, gather what a Campfire takes, and whoever sets one down founds the first town there, for everyone in the
// world. Ceckard Dain, the lore keeper, is always the first to come, soon after the fire is lit. Old Brannoch follows the
// smoke after a few minutes, and Sister Ysolde comes when the players have built what brings her (EMBER.come below). A world without `wild` is not touched by anything in this file.
//
// Loads after town.js and town-client.js on every device and edits neither: like town.js it wraps what it has to hear from
// (Towns.attach, a few Towns and TownClient methods, and OPS.place / hit / use / craft). The only global it makes is Founding.
//
// Host side, on a Towns of a wild world:  tw.em = { lit, at, mask }   lit: the fire stands. at: the town clock when it was lit.
//   mask: who has come (1 pedlar, 2 reeve, 4 keeper). Saved as tw.e = [x, y, at, mask]; no tw.e means no fire yet.
//   host.home is the fire's tile (or -1): new heroes arrive there and the fallen wake there. Town 0 is the first town as always;
//   until the fire is lit it has no folk and is not sent to the screens.
const Founding = (() => {
  const { T, ROLES, ROLE, QUESTS, QUEST } = TOWN;
  // ---- the numbers ----
  const EMBER = {
    CAMP: 10,         // nothing rises this near the clearing where heroes wake, until the fire is lit somewhere
    APART: 32,        // nearest a homestead's vigil fire may stand to a fire the players lit: two claims (T.R each) and a little, so settlers never build in the first town's firelight
    RUIN: 8, EDGE: 4, // the fire may go anywhere but among a ruin's stones, at the world's edge, by the King's court (T.COURT) or by a dungeon mouth (T.MOUTH)
    // who comes to the fire and what brings them: so many seconds after it is lit, or things the players set down within T.R tiles of it.
    // Nobody else sets out until the first of them has reached the fire.
    come: [{ key: 'reeve', after: 45 }, { key: 'pedlar', after: 180 }, { key: 'keeper', need: { bed: 1, door: 1 } }]
  };
  const BIT = { pedlar: 1, reeve: 2, keeper: 4 };
  const ID = {}; ROLES.filter(r => r.fixed).forEach((r, k) => { ID[r.key] = k + 1; }); // the numbers the first town's three have always had
  const SAYS = { bench: 'A workbench', chest: 'A chest', bed: 'A bedroll', door: 'A door', floor: 'Plank floor', light: 'A brazier', forge: 'A forge', wall: 'Walls' }; // for the fire's panel
  const tx = i => i % W, ty = i => Math.floor(i / W);
  const mine = h => h && h.town && h.town.h === h && h.town.em ? h.town : null; // the Towns of a wild world, or null
  const quiet = (p, m) => { const now = performance.now(); if (p.guardAt === undefined || now - p.guardAt > 2500) { p.guardAt = now; p.send({ t: 'msg', m }); } };
  const met = (sv, need) => !!sv && Object.entries(need).every(([k, n]) => sv[k] >= n);

  // ---- quests that show the way. Nobody gives them and nobody takes them back: they are set and finished here. ----
  const quest = (tw, key) => tw.quests.find(q => q.k === QUEST[key]);
  function setQuest(tw, key) {
    const tpl = QUESTS[QUEST[key]]; if (!tpl || quest(tw, key)) return;
    tw.quests.push({ id: tw.nextQ++, k: tpl.i, town: 0, st: 1, prog: 0, need: tpl.goal ? Object.keys(tpl.goal).length : 1, a: [], x: 0, y: 0, s: 0, npc: 0 });
  }
  function endQuest(tw, key) { // paid once in a world, however often the fire is moved
    const q = quest(tw, key); if (!q) return;
    if (tw.story[key]) { tw.quests = tw.quests.filter(o => o !== q); tw.sendQuests(); } else tw.finish(q, null);
  }

  // ---- lighting the fire ----
  const called = tw => tw.list[0].name; // the first town's name is town 0's in town.js and is written nowhere else, so a new name is one word there
  // Why the first fire cannot go on tile i, or ''. Anywhere the players choose, but for the few places a town cannot be.
  function canLight(tw, i) {
    const h = tw.h, w = h.w, x = tx(i), y = ty(i), E = EMBER.EDGE;
    if (tw.em.lit) return `${called(tw)} already has its fire.`;
    if (x < E || y < E || x > W - 1 - E || y > H - 1 - E) return 'Too close to the edge of the world.';
    if (isWater(w.g[i])) return 'A fire will not take on water.';
    if (Math.hypot(x - w.boss[0], y - w.boss[1]) < T.COURT) return 'Nothing will settle this close to the Hollow King.';
    if (w.sites.some(s => Math.hypot(x - s[0], y - s[1]) < EMBER.RUIN)) return 'Not among the old stones. Set the fire a little way off.';
    if (Array.isArray(h.mouths) && h.mouths.some(m => Array.isArray(m) && Math.hypot(x - m[0], y - m[1]) < T.MOUTH)) return 'Too close to a way down into the dark. Folk will not sleep beside one.';
    if (tw.homes().some(t => Math.hypot(x - t.x, y - t.y) < T.FAR)) return 'Too close to another fire.';
    return '';
  }
  function stand(tw, x, y) { // the fire stands at x, y: the town is there now
    const h = tw.h, e = tw.list[0], i = at(x, y);
    e.x = x; e.y = y; tw.em.lit = 1; h.home = i; tw.own.set(i, 0); zoneFrom(x, y);
    const o = h.w.o[i]; if (!o || o === O.TALL || o === O.FLOWER) { h.grow.delete(i); h.set(i, O.LANTERN); } // a save that lost its fire gets it back, but never over something that stands there
  }
  function light(tw, p, i) { // p set the Campfire down on tile i
    stand(tw, tx(i), ty(i)); tw.em.at = tw.clock; tw.em.mask = 0;
    tw.say(`${p ? p.name : 'Someone'} lit the first fire. ${called(tw)} is founded.`);
    tw.say('Folk will see the smoke. Warm your hands at the fire to learn who may come.');
    endQuest(tw, 'first'); tw.story.first = 1;
    for (const c of EMBER.come) for (const tpl of QUESTS) if (tpl.kind === 'bring' && tpl.who === c.key && !tw.story[tpl.key]) setQuest(tw, tpl.key);
    tw.survey(tw.list[0]); progress(tw);
    tw.sendTowns(); tw.sendFolk(); tw.sendQuests(); h_dirty(tw);
  }
  function douse(tw, p) { // only while nobody has come but the first of them, who follows the fire: the fire goes back in the bag and the town with it
    const h = tw.h, e = tw.list[0], i = h.home;
    if (addTo(p.inv, I.hearth, 1)) return p.send({ t: 'msg', m: 'Your bag is full.' });
    tw.own.delete(i); h.set(i, 0); h.inv(p); tw.em.lit = 0; tw.em.at = 0; tw.em.mask = 0; tw.folk.delete(ID[EMBER.come[0].key]); h.home = -1; e.x = CX; e.y = CY; e.sv = null; zoneFrom(CX, CY);
    tw.quests = tw.quests.filter(q => QUESTS[q.k].kind !== 'bring'); setQuest(tw, 'first');
    tw.say(`The fire of ${called(tw)} has been put out. Carry it where you will.`);
    tw.sendTowns(); tw.sendFolk(); tw.sendQuests(); h_dirty(tw);
  }
  const h_dirty = tw => { tw.h.dirty = true; };

  // ---- who comes ----
  function arrive(tw, key, walkIn) { // walkIn: they come into sight at the edge of the firelight and walk to the fire
    const r = ROLES[ROLE[key]], e = tw.list[0], px = e.x + r.fixed[0], py = e.y + r.fixed[1];
    const n = { id: ID[key], town: 0, role: r.i, name: r.names[0], x: 0, y: 0, a: 1.57, plot: -1, st: 'fixed', path: [], mark: 0, at: -1, post: at(px, py) };
    let i = tw.spot(px, py, 9, n); if (i < 0) { const [x, y] = tw.freeNear(px, py); i = at(x, y); }
    n.x = tx(i) + .5; n.y = ty(i) + .5; n.at = i; n.a = Math.atan2(e.y + .5 - n.y, e.x + .5 - n.x);
    tw.folk.set(n.id, n); tw.em.mask |= BIT[key];
    if (walkIn) {
      const from = tw.edge(e, i);
      if (from >= 0 && from !== i) { n.x = tx(from) + .5; n.y = ty(from) + .5; n.coming = 1; tw.walk(n, i, e); tw.say(`A stranger is on the road to ${called(tw)}.`); }
      if (!n.path.length) welcome(tw, n);
      tw.sendFolk(); h_dirty(tw);
    }
    return n;
  }
  function welcome(tw, n) { // they have reached the fire
    const r = ROLES[n.role]; n.coming = 0;
    tw.say(`${n.name} the ${r.title.toLowerCase()} has come to ${called(tw)}.`);
    for (const tpl of QUESTS) if (tpl.kind === 'bring' && tpl.who === r.key) { endQuest(tw, tpl.key); tw.story[tpl.key] = 1; }
    asks(tw, r.key); progress(tw); tw.sendQuests();
    tw.sendTowns();
  }
  function asks(tw, key) { for (const tpl of QUESTS) if (tpl.kind === 'bring' && tpl.from === key && !tw.story[tpl.key]) setQuest(tw, tpl.key); } // what they ask for once they are here
  function progress(tw) { // how far along the things are that bring someone, or that someone here has asked for
    const sv = tw.list[0].sv; let changed = false;
    for (const q of tw.quests.slice()) { const tpl = QUESTS[q.k]; if (tpl.kind !== 'bring' || !sv) continue; const n = Object.entries(tpl.goal).filter(([k, v]) => sv[k] >= v).length; if (n !== q.prog) { q.prog = n; changed = true; } if (tpl.from && n >= q.need) { endQuest(tw, tpl.key); tw.story[tpl.key] = 1; h_dirty(tw); } }
    if (changed) tw.sendQuests();
  }
  function tick(tw, dt) {
    const em = tw.em, e = tw.list[0];
    if ((em.slow = (em.slow || 0) + dt) < 1) return;
    em.slow = 0;
    for (const n of tw.folk.values()) if (n.coming && !n.path.length) welcome(tw, n);
    if (!em.lit) { if (!quest(tw, 'first')) { setQuest(tw, 'first'); tw.sendQuests(); } return; }
    if ((em.look = (em.look || 0) + 1) >= 3 || !e.sv) { em.look = 0; tw.survey(e); progress(tw); }
    const first = EMBER.come[0].key, led = () => { const n = tw.folk.get(ID[first]); return n && !n.coming; };
    for (const c of EMBER.come) {
      if (em.mask & BIT[c.key] || (c.key !== first && !led())) continue;
      if (c.after !== undefined ? tw.clock - em.at >= c.after : met(e.sv, c.need)) arrive(tw, c.key, true);
    }
  }
  function sheet(tw, p) { // what you learn by warming your hands at the first town's fire
    const em = tw.em, e = tw.list[0];
    p.send({ t: 'town1', id: 0, name: e.name, e: 1, folk: EMBER.come.map(c => {
      const n = tw.folk.get(ID[c.key]), here = em.mask & BIT[c.key];
      return [ROLE[c.key], here ? (n && n.coming ? 1 : 2) : 0, c.after !== undefined && !here ? Math.max(0, Math.round(c.after - (tw.clock - em.at))) : 0,
        Object.entries(c.need || {}).map(([k, v]) => [k, e.sv ? Math.min(e.sv[k], 99) : 0, v])];
    }) });
  }

  // ---- a wild world opens ----
  function open(tw, s) {
    const e = tw.list[0];
    for (const n of [...tw.folk.values()]) if (n.st === 'fixed') tw.folk.delete(n.id); // nobody lives by a fire that is not lit
    tw.em = { lit: 0, at: 0, mask: 0 }; e.hearth = 1; tw.h.home = -1;
    const ok = Array.isArray(s) && Number.isInteger(s[0]) && Number.isInteger(s[1]) && s[0] > 0 && s[1] > 0 && s[0] < W - 1 && s[1] < H - 1;
    if (ok) {
      stand(tw, s[0], s[1]); tw.em.at = Number.isFinite(+s[2]) ? clamp(Math.floor(+s[2]), 0, 1e9) : 0;
      for (const c of EMBER.come) if (s[3] & BIT[c.key]) arrive(tw, c.key, false); // whoever was on the road when the world was saved is at the fire now
      for (const tpl of QUESTS) if (tpl.kind === 'bring' && (tw.em.mask & BIT[tpl.who])) { tw.story[tpl.key] = 1; tw.quests = tw.quests.filter(q => q.k !== tpl.i); }
      for (const c of EMBER.come) if (tw.em.mask & BIT[c.key]) asks(tw, c.key);
      tw.story.first = 1; tw.quests = tw.quests.filter(q => q.k !== QUEST.first);
      tw.survey(e);
    } else { tw.quests = tw.quests.filter(q => QUESTS[q.k].kind !== 'bring'); setQuest(tw, 'first'); }
  }

  // ---- joining the game. Runs once, when this file loads. ----
  function install() {
    const attach = Towns.attach;
    Towns.attach = (h, save) => {
      const tw = attach(h, save);
      zoneFrom(CX, CY); // monsters are measured from the middle of the map, until a wild world's fire says otherwise
      if (h.wild && h.wild < 3) open(tw, save && save.tw && save.tw.e);
      return tw;
    };
    const P = Towns.prototype;
    const save = P.save; P.save = function () { const s = save.call(this); if (this.em && this.em.lit) s.e = [this.list[0].x, this.list[0].y, Math.round(this.em.at), this.em.mask]; return s; };
    const tk = P.tick; P.tick = function (dt) { tk.call(this, dt); if (this.em) tick(this, dt); };
    const claims = P.claims; P.claims = function (x, y, r) { // the firelight of the first town is safe ground, and so is the clearing until there is a fire
      if (claims.call(this, x, y, r)) return true;
      if (!this.em) return false;
      const e = this.list[0];
      return this.em.lit ? Math.hypot(x - e.x - .5, y - e.y - .5) < T.R + r - 4 : Math.hypot(x - CX - .5, y - CY - .5) < EMBER.CAMP + r - 4;
    };
    const canFound = P.canFound; P.canFound = function (i) { // a homestead waits for the first town's fire, and keeps its whole claim out of its firelight, where the players build
      if (!this.em) return canFound.call(this, i);
      if (!this.em.lit) return `${called(this)} has no fire yet. Set down a Campfire first.`;
      const e = this.list[0]; return Math.hypot(i % W - e.x, Math.floor(i / W) - e.y) < EMBER.APART ? `Too close to ${called(this)}. Carry the fire further out.` : canFound.call(this, i);
    };
    const sendTowns = P.sendTowns; P.sendTowns = function (p) { // the first town is on nobody's map until it is lit
      if (!this.em || this.em.lit) return sendTowns.call(this, p);
      const all = this.list; this.list = all.slice(1); try { sendTowns.call(this, p); } finally { this.list = all; }
    };
    const hello = P.hello; P.hello = function (p) { hello.call(this, p); if (this.em && !this.em.lit) p.send({ t: 'msg', m: `No town stands here yet. Make a Campfire and found ${called(this)}.` }); };

    const place = OPS.place; OPS.place = (h, p, m) => {
      const tw = mine(h), i = m && m.i, s = m && m.s;
      const it = h.reach(p, i) && slotNo(s) && p.inv[s] ? ITEMS[p.inv[s][0]] : null;
      if (!it || !it.hearth || h.wild >= 3) return place(h, p, m); // an act world has its own rules for fires (act.js)
      if (!tw) return quiet(p, 'This land already has its town.');
      if (tw.em.lit) return place(h, p, m); // a campfire left over once the town is lit is only a brazier
      const no = canLight(tw, i); if (no) return quiet(p, no);
      const was = p.inv[s]; place(h, p, m);
      if (p.inv[s] !== was && h.w.o[i] === O.LANTERN) light(tw, p, i);
    };
    const hit = OPS.hit; OPS.hit = (h, p, m) => {
      const tw = mine(h), i = m && m.i;
      if (tw && tw.em.lit && i === h.home && h.reach(p, i)) {
        if (!(tw.em.mask & ~BIT[EMBER.come[0].key]) && !tw.homes().length) return douse(tw, p);
        return quiet(p, `${called(tw)} has gathered round this fire. It cannot be moved.`);
      }
      hit(h, p, m);
    };
    const use = OPS.use; OPS.use = (h, p, m) => {
      use(h, p, m);
      const tw = mine(h), i = m && m.i;
      if (tw && tw.em.lit && i === h.home && h.reach(p, i)) { tw.survey(tw.list[0]); progress(tw); sheet(tw, p); }
    };
    const craft = OPS.craft; OPS.craft = (h, p, m) => {
      const R = m && Number.isInteger(m.r) ? RECIPES[m.r] : null;
      if (R && R.out === I.hearth && !(h.wild >= 3)) { const tw = mine(h); if (!tw || tw.em.lit) return p.send({ t: 'msg', m: tw ? `${called(tw)} already has its fire.` : 'This land already has its town.' }); }
      craft(h, p, m);
    };

    // ---- the screen's side ----
    const C = TownClient.prototype;
    const msg = C.msg; C.msg = function (m) {
      const r = msg.call(this, m); Founding.screen = this;
      if (r && m.t === 'towns' && this.wild) { const e = this.towns.get(0); if (e) e.hearth = true; } // a town the players lit: its fire can be used, and is drawn as a hearth
      return r;
    };
    const fireAt = C.fireAt; C.fireAt = function (i) { const e = this.towns.get(0); return fireAt.call(this, i) || (e && e.hearth && e.y * W + e.x === i ? e : null); };
    const talkView = C.talkView; C.talkView = function () { // by a new fire the three have other things to say
      const v = talkView.call(this), m = this.talking; if (!v || !m) return v;
      const n = this.folk.get(m.n), role = n && ROLES[n.role], t = n && this.towns.get(n.town);
      if (role && role.hi2 && t && t.hearth && m.hi >= 0 && m.fin === undefined && !m.busy) v.line = TOWN.fill(role.hi2[m.hi % role.hi2.length], { town: t.name });
      const ask = role && t && t.hearth && m.hi >= 0 && m.fin === undefined && !m.busy && QUESTS.find(q => q.from === role.key && this.quests.some(o => o.k === q.i)); if (ask) v.line = ask.ask; // until it is done, what they ask for comes first
      return v;
    };
    const sheetView = C.sheetView; C.sheetView = function () { // the fire's panel: who has come, who is still to come, and what brings them (the page's own header carries the town's name)
      const s = this.sheet; if (!s || !s.e) return sheetView.call(this);
      const who = f => { const r = ROLES[f[0]]; return `${r.names[0]} the ${r.title.toLowerCase()}`; };
      const here = s.folk.filter(f => f[1] === 2).length, next = s.folk.find(f => f[1] === 1) || s.folk.find(f => f[1] === 0), mins = next ? Math.ceil(next[2] / 60) : 0;
      return { id: 0, title: !here ? 'Newly lit' : here < s.folk.length ? `${here} of ${s.folk.length} have come` : `All ${here} have come`, renown: here, count: here, countLabel: 'Townsfolk', heading: 'What brings them',
        next: next ? `Next to come: ${who(next)}.` : '',
        want: !next ? 'Everyone who was coming has come.' : next[1] === 1 ? 'Already on the road.' : next[3].length ? 'They will come when the town has what they look for.' : `The smoke has to be seen first.${mins > 1 ? ` About ${mins} minutes.` : ' Any moment now.'}`,
        comfort: s.folk.flatMap(f => f[3].map(([k, have, need]) => ({ label: `${SAYS[k] || k}, for ${ROLES[f[0]].names[0]}`, have: f[1] ? need : Math.min(have, need), most: need, full: !!f[1] || have >= need }))),
        rename: null };
    };
    // the Campfire is only worth making while a wild world has no town: the craft list may ask
    const R = RECIPES.find(r => r.out === I.hearth);
    if (R) R.when = () => { const c = Founding.screen; return !!(c && c.wild && !c.towns.has(0)); };
  }

  install();
  // For tests: set the first fire on tile i as player p would with a Campfire in hand. Returns '' or why not.
  const found = (h, i, p) => { const tw = mine(h); if (!tw) return 'not a world made with the new start'; const no = canLight(tw, i); if (no) return no; const o = h.w.o[i]; if ((o && o !== O.TALL && o !== O.FLOWER) || isWater(h.w.g[i])) return 'There is no room there.'; h.set(i, O.LANTERN); light(tw, p || null, i); return ''; };
  return { EMBER, BIT, canLight: (h, i) => { const tw = mine(h); return tw ? canLight(tw, i) : 'not a world made with the new start'; }, found, screen: null };
})();
if (typeof module !== 'undefined') module.exports = Founding;
