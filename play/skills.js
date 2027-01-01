'use strict';
// MattBox skill trees: fifteen skills for each hero in three branches of five, what each one does, and how heroes that were
// saved with the four first skills are carried over. Loaded before game.js on every device. No drawing in this file.
// game.js calls Skills.init once and a few hooks from its fighting code; without this file it runs with the first skills only.
const Skills = (() => {
  const ROWS = [1, 3, 6, 10, 15]; // the hero level at which each row of a branch opens
  const MAX = 10, BAR = 4, N = 15, RESET = 10; // ranks per skill, skill buttons, skills per hero, coins per level to start over again
  let D = null; // what game.js lends: Host, OPS, CLASSES, MOBS, CAST, helpers
  const LEG = [[], [], [], []]; // LEG[class][place among the four first skills] = number in the tree, or -1
  const pct = v => Math.round(v * 100), sec = v => (Math.round(v * 10) / 10).toFixed(1);
  const mendBase = (r, lvl) => D && D.mendBase ? D.mendBase(r, lvl) : Math.round(8 + 3 * r + 1.5 * lvl);
  const r32 = v => Math.round(v * 32), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // ---- helpers the skills are built from ----
  const hit = (h, p, m, mult, now, eff) => h.hit ? h.hit(p, m, mult, now, eff) : h.strike(p, m, mult, now, eff);
  const nova = (h, x, y, r, c) => h.fx.push(['nova', r32(x), r32(y), Math.round(r * 10), c]);
  // The art thread's newer art.js (the one that has treeURL) draws ground effects itself and knows four more ring colours:
  // 4 fire, 5 bone, 6 steel, 7 storm. Older art would draw those white and ignores 'zone', so the old looks are kept for it.
  const newArt = () => typeof treeURL === 'function', hue = (old, neu) => newArt() ? neu : old;
  const glow = (h, q, c) => h.fx.push(['buff', q.k, c]);
  const burst = (h, p, x, y, r, mult, now, eff) => { for (const m of h.near(x, y, r)) hit(h, p, m, mult, now, eff); h.smiteNear(p, x, y, r, mult, now); };
  const friends = (h, p, r, fallen) => [...h.players.values()].filter(q => (fallen || !q.dead) && q.k !== p.duel && dist(q, p) < r);
  const boss = m => { const d = D.MOBS[m.kind]; return !!(d && (d.boss || d.dboss)); };
  const clear = (h, p, x, y) => { const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy); for (let k = .5; k < d; k += .5) if (D.wallAt(h.w, Math.floor(p.x + dx / d * k), Math.floor(p.y + dy / d * k))) return false; return true; };
  // where a spell cast "over there" comes down: on the first foe along the aim, or else a few steps ahead
  function spot(h, p, a, range, ahead) {
    let best = null, bd = range;
    const look = t => { const d = dist(t, p); if (d < bd && (d < 1 || D.adiff(Math.atan2(t.y - p.y, t.x - p.x), a) < .3) && clear(h, p, t.x, t.y)) { bd = d; best = t; } };
    for (const m of h.mobs) if (!m.gone) look(m);
    const q = h.rival(p); if (q && !q.dead) look(q);
    if (best) return [best.x, best.y];
    let x = p.x, y = p.y;
    for (let k = .5; k <= ahead; k += .5) { const nx = p.x + Math.cos(a) * k, ny = p.y + Math.sin(a) * k; if (D.wallAt(h.w, Math.floor(nx), Math.floor(ny))) break; x = nx; y = ny; }
    return [x, y];
  }
  // a patch of ground that keeps working for a while (every), or one blow that lands after a moment (at)
  function zone(h, p, o, now) {
    const z = { id: h.nextJ++, by: p, next: now, ...o }; (h.zones || (h.zones = [])).push(z);
    if (newArt()) h.fx.push(['zone', z.id, r32(z.x), r32(z.y), Math.round(z.r * 10), z.k, Math.round((z.at || z.till) - now)]); // k: 0 hallowed, 1 cinders, 2 whiteout, 3 caltrops, 4 arrows, 5 starfall, 6 dawnfall
    else if (z.at) h.fx.push(['trap', z.id, r32(z.x), r32(z.y), Math.round(z.r * 10), Math.round(z.at - now)]);
    return z;
  }
  function dot(m, by, total, ms, now, bleed) { // burning and bleeding: the total is dealt in half-second bites
    if (!(total >= 1) || m.gone) return; const l = m.dots || (m.dots = []); if (l.length >= 4) l.shift();
    l.push({ by, bite: total / (ms / 500), till: now + ms, next: now + 500, bleed: bleed ? 1 : 0 });
  }
  function raw(h, p, m, d, now) { // damage that is not a blow: no critical strikes, nothing rides on it
    if (m.gone) return; if (m.mark && now < m.mark.till) d *= 1 + m.mark.amp;
    d = Math.max(1, Math.round(d)); m.hp -= d; m.rage = now + 8000; if (p.key !== undefined) (m.know || (m.know = new Map())).set(p, now);
    h.fx.push(['dn', r32(m.x), r32(m.y), d, 0]); if (m.hp <= 0) h.kill(m, p, now);
  }
  function ward(q, amt, ms, now, chill) { const w = q.ward && now < q.ward.till ? q.ward : null; q.ward = { till: now + ms, amt: Math.max(amt, w ? w.amt : 0), chill: chill || (w ? w.chill : 0) }; }
  function mend(h, p, q, n, now) { // a Mender's heal; with Overflow, what a full friend cannot hold becomes a ward
    const over = q.hp + n - q.c.life, r = p.cls === 1 && p.tr ? p.tr[3] : 0;
    h.heal(q, n);
    if (over > 0 && r && !q.dead) { const cap = q.c.life * (.08 + .02 * r), w = q.ward && now < q.ward.till ? q.ward.amt : 0; ward(q, Math.min(cap, w + over), 8000, now); }
  }
  function snare(h, p, x, y, mult, eff, now, more) {
    if (D.solidAt(h.w, Math.floor(x), Math.floor(y))) { x = p.x; y = p.y; }
    const craft = p.tr[8], t = { id: h.nextJ++, x, y, by: p, mult, pin: eff.stun || 0, eff, arm: now + (craft ? 250 : 500), till: now + 90000, ...more };
    h.traps.push(t); h.fx.push(['trap', t.id, r32(x), r32(y)]); return t;
  }
  function room(h, p) { // a Ranger carries three traps, more with Trapper's craft; the oldest gives way
    const mine = h.traps.filter(t => t.by === p && !t.free), cap = 3 + Math.floor(p.tr[8] / 3);
    for (let n = 0; mine.length - n >= cap; n++) { mine[n].gone = 1; h.fx.push(['tx', mine[n].id, 0]); }
    h.traps = h.traps.filter(t => !t.gone);
  }
  function owl(h, p, n, mult, now, more) {
    const bond = p.tr[11], par = p.tr[13];
    const o = { id: h.nextJ++, n, by: p, x: p.x + Math.cos(n * 2.1) * .8, y: p.y + Math.sin(n * 2.1) * .8, mult, till: now + 40000 * (1 + .1 * bond), cdAt: 0, cd: 900 / (1 + .05 * par),
      eff: { tag: 'owl', mend: .5 * bond, ...(par ? { chill: 1 } : null) }, ...more };
    h.owls.push(o); h.fx.push(['rise', r32(o.x), r32(o.y)]); return o;
  }
  const unsummon = (h, p, big) => { for (const o of h.owls) if (o.by === p && !!o.big === big) { o.gone = 1; h.fx.push(['die', r32(o.x), r32(o.y), 9]); } h.owls = h.owls.filter(o => !o.gone); };

  // ---- the trees ----
  // Each skill: n name, lvl (a row's level unless given), mp, cd, passive, aim [reach, missile speed] for aim help, tag (what
  // kind of blow it is, for the always-on skills that strengthen a branch), d(rank, hero level) its words, cast(host, player, angle, rank, now).
  // The order is saved in every hero (tr), so never reorder: change a skill in place.
  const T = [
    { name: 'Oathguard', branches: [
      { n: 'Wrath', d: 'The blade. Hard blows for those who would rather end a fight than outlast it.', skills: [
        { n: 'Judgement', mp: 3, cd: .6, aim: [2.4, 0], tag: 'wrath', d: r => `Sweep every foe in front of you for ${110 + 12 * r}% damage.`,
          cast: (h, p, a, r, now) => h.arc(p, a, 2.4, 1.9, 1.1 + .12 * r, now, { tag: 'wrath' }) },
        { n: 'Hammerfall', mp: 8, cd: 4, tag: 'wrath', d: r => `Strike the ground: ${90 + 15 * r}% damage to everything close, stunned for ${sec(1 + .1 * r)} seconds.`,
          cast: (h, p, a, r, now) => { nova(h, p.x, p.y, 2.6, 0); burst(h, p, p.x, p.y, 2.6, .9 + .15 * r, now, { stun: 1 + .1 * r, tag: 'wrath' }); } },
        { n: 'Sunder', mp: 6, cd: 2.5, aim: [2.6, 0], tag: 'wrath', d: r => `A heavy cleave for ${140 + 16 * r}% damage. Foes it cuts bleed for half as much again over 4 seconds.`,
          cast: (h, p, a, r, now) => h.arc(p, a, 2.6, 1.1, 1.4 + .16 * r, now, { tag: 'wrath', bleed: .5 }) },
        { n: 'Zeal', passive: 1, d: r => `Always on: you swing ${3 * r}% faster, and Wrath skills deal ${4 * r}% more damage.` },
        { n: 'Verdict', mp: 14, cd: 8, aim: [4.2, 0], tag: 'wrath', d: r => `One long, narrow blow for ${340 + 36 * r}% damage. Foes below a third of their life take double.`,
          cast: (h, p, a, r, now) => { nova(h, p.x + Math.cos(a) * 2.4, p.y + Math.sin(a) * 2.4, 1.4, 0); h.arc(p, a, 4.2, .45, 3.4 + .36 * r, now, { tag: 'wrath', exec: 1 }); } }] },
      { n: 'Bulwark', d: 'Staying alive. Life, armour, and ways to make the monsters look at you and not at your friends.', skills: [
        { n: 'Iron vow', lvl: 1, passive: 1, d: r => `Always on: +${6 * r}% life and +${4 * r} armour.` },
        { n: 'Challenge', mp: 5, cd: 10, d: r => `A roar. Monsters within 6 tiles turn on you for ${sec(4 + .3 * r)} seconds, and you take ${10 + 2 * r}% less damage for that long.`,
          cast: (h, p, a, r, now) => { const till = now + (4 + .3 * r) * 1000; nova(h, p.x, p.y, 6, 0); for (const m of h.near(p.x, p.y, 6)) { m.taunt = { p, till }; (m.know || (m.know = new Map())).set(p, now); } p.buf.chal = { till, less: .1 + .02 * r }; glow(h, p, 0); } },
        { n: 'Thornmail', passive: 1, d: (r, lvl) => `Always on: a monster that strikes you takes ${Math.round(r * (2 + (lvl || 1) / 4))} damage. It grows with your level.` },
        { n: 'Stand fast', passive: 1, d: r => `Always on: a ${3 * r}% chance to block a blow completely.` },
        { n: 'Last oath', mp: 15, cd: 60, d: r => `For ${sec(5 + .3 * r)} seconds you cannot fall. When it ends you regain ${10 + 3 * r}% of your life.`,
          cast: (h, p, a, r, now) => { p.buf.oath = { till: now + (5 + .3 * r) * 1000, heal: .1 + .03 * r }; glow(h, p, 1); nova(h, p.x, p.y, 1.6, 3); } }] },
      { n: 'Banner', d: 'The party. Friends who stand near an Oathguard are harder to kill and hit harder.', skills: [
        { n: 'Rallying cry', mp: 6, cd: 12, d: (r, lvl) => `You and friends nearby regain ${sec(1 + .5 * r + .1 * (lvl || 1))} life each second for 8 seconds.`,
          cast: (h, p, a, r, now) => { nova(h, p.x, p.y, 8, 3); for (const q of friends(h, p, 8)) { q.buf.rally = { till: now + 8000, regen: 1 + .5 * r + .1 * p.lvl }; glow(h, q, 0); } } },
        { n: 'Vigil', passive: 1, d: r => `Always on: you and friends within 7 tiles gain ${2 * r} armour and regain ${sec(.2 * r)} life each second.` },
        { n: 'Aegis', mp: 12, cd: 16, d: r => `For 12 seconds you and friends nearby gain ${10 + 5 * r} armour and deal ${10 + 2 * r}% more damage.`,
          cast: (h, p, a, r, now) => { for (const q of h.players.values()) if (!q.dead && dist(q, p) < 8) { q.aegis = { till: now + 12000, dmg: 10 + 2 * r, armor: 10 + 5 * r }; glow(h, q, 0); } } },
        { n: 'Consecrate', mp: 12, cd: 14, tag: 'banner', d: r => `Hallow the ground where you stand for 8 seconds. Foes on it take ${40 + 6 * r}% damage each second and are slowed.`,
          cast: (h, p, a, r, now) => zone(h, p, { x: p.x, y: p.y, r: 3.2, till: now + 8000, every: 1000, mult: .4 + .06 * r, eff: { tag: 'banner', chill: 1.3 }, c: 3, k: 0 }, now) },
        { n: "Martyr's bond", passive: 1, d: r => `Always on: you take ${10 + 3 * r}% of the damage meant for friends within 8 tiles, so they do not.` }] }] },
    { name: 'Mender', free: [5], branches: [
      { n: 'Grace', d: 'Healing. The more of it a Mender learns, the less often anyone has to be raised.', skills: [
        { n: 'Mend', mp: 6, cd: 1.5, d: (r, lvl) => `Heal yourself and friends nearby for about ${mendBase(r, lvl || 1)} life (more with level and energy). Friends who have fallen get back up.`,
          cast: (h, p, a, r, now) => { const n = mendBase(r, p.lvl) * p.c.heal; nova(h, p.x, p.y, 6, 3); for (const q of friends(h, p, 6, true)) { if (q.dead) { h.respawn(q, true); h.all({ t: 'say', k: 0, m: `${p.name} raised ${q.name}` }); } mend(h, p, q, n, now); } } },
        { n: 'Devotion', lvl: 2, passive: 1, d: r => `Always on: +${8 * r}% healing and +${8 * r}% mana recovery.` },
        { n: 'Renewal', mp: 9, cd: 10, d: (r, lvl) => `Friends nearby regain about ${sec(mendBase(r, lvl || 1) * .28)} life each second for 8 seconds.`,
          cast: (h, p, a, r, now) => { nova(h, p.x, p.y, 6, 3); for (const q of friends(h, p, 6)) { q.buf.renew = { till: now + 8000, regen: mendBase(r, p.lvl) * p.c.heal * .28 }; glow(h, q, 1); } } },
        { n: 'Overflow', passive: 1, d: r => `Always on: when you heal a friend who is already full, the rest becomes a ward that soaks up damage, up to ${8 + 2 * r}% of their life.` },
        { n: 'Miracle', mp: 30, cd: 75, d: r => `Every friend within 12 tiles regains ${40 + 6 * r}% of their life, and the fallen get back up.`,
          cast: (h, p, a, r, now) => { nova(h, p.x, p.y, 12, 3); for (const q of friends(h, p, 12, true)) { if (q.dead) { h.respawn(q, true); h.all({ t: 'say', k: 0, m: `${p.name} raised ${q.name}` }); } mend(h, p, q, q.c.life * (.4 + .06 * r), now); glow(h, q, 1); } } }] },
      { n: 'Light', d: 'Attack. A Mender who walks this branch can fight alone, though never as hard as an Arcanist.', skills: [
        { n: 'Daybreak', mp: 5, cd: 1.2, aim: [7.5, 0], tag: 'light', d: r => `Light bursts on the foe you aim at: ${150 + 14 * r}% damage to it and anything beside it.`,
          cast: (h, p, a, r, now) => {
            const v = D.CLASSES[1].skills.findIndex(s => s.n === 'Daybreak'); if (v >= 0 && D.CAST[1][v + 1]) return D.CAST[1][v + 1](h, p, a, r, now); // the game's own Daybreak, when it has one
            const [x, y] = spot(h, p, a, 8.5, 5); nova(h, x, y, 1.3, 0); nova(h, x, y, .7, 0); burst(h, p, x, y, 1.3, 1.5 + .14 * r, now, { tag: 'light' });
          } },
        { n: 'Radiance', mp: 9, cd: 3, tag: 'light', d: r => `A burst of light: ${90 + 12 * r}% damage to foes around you, and a small heal for friends.`,
          cast: (h, p, a, r, now) => { nova(h, p.x, p.y, 3, 3); burst(h, p, p.x, p.y, 3, .9 + .12 * r, now, { tag: 'light' }); const n = mendBase(r, p.lvl) * p.c.heal * .4; for (const q of friends(h, p, 6)) mend(h, p, q, n, now); } },
        { n: 'Brand of dawn', mp: 8, cd: 5, aim: [8.5, 12], tag: 'light', d: r => `A bolt for ${80 + 10 * r}% damage that brands its target for 6 seconds. Everyone deals ${10 + 2 * r}% more damage to it, and each blow heals the attacker for ${sec(1 + .5 * r)} life.`,
          cast: (h, p, a, r) => h.shoot(p, a, 6, 12, 8.5, .8 + .1 * r, { eff: { tag: 'light', mark: { amp: .1 + .02 * r, dur: 6000, heal: 1 + .5 * r } } }) },
        { n: 'Zealous heart', passive: 1, d: r => `Always on: Light skills deal ${6 * r}% more damage, and each foe you kill gives back ${2 + r} mana.` },
        { n: 'Dawnfall', mp: 18, cd: 10, aim: [8.5, 0], tag: 'light', d: (r, lvl) => `After a moment a pillar of light strikes where you aimed: ${300 + 30 * r}% damage and a 1 second stun to foes, and about ${Math.round(mendBase(r, lvl || 1) * .6)} life to friends standing in it.`,
          cast: (h, p, a, r, now) => { const [x, y] = spot(h, p, a, 8.5, 5); zone(h, p, { x, y, r: 2.5, at: now + 900, mult: 3 + .3 * r, eff: { tag: 'light', stun: 1 }, c: 3, k: 6, heal: mendBase(r, p.lvl) * p.c.heal * .6 }, now); } }] },
      { n: 'Covenant', d: 'Protection. Wards and blessings that stop the damage before it needs healing.', skills: [
        { n: 'Blessing', mp: 7, cd: 8, d: (r, lvl) => `You and friends nearby gain a ward for 10 seconds that soaks up about ${Math.round(10 + 4 * r + 1.2 * (lvl || 1))} damage.`,
          cast: (h, p, a, r, now) => { nova(h, p.x, p.y, 6, 3); for (const q of friends(h, p, 6)) { ward(q, (10 + 4 * r + 1.2 * p.lvl) * p.c.heal, 10000, now); glow(h, q, 1); } } },
        { n: 'Clarity', passive: 1, d: r => `Always on: you and friends within 7 tiles recover ${sec(.15 * r)} more mana each second.` },
        { n: 'Sanctuary', mp: 14, cd: 18, d: r => `For 10 seconds friends nearby take 25% less damage and regain ${2 + r} life each second.`,
          cast: (h, p, a, r, now) => { for (const q of h.players.values()) if (!q.dead && dist(q, p) < 8) { q.sanct = { till: now + 10000, regen: 2 + r }; glow(h, q, 1); } } },
        { n: 'Guardian spirit', passive: 1, d: r => `Always on: when you or a friend within 8 tiles would fall, they are healed for ${20 + 4 * r}% of their life instead. It can happen once every ${90 - 4 * r} seconds.` },
        { n: 'Benediction', mp: 16, cd: 40, d: r => `For 10 seconds you and friends nearby deal ${10 + 2 * r}% more damage, and every blow heals the one who struck it for ${sec(1 + .3 * r)} life.`,
          cast: (h, p, a, r, now) => { nova(h, p.x, p.y, 8, 0); for (const q of friends(h, p, 8)) { q.buf.bene = { till: now + 10000, dmg: .1 + .02 * r, leech: 1 + .3 * r }; glow(h, q, 1); } } }] }] },
    { name: 'Arcanist', branches: [
      { n: 'Fire', d: 'The most damage of any branch in the game, and nothing else.', skills: [
        { n: 'Fireball', mp: 5, cd: .6, aim: [9, 10], tag: 'fire', d: r => `A ball of fire that bursts for ${160 + 18 * r}% damage.`,
          cast: (h, p, a, r) => h.shoot(p, a, 2, 10, 9, 1.6 + .18 * r, { aoe: 1.8, eff: { tag: 'fire' } }) },
        { n: 'Overcharge', lvl: 2, passive: 1, d: r => `Always on: +${7 * r}% damage.` },
        { n: 'Cinder field', mp: 10, cd: 6, aim: [8, 0], tag: 'fire', d: r => `Set a patch of ground burning for 6 seconds. Foes standing in it take ${40 + 7 * r}% damage each second.`,
          cast: (h, p, a, r, now) => { const [x, y] = spot(h, p, a, 8, 4.5); zone(h, p, { x, y, r: 1.9, till: now + 6000, every: 750, mult: .3 + .05 * r, eff: { tag: 'fire' }, c: hue(0, 4), k: 1 }, now); } },
        { n: 'Smoulder', passive: 1, d: r => `Always on: your fire leaves foes burning for ${20 + 4 * r}% of each hit over 3 seconds.` },
        { n: 'Starfall', mp: 22, cd: 8, aim: [9, 0], tag: 'fire', d: r => `After a moment a burning rock lands where you aimed for ${380 + 40 * r}% damage, and the ground burns for 4 seconds.`,
          cast: (h, p, a, r, now) => { const [x, y] = spot(h, p, a, 9, 5); zone(h, p, { x, y, r: 2.8, at: now + 1000, mult: 3.8 + .4 * r, eff: { tag: 'fire' }, c: hue(0, 4), k: 5, after: { r: 2.4, ms: 4000, every: 800, mult: .25 + .03 * r, eff: { tag: 'fire' }, c: hue(0, 4), k: 1 } }, now); } }] },
      { n: 'Frost', d: 'Control. Chilled foes crawl, frozen foes stand still, and a shell of ice keeps a thin robe alive.', skills: [
        { n: 'Frost lance', lvl: 1, mp: 4, cd: .7, aim: [9.5, 13], tag: 'frost', d: r => `A shard of ice that passes through every foe in its path for ${110 + 12 * r}% damage and chills them.`,
          cast: (h, p, a, r) => h.shoot(p, a, 5, 13, 9.5, 1.1 + .12 * r, { pierce: 1, eff: { tag: 'frost', chill: 1.5 } }) },
        { n: 'Frost ring', mp: 9, cd: 3, tag: 'frost', d: r => `Ice bursts out around you: ${90 + 12 * r}% damage, and foes crawl for ${sec(2 + .2 * r)} seconds.`,
          cast: (h, p, a, r, now) => { nova(h, p.x, p.y, 3.2, 1); burst(h, p, p.x, p.y, 3.2, .9 + .12 * r, now, { chill: 2 + .2 * r, tag: 'frost' }); } },
        { n: 'Rime ward', mp: 10, cd: 14, d: (r, lvl) => `A shell of ice for 12 seconds that soaks up about ${Math.round(14 + 6 * r + 2 * (lvl || 1))} damage and chills whatever strikes it.`,
          cast: (h, p, a, r, now) => { ward(p, 14 + 6 * r + 2 * p.lvl, 12000, now, 1); glow(h, p, 1); nova(h, p.x, p.y, 1.4, 1); } },
        { n: 'Shatter', passive: 1, d: r => `Always on: +${5 * r}% damage to chilled or stunned foes, and your chills last ${10 * r}% longer.` },
        { n: 'Whiteout', mp: 20, cd: 18, aim: [9, 0], tag: 'frost', d: r => `A blizzard over an area for 8 seconds: ${75 + 10 * r}% damage each second, foes are chilled, and now and then one freezes solid.`,
          cast: (h, p, a, r, now) => { const [x, y] = spot(h, p, a, 9, 5); zone(h, p, { x, y, r: 3.2, till: now + 8000, every: 600, mult: .45 + .06 * r, eff: { tag: 'frost', chill: 1.5, freeze: .15 }, c: 1, k: 2 }, now); } }] },
      { n: 'Storm', d: 'Speed. Lightning strikes many foes at once and keeps the mana coming.', skills: [
        { n: 'Static', lvl: 1, passive: 1, d: r => `Always on: +${2 * r}% critical strike, and each critical strike gives back ${sec(1 + .3 * r)} mana.` },
        { n: 'Blink', mp: 8, cd: 6, move: 1, tag: 'storm', d: r => `Vanish and reappear ${sec(4 + .3 * r)} tiles away, the way you are walking. A shock where you stood deals ${60 + 10 * r}% damage.`,
          cast: (h, p, a, r, now) => {
            const ox = p.x, oy = p.y; let x = ox, y = oy;
            for (let k = .25; k <= 4 + .3 * r; k += .25) { const nx = ox + Math.cos(a) * k, ny = oy + Math.sin(a) * k; if (D.solidAt(h.w, Math.floor(nx), Math.floor(ny))) break; x = nx; y = ny; }
            nova(h, ox, oy, 2.2, hue(1, 7)); burst(h, p, ox, oy, 2.2, .6 + .1 * r, now, { tag: 'storm' });
            p.x = x; p.y = y; p.tp = 1; p.send({ t: 'go', x, y }); h.fx.push(['bolt', [r32(ox), r32(oy), r32(x), r32(y)]]);
          } },
        { n: 'Stormlash', mp: 11, cd: 1.2, aim: [9, 0], tag: 'storm', d: r => `Lightning that leaps between ${3 + Math.floor(r / 2)} foes for ${140 + 15 * r}% damage each.`,
          cast: (h, p, a, r, now) => h.chain(p, a, 1.4 + .15 * r, 3 + Math.floor(r / 2), now) },
        { n: 'Conduit', passive: 1, d: r => `Always on: +${4 * r}% mana and +${6 * r}% mana recovery.` },
        { n: 'Tempest', mp: 26, cd: 25, tag: 'storm', d: r => `For 8 seconds lightning strikes a foe within 7 tiles three times a second for ${140 + 15 * r}% damage.`,
          cast: (h, p, a, r, now) => { p.buf.temp = { till: now + 8000, next: now, mult: 1.4 + .15 * r }; glow(h, p, 1); } }] }] },
    { name: 'Ranger', branches: [
      { n: 'Marksman', d: 'The bow. Long shots, marked targets and arrows by the dozen.', skills: [
        { n: 'Volley', mp: 4, cd: .6, aim: [9, 13], tag: 'bow', d: r => `Loose ${3 + Math.floor(r / 4)} arrows in a fan, each for ${70 + 6 * r}% damage.`,
          cast: (h, p, a, r) => { const n = 3 + Math.floor(r / 4); for (let i = 0; i < n; i++) h.shoot(p, a + (i - (n - 1) / 2) * .13, 0, 13, 9, .7 + .06 * r, { eff: { tag: 'bow' } }); } },
        { n: 'Keen eye', lvl: 2, passive: 1, d: r => `Always on: +${3 * r}% critical strike and +${4 * r}% damage.` },
        { n: 'Longshot', mp: 6, cd: 1.5, aim: [13, 16], tag: 'bow', d: r => `One arrow that flies far and passes through every foe in its path for ${170 + 18 * r}% damage.`,
          cast: (h, p, a, r) => h.shoot(p, a, 0, 16, 13, 1.7 + .18 * r, { pierce: 1, eff: { tag: 'bow' } }) },
        { n: "Hunter's mark", mp: 6, cd: 6, aim: [10, 15], tag: 'bow', d: r => `An arrow for ${80 + 8 * r}% damage that marks its target for 8 seconds. Everyone deals ${15 + 3 * r}% more damage to it.`,
          cast: (h, p, a, r) => h.shoot(p, a, 0, 15, 10, .8 + .08 * r, { eff: { tag: 'bow', mark: { amp: .15 + .03 * r, dur: 8000 } } }) },
        { n: 'Blackfeather storm', mp: 18, cd: 14, aim: [9, 0], tag: 'bow', d: r => `Arrows rain on an area for 5 seconds: ${140 + 18 * r}% damage each second to every foe under them.`,
          cast: (h, p, a, r, now) => { const [x, y] = spot(h, p, a, 9, 5); zone(h, p, { x, y, r: 3, till: now + 5000, every: 500, mult: .7 + .09 * r, eff: { tag: 'bow' }, c: hue(3, 6), k: 4 }, now); } }] },
      { n: 'Trapper', d: 'The ground. A Trapper wins the fight before it starts, then leads the monsters across it.', skills: [
        { n: 'Caltrops', lvl: 1, mp: 5, cd: 8, tag: 'trap', d: r => `Scatter spikes where you stand for 7 seconds. Foes crossing them are slowed and take ${21 + 4 * r}% damage each second.`,
          cast: (h, p, a, r, now) => zone(h, p, { x: p.x, y: p.y, r: 2.2, till: now + 7000, every: 700, mult: .15 + .03 * r, eff: { tag: 'trap', chill: 1.2 }, c: hue(3, 6), k: 3 }, now) },
        { n: 'Snare trap', mp: 7, cd: 2.5, tag: 'trap', d: r => `Set a trap ahead of you. The first monster to step on it takes ${150 + 18 * r}% damage with its pack and is pinned for ${sec(2 + .2 * r)} seconds.`,
          cast: (h, p, a, r, now) => { room(h, p); snare(h, p, p.x + Math.cos(a) * 1.6, p.y + Math.sin(a) * 1.6, 1.5 + .18 * r, { stun: (2 + .2 * r) * (1 + .06 * p.tr[8]), tag: 'trap' }, now); } },
        { n: 'Fire pot', mp: 9, cd: 4, tag: 'trap', d: r => `A trap that bursts into flame: ${200 + 22 * r}% damage to everything near it, which then burns for half as much again over 4 seconds.`,
          cast: (h, p, a, r, now) => { room(h, p); snare(h, p, p.x + Math.cos(a) * 1.6, p.y + Math.sin(a) * 1.6, 2 + .22 * r, { tag: 'trap', burn: .5 }, now, { r: 2.6 }); } },
        { n: "Trapper's craft", passive: 1, d: r => `Always on: traps deal ${6 * r}% more damage, pin ${6 * r}% longer and arm twice as fast. You can keep ${3 + Math.floor(r / 3)} set at once.` },
        { n: 'Killing ground', mp: 16, cd: 20, tag: 'trap', d: r => `Lay a ring of 5 snares around you at once. Each deals ${130 + 15 * r}% damage and pins for ${sec(2 + .15 * r)} seconds. They last 30 seconds.`,
          cast: (h, p, a, r, now) => { for (const t of h.traps) if (t.by === p && t.free) { t.gone = 1; h.fx.push(['tx', t.id, 0]); } h.traps = h.traps.filter(t => !t.gone);
            for (let n = 0; n < 5; n++) snare(h, p, p.x + Math.cos(a + n * 1.2566) * 2.3, p.y + Math.sin(a + n * 1.2566) * 2.3, 1.3 + .15 * r, { stun: (2 + .15 * r) * (1 + .06 * p.tr[8]), tag: 'trap' }, now, { free: 1, till: now + 30000 }); } }] },
      { n: 'Boneyard', d: 'The owls. What a Ranger buries does not stay buried, and it comes back with wings.', skills: [
        { n: 'Bone arrow', lvl: 1, mp: 4, cd: .8, aim: [9, 13], tag: 'bone', d: r => `An arrow of bone for ${120 + 12 * r}% damage. A foe it kills bursts, dealing ${60 + 8 * r}% damage to the foes around it.`,
          cast: (h, p, a, r) => h.shoot(p, a, 4, 13, 9, 1.2 + .12 * r, { eff: { tag: 'bone', burst: .6 + .08 * r } }) },
        { n: 'Grave bond', passive: 1, d: r => `Always on: your owls deal ${8 * r}% more damage and stay ${10 * r}% longer, and each of their strikes heals you for ${sec(.5 * r)} life.` },
        { n: 'Bone owls', mp: 14, cd: 20, d: r => { const n = 1 + Math.floor((r + 1) / 3); return `Raise ${n} skeleton owl${n > 1 ? 's' : ''} from the dead. ${n > 1 ? 'They hunt' : 'It hunts'} beside you for 40 seconds, striking for ${35 + 5 * r}% damage.`; },
          cast: (h, p, a, r, now) => { unsummon(h, p, false); for (let n = 0; n < 1 + Math.floor((r + 1) / 3); n++) owl(h, p, n, .35 + .05 * r, now); } },
        { n: 'Parliament', passive: 1, d: r => `Always on: your owls strike ${5 * r}% faster and chill what they hit.` },
        { n: 'The Old Owl', mp: 20, cd: 45, d: r => `Raise one great skeleton owl for 30 seconds. It strikes for ${120 + 15 * r}% damage and stuns what it hits for 1 second.`,
          cast: (h, p, a, r, now) => { unsummon(h, p, true); const bond = p.tr[11], par = p.tr[13]; owl(h, p, 7, 1.2 + .15 * r, now, { big: 1, till: now + 30000 * (1 + .1 * bond), cd: 1400 / (1 + .05 * par), eff: { tag: 'owl', mend: .5 * bond, stun: 1, ...(par ? { chill: 1 } : null) } }); } }] }] }
  ];
  // the form the screens read: TREES[class] = { branches: [{ n, d }], skills: [15] }
  const TREES = T.map(c => {
    const skills = [];
    c.branches.forEach((b, br) => b.skills.forEach((s, row) => skills.push({ i: br * 5 + row, br, row, lvl: s.lvl || ROWS[row], req: row ? br * 5 + row - 1 : -1, mp: 0, cd: 0, passive: 0, ...s })));
    return { name: c.name, branches: c.branches.map(b => ({ n: b.n, d: b.d })), skills, free: c.free || [] };
  });

  // ---- rules ----
  const rank = (ch, i) => ch.tr ? ch.tr[i] | 0 : 0;
  const owed = (cls, lvl) => lvl - 1 + 1 + TREES[cls].free.length; // every point a hero of this level has had: one a level, the first skill, and any gift
  const spent = tr => tr.reduce((a, v) => a + v, 0);
  // '' when the hero can put a point into skill i now, or the reason why not. ch needs cls, lvl, tr, spts.
  function why(ch, i) {
    const t = TREES[ch.cls], s = t && Number.isInteger(i) ? t.skills[i] : null; if (!s || !ch.tr) return 'No such skill.';
    if (ch.tr[i] >= MAX) return `${s.n} is as strong as it gets.`;
    if (ch.lvl < s.lvl) return `${s.n} opens at level ${s.lvl}.`;
    if (!ch.tr[i] && s.req >= 0 && !ch.tr[s.req]) return `Learn ${t.skills[s.req].n} first.`;
    if (ch.spts < 1) return 'You have no skill points to spend.';
    return '';
  }
  const cost = ch => ch.rs ? RESET * ch.lvl : 0; // coins to start over; the first time is free
  const sync = p => LEG[p.cls].forEach((i, at) => { if (i >= 0) p.sk[at] = p.tr[i]; }); // the four first skills, as older files read them
  const active = (cls, i) => Number.isInteger(i) && i >= 0 && i < N && !TREES[cls].skills[i].passive;
  const firstBar = cls => { const b = LEG[cls].slice(0, 3).filter(i => active(cls, i)); while (b.length < BAR) b.push(-1); return b.slice(0, BAR); };
  // Called from Host.join with the saved character (or null). A hero saved before the trees keeps the ranks of its four
  // first skills in the same skills, and any point that was lost on the way comes back unspent.
  function load(p, s) {
    const t = TREES[p.cls], has = s && Array.isArray(s.tr) && s.tr.length === N;
    const tr = has ? s.tr.map(v => D.clamp(v | 0, 0, MAX)) : new Array(N).fill(0);
    LEG[p.cls].forEach((i, at) => { if (i >= 0 && (!has || p.sk[at] > tr[i])) tr[i] = D.clamp(p.sk[at] | 0, 0, MAX); }); // an older file may have added to a first skill since
    for (const i of t.free) if (!tr[i]) tr[i] = 1;
    p.tr = tr; p.rs = s ? Math.max(0, s.rs | 0) : 0;
    const short = owed(p.cls, p.lvl) - spent(tr) - p.spts; if (short > 0) p.spts += short;
    const bar = s && Array.isArray(s.bar) && s.bar.length === BAR ? s.bar.map(v => active(p.cls, v) ? v : -1) : firstBar(p.cls);
    p.bar = bar.map((v, n) => v >= 0 && bar.indexOf(v) < n ? -1 : v);
    p.cdAt = {}; p.buf = {}; p.ward = null; p.aura = null; sync(p);
  }
  const keep = p => ({ tr: p.tr.slice(), bar: p.bar.slice(), rs: p.rs });
  // the always-on skills that change a hero's numbers (the four first ones are still worked out in game.js from sk)
  function calc(ch, c) {
    const t = ch.tr; if (!t || t.length !== N) return c;
    if (ch.cls === 0) { if (t[3]) c.atk /= 1 + .03 * t[3]; if (t[7]) c.thorns += Math.round(t[7] * (2 + ch.lvl / 4)); c.block = 3 * t[8]; }
    else if (ch.cls === 2) { if (t[10]) c.crit = Math.min(60, c.crit + 2 * t[10]); if (t[13]) { c.mana = Math.round(c.mana * (1 + .04 * t[13])); c.mreg *= 1 + .06 * t[13]; } }
    return c;
  }

  // ---- hooks in the fight (game.js calls these for players who have a tree) ----
  const tagOf = (h, p, eff) => eff && eff.tag || (h._cast && h._cast.p === p ? h._cast.tag : '');
  function out(h, p, m, now, eff) { // how much harder this blow lands
    const t = p.tr, tag = tagOf(h, p, eff); let k = 1;
    if (p.cls === 0) { if (tag === 'wrath') k *= 1 + .04 * t[3]; }
    else if (p.cls === 1) { if (tag === 'light') k *= 1 + .06 * t[8]; }
    else if (p.cls === 2) { if (t[8] && (now < m.chill || now < m.stun)) k *= 1 + .05 * t[8]; }
    else if (tag === 'trap') k *= 1 + .06 * t[8]; else if (tag === 'owl') k *= 1 + .08 * t[11];
    if (m.mark && now < m.mark.till) k *= 1 + m.mark.amp;
    const b = p.buf && p.buf.bene; if (b && now < b.till) k *= 1 + b.dmg;
    if (eff && eff.exec && m.hp < m.max / 3) k *= 2;
    return k;
  }
  function struck(h, p, m, d, crit, now, eff) { // what a blow leaves behind
    const t = p.tr, tag = tagOf(h, p, eff), big = boss(m), heal = n => { if (!p.dead && n > 0) p.hp = Math.min(p.c.life, p.hp + n); };
    if (eff) {
      if (eff.bleed) dot(m, p, d * eff.bleed, 4000, now, 1);
      if (eff.burn) dot(m, p, d * eff.burn, 4000, now);
      if (eff.mark) m.mark = { till: now + eff.mark.dur, amp: eff.mark.amp, heal: eff.mark.heal || 0 };
      if (eff.freeze && !big && Math.random() < eff.freeze) m.stun = Math.max(m.stun, now + 1000);
      if (eff.mend) heal(eff.mend);
      if (eff.chill && p.cls === 2 && t[8] && !big) m.chill = now + eff.chill * 1000 * (1 + .1 * t[8]);
    }
    if (p.cls === 2) { if (tag === 'fire' && t[3]) dot(m, p, d * (.2 + .04 * t[3]), 3000, now); if (crit && t[10]) p.mp = Math.min(p.c.mana, p.mp + 1 + .3 * t[10]); }
    if (m.mark && now < m.mark.till && m.mark.heal) heal(m.mark.heal);
    const b = p.buf && p.buf.bene; if (b && now < b.till) heal(b.leech);
    if (m.hp <= 0) {
      if (p.cls === 1 && t[8]) p.mp = Math.min(p.c.mana, p.mp + 2 + t[8]);
      if (eff && eff.burst) { nova(h, m.x, m.y, 2, hue(3, 5)); for (const q of h.near(m.x, m.y, 2)) if (q !== m && q.hp > 0) hit(h, p, q, eff.burst, now, { tag: 'bone' }); }
    }
  }
  function taken(h, p, n, now, m) { // a monster's blow, after armour: what is left for the hero to take
    if (p.c.block && Math.random() * 100 < p.c.block) { glow(h, p, 0); return 0; }
    const b = p.buf || {};
    if (b.chal && now < b.chal.till) n *= 1 - b.chal.less;
    if (p.aura && p.aura.armor) { const arm = p.c.armor + (p.aegis && now < p.aegis.till ? p.aegis.armor : 0); n *= (60 + arm) / (60 + arm + p.aura.armor); }
    if (!h._bond) for (const q of h.players.values()) { // an Oathguard's bond takes a share
      if (q === p || q.dead || q.cls !== 0 || !q.tr || !q.tr[14] || q.k === p.duel || dist(q, p) > 8) continue;
      const part = n * (.1 + .03 * q.tr[14]); n -= part; h._bond = 1; try { h.hurt(q, part, now, null); } finally { h._bond = 0; } break;
    }
    if (p.ward && now < p.ward.till) {
      const s = Math.min(n, p.ward.amt); p.ward.amt -= s; n -= s;
      if (p.ward.chill && m && !m.gone && !boss(m)) m.chill = Math.max(m.chill || 0, now + 2000);
      if (p.ward.amt <= 0) p.ward = null;
      if (n < .5) { glow(h, p, 1); return 0; }
    }
    return n;
  }
  function falls(h, p, now) { // the hero's life has run out: true if something keeps them standing
    const o = p.buf && p.buf.oath; if (o && now < o.till) { p.hp = 1; return true; }
    for (const q of h.players.values()) {
      if (q.cls !== 1 || !q.tr || !q.tr[13] || (q.dead && q !== p) || q.k === p.duel || dist(q, p) > 8 || now < (q.spiritAt || 0)) continue;
      const r = q.tr[13]; q.spiritAt = now + (90 - 4 * r) * 1000; p.hp = 0; h.heal(p, p.c.life * (.2 + .04 * r)); glow(h, p, 1);
      h.all({ t: 'say', k: 0, m: q === p ? `A guardian spirit keeps ${p.name} standing` : `${q.name}'s guardian spirit keeps ${p.name} standing` }); return true;
    }
    return false;
  }
  // three more bits for a monster's flags in the snapshot, for the art: 64 burning, 128 bleeding, 256 marked
  const flags = (m, now) => (m.dots ? (m.dots.some(t => !t.bleed) ? 64 : 0) | (m.dots.some(t => t.bleed) ? 128 : 0) : 0) | (m.mark && now < m.mark.till ? 256 : 0);
  const taunted = (m, now, ps) => { const t = m.taunt; if (!t || now >= t.till || t.p.dead || !ps.includes(t.p)) { m.taunt = null; return null; } return t.p; };
  function tick(h, dt, now, ps) {
    if (now >= (h.auraAt || 0)) { // who stands near an Oathguard's Vigil or a Mender's Clarity, worked out twice a second
      h.auraAt = now + 500;
      for (const p of ps) {
        let armor = 0, regen = 0, mreg = 0;
        for (const q of ps) { if (q.dead || !q.tr || !q.tr[11] || q.k === p.duel || q.cls > 1 || dist(q, p) > 7) continue; if (q.cls === 0) { armor = Math.max(armor, 2 * q.tr[11]); regen = Math.max(regen, .2 * q.tr[11]); } else mreg = Math.max(mreg, .15 * q.tr[11]); }
        p.aura = armor || regen || mreg ? { armor, regen, mreg } : null;
      }
    }
    for (const p of ps) {
      const b = p.buf; if (!b) continue;
      if (p.dead) { for (const k in b) delete b[k]; p.ward = null; continue; }
      let regen = p.aura ? p.aura.regen : 0;
      for (const k of ['rally', 'renew']) if (b[k]) { if (now < b[k].till) regen += b[k].regen; else delete b[k]; }
      if (regen) p.hp = Math.min(p.c.life, p.hp + regen * dt);
      if (p.aura && p.aura.mreg) p.mp = Math.min(p.c.mana, p.mp + p.aura.mreg * dt);
      if (b.oath && now >= b.oath.till) { h.heal(p, p.c.life * b.oath.heal); delete b.oath; }
      if (b.chal && now >= b.chal.till) delete b.chal;
      if (b.bene && now >= b.bene.till) delete b.bene;
      if (p.ward && now >= p.ward.till) p.ward = null;
      const s = b.temp;
      if (s) {
        if (now >= s.till) delete b.temp;
        else if (now >= s.next) {
          s.next = now + 333; const near = h.mobs.filter(m => !m.gone && dist(m, p) < 7 && D.sight(h.w, p.x, p.y, m.x, m.y));
          if (near.length) { const m = near[D.rnd(near.length)]; h.fx.push(['bolt', [r32(p.x), r32(p.y), r32(m.x), r32(m.y)]]); hit(h, p, m, s.mult, now, { tag: 'storm' }); }
        }
      }
    }
    if (h.zones && h.zones.length) {
      for (const z of h.zones) {
        const p = z.by;
        const art = newArt();
        if (h.players.get(p.key) !== p) { z.gone = 1; if (art) h.fx.push(['zx', z.id]); }
        else if (z.at) {
          if (now < z.at) continue;
          z.gone = 1; if (!art) nova(h, z.x, z.y, z.r, z.c); burst(h, p, z.x, z.y, z.r, z.mult, now, z.eff);
          if (z.heal) for (const q of h.players.values()) if (!q.dead && q.k !== p.duel && Math.hypot(q.x - z.x, q.y - z.y) < z.r) mend(h, p, q, z.heal, now);
          if (z.after) zone(h, p, { x: z.x, y: z.y, r: z.after.r, till: now + z.after.ms, every: z.after.every, mult: z.after.mult, eff: z.after.eff, c: z.after.c, k: z.after.k, next: now + z.after.every }, now);
        } else if (now >= z.till) z.gone = 1;
        else if (now >= z.next) { z.next = now + z.every; if (!art) nova(h, z.x, z.y, z.r, z.c); burst(h, p, z.x, z.y, z.r, z.mult, now, z.eff); }
        if (z.gone && z.at && !art) h.fx.push(['tx', z.id, 0]);
      }
      h.zones = h.zones.filter(z => !z.gone);
    }
    for (const m of h.mobs) {
      if (!m.dots || m.gone) continue;
      for (const t of m.dots) if (now >= t.next && !m.gone) { t.next += 500; raw(h, t.by, m, t.bite, now); }
      m.dots = m.dots.filter(t => now < t.till); if (!m.dots.length) m.dots = null;
    }
  }

  // ---- what a player can ask for ----
  function learn(h, p, i) {
    const no = why(p, i); if (no) return p.send({ t: 'msg', m: no });
    p.spts--; p.tr[i]++; sync(p);
    if (p.tr[i] === 1 && active(p.cls, i) && !p.bar.includes(i)) { const free = p.bar.indexOf(-1); if (free >= 0) p.bar[free] = i; } // a new skill takes an empty button
    h.recalc(p); h.char(p);
  }
  const ops = {
    learn(h, p, { i }) { if (p.tr) learn(h, p, i); },
    skill(h, p, { i }) { if (p.tr && Number.isInteger(i) && LEG[p.cls][i] >= 0) learn(h, p, LEG[p.cls][i]); }, // the old request, by place among the four first skills
    bar(h, p, { s, i }) { // put skill i on button s; -1 empties it
      if (!p.tr || !Number.isInteger(s) || s < 0 || s >= BAR) return;
      if (i !== -1 && !(active(p.cls, i) && p.tr[i] > 0)) return p.send({ t: 'msg', m: 'Learn that skill before you put it on a button.' });
      const was = p.bar.indexOf(i); if (i >= 0 && was >= 0 && was !== s) p.bar[was] = p.bar[s];
      p.bar[s] = i; h.char(p);
    },
    unlearn(h, p) { // every point back, to spend again
      if (!p.tr) return; const c = cost(p), coin = D.I.coin;
      if (c && coin) { if (D.countOf(p.inv, coin) < c) return p.send({ t: 'msg', m: `Starting over costs ${c} coins.` }); D.takeFrom(p.inv, coin, c); h.inv(p); }
      const t = TREES[p.cls]; p.tr.fill(0); for (const i of t.free) p.tr[i] = 1;
      p.spts = owed(p.cls, p.lvl) - spent(p.tr); p.rs++; p.bar = firstBar(p.cls).map(i => i >= 0 && p.tr[i] ? i : -1); sync(p);
      for (const k in p.buf) delete p.buf[k];
      h.recalc(p); h.char(p); p.send({ t: 'msg', m: 'Every skill point is yours to spend again.' });
    }
  };
  function atk(h, p, m, plain) { // a skill button: s is 1 to 4, and the skill is whatever the player put on that button
    const s = m.s | 0; if (!s || !p.tr) return plain(h, p, m);
    if (s < 0 || s > BAR) return;
    const now = performance.now(), i = p.bar[s - 1], sk = TREES[p.cls].skills[i]; let a = Number.isFinite(m.a) ? m.a : p.a;
    if (!sk || sk.passive || !p.tr[i] || now < (p.cdAt[i] || 0) - 90 || now < p.gcd - 90) return;
    if (p.mp < sk.mp) return p.send({ t: 'msg', m: 'Not enough mana.' });
    p.mp -= sk.mp; p.cdAt[i] = now + sk.cd * 1000; p.gcd = now + 250; p.nextAtk = Math.max(p.nextAtk, now + 250);
    if (sk.aim) a = h.assist(p, a, sk.aim[0], sk.aim[1]);
    p.a = a; h.fx.push(['sw', p.k, Math.round(a * 100), s]);
    const was = h._cast; h._cast = { p, tag: sk.tag || '' };
    try { sk.cast(h, p, a, p.tr[i], now); } finally { h._cast = was; }
  }
  function init(deps) {
    D = deps;
    D.CLASSES.forEach((c, cls) => { c.tree = TREES[cls]; LEG[cls] = c.skills.map(s => TREES[cls].skills.findIndex(t => t.n === s.n)); });
    const plain = D.OPS.atk; D.OPS.atk = (h, p, m) => atk(h, p, m, plain);
    Object.assign(D.OPS, ops);
  }

  // ---- pictures for the screens: the art's own when it has one, else a plain badge in the branch's colour ----
  const BADGE = [['#c9443a', '#8f949c', '#d9b24a'], ['#8fd694', '#ffd76a', '#9fd8ff'], ['#f0762b', '#7fd8ff', '#b79cff'], ['#b9bec6', '#a9793d', '#d8d0bc']], urls = {};
  function icon(cls, i) {
    const key = cls + '_' + i; if (urls[key]) return urls[key];
    const s = TREES[cls] && TREES[cls].skills[i]; if (!s || typeof document === 'undefined') return '';
    if (typeof treeURL === 'function') { const u = treeURL(cls, i); if (u) return urls[key] = u; }
    const at = LEG[cls].indexOf(i); if (at >= 0 && typeof skillURL === 'function') return urls[key] = skillURL(cls, at);
    const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), col = BADGE[cls][s.br];
    g.fillStyle = '#17141a'; g.fillRect(0, 0, 96, 96);
    const sh = g.createRadialGradient(48, 40, 6, 48, 48, 52); sh.addColorStop(0, col + '55'); sh.addColorStop(1, '#17141a00'); g.fillStyle = sh; g.fillRect(0, 0, 96, 96);
    g.strokeStyle = col; g.lineWidth = 5; g.beginPath(); if (s.passive) g.arc(48, 48, 34, 0, 7); else { g.moveTo(48, 10); g.lineTo(86, 48); g.lineTo(48, 86); g.lineTo(10, 48); g.closePath(); } g.stroke();
    g.fillStyle = col; g.font = '700 34px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(s.n.replace(/^The /, '').split(/[\s']+/).filter(w => /^[A-Z]/.test(w) || w.length > 2).slice(0, 2).map(w => w[0].toUpperCase()).join(''), 48, 51);
    return urls[key] = `url(${c.toDataURL()})`;
  }

  return { TREES, ROWS, MAX, BAR, RESET, LEG, init, load, keep, calc, why, cost, rank, owed, icon, out, struck, taken, falls, taunted, flags, tick };
})();
if (typeof module !== 'undefined') module.exports = Skills;
