'use strict';
// MattBox towns: the screen's side. No drawing and no page elements here. It remembers what the host has said about
// towns, townsfolk and quests, and hands the screens ready words and the exact message to send for every button.
// Loads after town-data.js on every device. The only global this file makes is TownClient.
//
//   const town = new TownClient();
//   in onMsg(m):   if (town.msg(m)) redraw whatever is open        (handles towns, folk, plots, quests, npc, town1)
//   in onSnap(s):  town.snap(s)                                    (townsfolk near anyone: town.near)
//   to draw:       town.near = [{ id, x, y, a, name, title, role, mark, building, moving, lost }]
//   to act:        send(row.op) for any op found in the views below
class TownClient {
  constructor() { this.towns = new Map(); this.folk = new Map(); this.plots = []; this.quests = []; this.near = []; this.talking = null; this.sheet = null; }
  msg(m) {
    if (!m || typeof m !== 'object') return false;
    const part = (list, o) => { if (!o) list.length = 0; return list; }; // long lists arrive in pieces; the first piece starts the list again
    if (m.t === 'towns') { this.towns = new Map(m.l.map(([id, name, x, y, tier, pop, fixed]) => [id, { id, name, x, y, tier, pop, fixed: !!fixed }])); return true; }
    if (m.t === 'folk') { if (!m.o) this.folk.clear(); for (const [id, town, role, name, title] of m.l) this.folk.set(id, { id, town, role, name, title: title || (TOWN.ROLES[role] || {}).title || '' }); return true; }
    if (m.t === 'plots') { part(this.plots, m.o).push(...m.l.map(([x, y, w, h]) => ({ x, y, w, h }))); return true; }
    if (m.t === 'quests') { part(this.quests, m.o).push(...m.l.map(([id, k, st, prog, need, town, a0, a1, x, y]) => ({ id, k, st, prog, need, town, a0, a1, x, y }))); return true; }
    if (m.t === 'npc') { this.talking = m; return true; }
    if (m.t === 'town1') { this.sheet = m; return true; }
    return false;
  }
  snap(s) { // marks: 1 has work for you, 2 a finished quest to hand in
    this.near = (s && s.n || []).map(([id, x, y, a, f]) => ({ ...(this.folk.get(id) || { name: '', title: '', role: 0, town: 0 }), id, x: x / 32, y: y / 32, a: a / 10, mark: f & 3, building: !!(f & 4), moving: !!(f & 8), lost: !!(f & 16) }));
  }
  houses(base) { return (base || []).concat(this.plots); } // for w.houses, so the art can roof what the folk built
  closest(x, y) { let best = null, bd = TOWN.T.TALK; for (const n of this.near) { const d = Math.hypot(n.x - x, n.y - y); if (d < bd) { bd = d; best = n; } } return best; } // who a Talk button would speak to
  fireAt(i) { for (const t of this.towns.values()) if (!t.fixed && t.y * W + t.x === i) return t; return null; } // a vigil fire can be used, like a door
  // The blanks a quest's lines may have. q: { k, town, a0, a1, x, y, prog, need }
  words(q) {
    const tpl = TOWN.QUESTS[q.k], t = this.towns.get(q.town) || { name: '', x: CX, y: CY }, v = { n: q.need, left: Math.max(0, q.need - q.prog), town: t.name };
    if (tpl.kind === 'kill') { v.n = q.a1 || q.need; v.left = Math.max(0, v.n - q.prog); v.mob = q.a0 >= 0 && MOBS[q.a0] ? MOBS[q.a0].n : 'monster'; }
    if (tpl.kind === 'fetch') { v.n = q.a1; v.item = ITEMS[q.a0] ? ITEMS[q.a0].name.toLowerCase() : ''; }
    if (tpl.kind === 'ruins') { v.n = q.need || q.a0; v.left = Math.max(0, v.n - q.prog); }
    if (tpl.kind === 'letter') { const to = [...this.folk.values()].find(n => n.town === q.a0 && n.role === q.a1); v.name = to ? to.name : 'a friend'; v.home = (this.towns.get(q.a0) || {}).name || ''; }
    if (tpl.kind === 'rescue') v.home = (this.towns.get(q.a1) || {}).name || '';
    if (q.x || q.y) v.dir = TOWN.dirWord(tpl.kind === 'rescue' ? (this.towns.get(q.a1) || t).x : t.x, tpl.kind === 'rescue' ? (this.towns.get(q.a1) || t).y : t.y, q.x, q.y);
    return v;
  }
  // The conversation that is open, ready to show. Every op is the message to send when its button is pressed.
  talkView() {
    const m = this.talking; if (!m) return null;
    const n = this.folk.get(m.n) || { name: '', role: 0, town: 0 }, role = TOWN.ROLES[n.role], t = this.towns.get(n.town) || { name: '' };
    const row = ([k, st, id, prog, need, a0, a1, x, y]) => {
      const tpl = TOWN.QUESTS[k], q = { k, town: n.town, a0, a1, x, y, prog, need: st ? need : 0 }, v = this.words(q);
      return { title: tpl.title, state: ['offered', 'active', 'done'][st], text: TOWN.fill(st === 0 ? tpl.ask : st === 1 ? tpl.wait : tpl.done, v), count: st === 1 && need > 1 ? `${prog} of ${need}` : '',
        reward: `${tpl.silver} silver` + (tpl.gear ? ', and something from the chest' : ''), story: !!tpl.story,
        button: st === 0 ? { label: 'Accept', op: { t: 'qtake', n: m.n, k } } : st === 2 || tpl.kind === 'fetch' ? { label: st === 2 ? 'Hand in' : 'Not yet', op: st === 2 ? { t: 'qdone', n: m.n, q: id } : null } : null,
        drop: st ? { label: 'Give up', op: { t: 'qdrop', q: id } } : null };
    };
    return { id: m.n, name: n.name, title: n.title || role.title, town: t.name,
      line: m.hi === -1 ? TOWN.SAY.lost : m.hi === -2 ? TOWN.SAY.follow : m.fin !== undefined ? TOWN.fill(TOWN.QUESTS[m.fin].done, { town: t.name }) : m.busy ? TOWN.SAY.busy : TOWN.fill(role.hi[m.hi] || role.hi[0], { town: t.name }),
      quests: (m.q || []).map(row),
      lore: m.hi < 0 || m.busy ? [] : TOWN.LORE.filter(l => l.by === role.key).map(l => ({ title: l.title, text: l.text })), // the old stories, for whoever keeps them
      shop: (m.shop || []).map(([k, id, left, price, s]) => ({ id, name: s ? itemName(s) : ITEMS[id].name, left, price, slot: s || null, quality: s ? s[3][0] : 0, lines: s ? itemLines(s) : [], op: left > 0 ? { t: 'buy', n: m.n, k, c: 1 } : null })), // slot, quality and lines are set for arms that carry power
      sells: !!m.shop, sell: (slot, half) => ({ t: 'sell', n: m.n, i: slot, half: !!half }), offer: s => s ? TOWN.sellPrice(role, s, s[1]) : 0, // what they would pay for a bag slot
      services: (m.svc || []).map(s => ({ key: s, label: { repair: 'Mend a tool', reforge: 'Reforge a magic item', seal: 'Buy a sealed reliquary' }[s], needsItem: s !== 'seal', op: slot => ({ t: 'svc', n: m.n, s, i: slot }),
        cost: (slot, lvl) => s === 'repair' ? (slot && ITEMS[slot[0]].tool && slot[2] < ITEMS[slot[0]].dur ? `${TOWN.repairCost(slot)} silver` : '') : s === 'reforge' ? (slot && slot[3] && slot[3][0] >= 1 && slot[3][0] <= 2 ? `${TOWN.reforgeCost(slot)[0]} silver and ${TOWN.reforgeCost(slot)[1]} rune shard${TOWN.reforgeCost(slot)[1] > 1 ? 's' : ''}` : '') : `${TOWN.sealPrice(lvl || 1)} silver` })) };
  }
  // The quest list for the corner of the screen: what is promised, how far along, and where to go.
  journal() {
    return this.quests.map(q => {
      const tpl = TOWN.QUESTS[q.k], v = this.words(q), giver = [...this.folk.values()].find(n => n.town === q.town && TOWN.ROLES[n.role].key === tpl.by), t = this.towns.get(q.town);
      return { id: q.id, title: tpl.title, done: q.st === 2, line: q.st === 2 ? `Return to ${giver ? giver.name : 'the one who asked'}${t ? ' in ' + t.name : ''}.` : TOWN.fill(tpl.wait, v), count: q.need > 1 ? `${Math.min(q.prog, q.need)} of ${q.need}` : '',
        where: q.st === 2 && t ? { x: t.x, y: t.y } : q.x || q.y ? { x: q.x, y: q.y } : null, drop: { t: 'qdrop', q: q.id } };
    });
  }
  // What the vigil fire tells you.
  sheetView() {
    const s = this.sheet; if (!s) return null;
    const next = s.next >= 0 ? TOWN.ROLES[s.next] : null, C = TOWN.COMFORT, mins = Math.ceil(s.eta / 60);
    return { id: s.id, title: `${s.name}, a ${TOWN.T.TIER[s.tier].toLowerCase()} of ${s.pop}`, renown: s.renown,
      next: next ? `Next to come: a ${next.title.toLowerCase()}, at ${s.at} renown.` : '', want: TOWN.WANT[s.want] + (s.want === 'soon' && mins > 1 ? ` About ${mins} minutes.` : ''),
      comfort: C.map(([k, per, cap, say], i) => ({ label: say, have: s.c[i], most: Math.ceil(cap / per), full: s.c[i] * per >= cap })), rename: null }; // towns keep the name they were given (Nick, 2026-12-31)
  }
}
if (typeof module !== 'undefined') module.exports = TownClient;
