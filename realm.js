'use strict';
// MattBox dungeons, part 2 of 2: the host's side. Only the device that runs the world needs this file.
//
//   const { DungeonHost } = makeDungeonHost({ Host, OPS, MOBS, UNIQ, ITEMS, I, O, W, N, CLASSES, LIVE }, Dungeon);
//   host = new DungeonHost(save);          // in place of new Host(save)
//
// How it works: every dungeon floor is a small Host of its own (a Realm). It has its own map, monsters, missiles, traps and
// loot, and it runs the very same fighting code as the open land, because it inherits it. A player is in exactly one place
// at a time: the open land (host.players) or one realm (realm.players). host.everyone holds them all.
function makeDungeonHost(game, DGN) {
  const { Host, OPS, MOBS, UNIQ, ITEMS, I, O, CLASSES, weaponLevel } = game; let { W, N } = game; if (game.SIZERS) game.SIZERS.push((w, h, n) => { W = w; N = n; }); // the size of the world that is open
  const { DO, DUNGEONS, KIND } = DGN;
  const r32 = v => Math.round(v * 32), rnd = n => Math.floor(Math.random() * n), at = (x, y) => y * W + x;
  const MINEABLE = new Set([O.ROCK, O.COAL, O.COPPER, O.GLIM]);
  const knows = (m, p) => !!(m.know && m.know.has(p)); // is this monster hunting this player? See Host.mobTick in game.js.
  const alive = kind => !!(MOBS[kind] && (MOBS[kind].dg || !game.LIVE || game.LIVE.includes(kind)));
  // The numbers the fight simulation was used to settle. See PLUGIN.md for what each run showed.
  const TUNE = {
    wake: 10,              // a room's monsters rise when a living player comes this close to it
    emptyReset: 900000,    // an unfinished dungeon forgets its progress after standing empty this long (ms): time enough to restock in town
    fontRefill: 45000,     // a font heals everyone beside it, then stands dry this long (ms)
    clearedReset: 20000,   // a cleared one closes behind the last player after this long, then comes back with a new layout
    eliteChance: [.1, .03],// chance that a pack has a named leader: base, and more per floor down
    lootBoost: [1.25, .15, .2], // better loot: base, per floor down, per dungeon
    relicChance: .15,      // a boss relic on kills after a character's first (the first kill always gives one)
    bossHeal: [.005, 20000], // a boss left alone mends this share of its life each second, once its chamber has stood empty this long (ms)
    perPlayer: [.75, 1],   // extra life for each extra player near when a monster rises: ordinary monsters, bosses (the open land uses .5)
    mobCap: 70,            // no more than this many monsters awake on one floor
    // Dungeon monsters against the same monster in the open land: life, damage, and extra damage per monster level past 4.
    // Characters outgrow the open land's monsters as they level, so the damage has to climb with depth to stay a threat.
    tough: [2, 1.5, .04],
    bossTough: [5, 1.9, 0] // and the same for the three bosses
  };

  class Realm extends Host {
    constructor(top, d, k) {
      super({ code: top.code, name: top.name, seed: top.w.seed, t: top.t, _w: top.w });
      const st = top.dg[d];
      Object.assign(this, { top, d, k, D: DUNGEONS[d], st, changes: new Map(), blasts: [], exits: new Set(), fonts: new Map(), boss: null, bossDead: false });
      this.f = DGN.makeFloor(top.w.seed, d, k, st.epoch); this.w = DGN.floorWorld(this.f, top.w.seed);
      this.lamps = new Set(); for (let i = 0; i < N; i++) if (this.w.o[i] === O.LANTERN) this.lamps.add(i);
      this.rooms = this.f.rooms.map(r => ({ ...r, awake: r.kind === 'entry' }));
      for (const i of this.f.coffers) if (st.opened.has(k + ':' + i)) this.set(i, 0); // opened earlier in this layout's life
    }
    get dirty() { return false; }
    set dirty(v) { if (v && this.top) this.top.dirty = true; }
    // ---- coming and going ----
    enter(p, side) {
      const [x, y] = side === 'down' && this.f.downAt ? this.f.downAt : this.f.entry;
      this.players.set(p.key, p); p.realm = this; p.open = -1; p.x = x + .5 + (this.players.size % 3 - 1) * .5; p.y = y + .5; p.tp = 1;
      p.send({ t: 'realm', d: this.d, k: this.k, e: this.st.epoch, ch: [...this.changes].map(([i, [g, o]]) => [i, g, o]) });
      this.greet(p);
    }
    greet(p) { // what a newcomer needs to see: loot on the ground, traps, and blasts about to go off
      const dr = [...this.drops.values()].filter(q => !q.own || q.own === p.k).map(q => [q.id, r32(q.x), r32(q.y), q.s, 0]);
      for (let n = 0; n < dr.length; n += 6) p.send({ t: 'dr', l: dr.slice(n, n + 6) });
      const tr = [...this.traps, ...this.blasts].map(q => ['trap', q.id, r32(q.x), r32(q.y)]);
      if (tr.length) p.send({ t: 'fx', l: tr });
      p.send({ t: 'go', x: p.x, y: p.y });
    }
    exit(p) { // their traps and owls do not come with them
      this.players.delete(p.key); p.realm = null; p.open = -1;
      for (const t of this.traps) if (t.by === p) { t.gone = 1; this.fx.push(['tx', t.id, 0]); }
      for (const o of this.owls) if (o.by === p) { o.gone = 1; this.fx.push(['die', r32(o.x), r32(o.y), 9]); }
      this.traps = this.traps.filter(t => !t.gone); this.owls = this.owls.filter(o => !o.gone);
    }
    set(i, o, g) { super.set(i, o, g); this.changes.set(i, [this.w.g[i], this.w.o[i]]); }
    all(m, but) { if (m && m.t === 'say') this.top.all(m, but); else super.all(m, but); } // talk carries everywhere
    who() { this.top.who(); }
    away(x, y) { let n = 99; for (const p of this.players.values()) if (!p.dead) n = Math.min(n, Math.hypot(p.x - x, p.y - y)); return n; }
    snapshot(cap) { const s = super.snapshot(); if (cap && s.m.length > cap) s.m.length = cap; return s; }

    // ---- what players may do down here ----
    op(key, m) {
      const p = this.players.get(key);
      if (!p || p.dead || !m || typeof m !== 'object' || !Object.hasOwn(OPS, m.t)) return;
      if (m.t === 'place') return p.send({ t: 'msg', m: 'Nothing can be built down here.' });
      if (m.t === 'hit') { const o = this.reach(p, m.i) ? this.w.o[m.i] : 0; if (!MINEABLE.has(o)) { if (o) p.send({ t: 'msg', m: 'That will not break.' }); return; } }
      if (m.t === 'use') return this.use(p, m.i);
      OPS[m.t](this, p, m);
    }
    use(p, i) {
      if (!this.reach(p, i)) return;
      const o = this.w.o[i], x = i % W, y = Math.floor(i / W), top = this.top;
      if (o === DO.DOWN) top.move(p, this.d, this.k + 1, 'up');
      else if (o === DO.UP) { if (this.k > 1 && !this.exits.has(i)) top.move(p, this.d, this.k - 1, 'down'); else top.surface(p); }
      else if (o === O.COFFER) {
        this.set(i, 0); this.st.opened.add(this.k + ':' + i);
        this.loot({ x: x + .5, y: y + .5 }, () => 3, this.f.lvl + 1, 2.5, 1); p.send({ t: 'flag', f: 'coffer' });
        top.dungeonEvent('coffer', { d: this.d, k: this.k, player: p });
      } else if (o === DO.FONT) {
        const t = performance.now();
        if (t < (this.fonts.get(i) || 0)) return p.send({ t: 'msg', m: 'The font is dry. It fills again slowly.' });
        this.fonts.set(i, t + TUNE.fontRefill); this.fx.push(['nova', r32(x + .5), r32(y + .5), 60, 3]);
        for (const q of this.players.values()) if (Math.hypot(q.x - x - .5, q.y - y - .5) < 6) { if (q.dead) this.respawn(q, true); this.heal(q, q.c.life); q.mp = q.c.mana; q.send({ t: 'msg', m: 'Pale water closes your wounds.' }); }
      } else if (o === DO.SEAL) p.send({ t: 'msg', m: 'Sealed. Whatever keeps this door still walks the floor.' });
    }
    respawn(p, here) { // the fallen wake at the stair they came down, not back in town
      super.respawn(p, true);
      if (here) return;
      const [x, y] = this.f.entry; p.hp = p.c.life; p.x = x + .5; p.y = y + .5; p.tp = 1; p.send({ t: 'go', x: p.x, y: p.y });
    }

    // ---- filling the rooms ----
    wake() { // a room's monsters rise as players come near. The boss does not rise until its door is open.
      const ps = [...this.players.values()].filter(p => !p.dead), w = TUNE.wake, sealed = this.f.seal.some(i => this.w.o[i] === DO.SEAL);
      for (const r of this.rooms) {
        if (r.awake || (sealed && r.kind === 'boss') || !ps.some(p => p.x > r.x - w && p.x < r.x + r.w + w && p.y > r.y - w && p.y < r.y + r.h + w)) continue;
        r.awake = true; this.fill(r);
      }
    }
    fill(r) {
      const lvl = this.f.lvl, D = this.D, k = this.k, area = r.w * r.h;
      const spot = () => { for (let t = 0; t < 30; t++) { const x = r.x + rnd(r.w), y = r.y + rnd(r.h); if (DGN.walk(this.w, at(x, y)) && (t > 20 || this.away(x + .5, y + .5) > 5)) return [x, y]; } return r.at; };
      const pack = (elite, more, tpl) => {
        if (this.mobs.length >= TUNE.mobCap) return;
        if (!tpl) { const fit = D.packs.filter(q => q[1] <= k); let roll = Math.random() * fit.reduce((n, q) => n + q[0], 0); tpl = fit.find(q => (roll -= q[0]) < 0) || fit[0]; }
        const [x, y] = spot();
        tpl.slice(2).forEach(([kind, lo, hi, or], j) => this.pack(x, y, alive(kind) ? kind : or === undefined ? 0 : or, lvl + (more ? 1 : 0), lo + rnd(hi - lo + 1), elite && !j, more));
      };
      const chance = TUNE.eliteChance[0] + TUNE.eliteChance[1] * k;
      if (r.kind === 'boss') { const [x, y] = this.f.boss; this.boss = this.spawn(D.boss, x + .5, y + .5, D.bossLvl); return; }
      if (r.kind === 'keeper') return pack(true, { keeper: 1 }, D.keeper);
      if (r.kind === 'vault') { pack(true); if (k >= 2) pack(false); return; }
      if (r.kind === 'goal') { pack(true); pack(false); return; }
      for (let n = r.kind === 'font' ? 1 : area >= 80 ? 3 : area >= 48 ? 2 : 1; n > 0; n--) pack(Math.random() < chance);
    }

    // ---- fighting: the open land's rules, plus what only dungeon monsters do ----
    spawn(kind, x, y, lvl, o) {
      const m = super.spawn(kind, x, y, lvl, o), boss = MOBS[kind].dboss, s = boss ? TUNE.bossTough : TUNE.tough;
      let near = 0; for (const p of this.players.values()) if (Math.hypot(p.x - x, p.y - y) < 26) near++;
      near = Math.max(1, near) - 1;
      m.hp = m.max = m.max * s[0] * (1 + TUNE.perPlayer[boss ? 1 : 0] * near) / (1 + .5 * near); m.dmg *= s[1] + s[2] * Math.max(0, lvl - 4); return m;
    }
    loot(e, n, lvl, boost, minQ, mat) { const b = TUNE.lootBoost; super.loot(e, n, lvl + 1, boost * (b[0] + b[1] * this.k + b[2] * this.d), minQ, mat); }
    shoot(src, a, kind, speed, range, mult, opt) { // a monster's plain shot looks the way its kind says
      if (!src.sid && kind === 4 && MOBS[src.kind] && MOBS[src.kind].shot !== undefined) kind = MOBS[src.kind].shot;
      super.shoot(src, a, kind, speed, range, mult, opt);
    }
    strike(p, m, mult, now, eff) {
      if (!MOBS[m.kind].dboss) return super.strike(p, m, mult, now, eff);
      // A boss cannot be stunned or chilled, and cannot be hurt from outside its chamber: no picking it off through the door.
      const ch = this.f.chamber;
      if (ch && Math.hypot(p.x - ch.x - .5, p.y - ch.y - .5) >= ch.r + 2.5) { if (now > (p.farAt || 0)) { p.farAt = now + 6000; p.send({ t: 'msg', m: 'Your blow fades at the threshold. Step into the chamber.' }); } return; }
      super.strike(p, m, mult, now);
    }
    kill(m, p, now) {
      const def = MOBS[m.kind];
      if (m.sum) { m.gone = 1; m.hp = 0; this.fx.push(['die', r32(m.x), r32(m.y), m.kind]); return; } // raised things leave nothing
      super.kill(m, p, now);
      this.crumble(m.id);
      if (def.ai === 'burst') this.blast(m.x, m.y, 1.8, m.dmg * 1.6, 800, now);
      if (m.keeper) this.unseal();
      if (def.dboss) this.bossDown(m, def);
    }
    crumble(owner) { for (const q of this.mobs) if (q.owner === owner && !q.gone) { q.gone = 1; this.fx.push(['die', r32(q.x), r32(q.y), q.kind]); } }
    blast(x, y, r, dmg, delay, now) { // a marked patch of ground that bursts a moment later. Drawn as a trap until it goes off.
      const b = { id: this.nextJ++, x, y, r, dmg, at: now + delay }; this.blasts.push(b); this.fx.push(['trap', b.id, r32(x), r32(y)]);
    }
    ring(m, n, off, speed, range, mult, kind) { for (let j = 0; j < n; j++) this.shoot(m, m.a + off + j * 6.2832 / n, kind || 5, speed, range, m.dmg * mult); }
    call(m, kind, n, lvl) {
      for (let j = 0; j < n && this.mobs.length < TUNE.mobCap + 8; j++) {
        let x = m.x, y = m.y;
        for (let t = 0; t < 6; t++) { const qx = m.x + (Math.random() - .5) * 4, qy = m.y + (Math.random() - .5) * 4; if (DGN.walk(this.w, at(Math.floor(qx), Math.floor(qy)))) { x = qx; y = qy; break; } }
        const q = this.spawn(alive(kind) ? kind : 0, x, y, Math.max(1, lvl), { sum: 1, owner: m.id }); this.fx.push(['rise', r32(x), r32(y)]);
        if (q && m.know) q.know = new Map(m.know); // what the caller knows of, the called know of too
      }
    }
    unseal() {
      let n = 0; for (const i of this.f.seal) if (this.w.o[i] === DO.SEAL) { this.set(i, 0); n++; }
      if (!n) return;
      this.all({ t: 'say', k: 0, m: `A seal breaks in ${this.D.name}. The way to ${MOBS[this.D.boss].n} stands open.` });
      this.top.dungeonEvent('keeper', { d: this.d, players: [...this.players.values()] });
    }
    bossDown(m, def) {
      const st = this.st, d = this.d, here = [...this.players.values()];
      this.bossDead = true; this.boss = null; st.cleared = true; this.top.dirty = true;
      this.loot(m, () => 4, m.lvl, 5, 2);
      for (const q of here) { // relics: always on a character's first kill, sometimes after
        const first = !st.firsts.has(q.sid); if (!first && Math.random() >= TUNE.relicChance) continue;
        const pool = DGN.relicsOf(d), fit = pool.filter(u => { const it = ITEMS[I[UNIQ[u][1]]]; return !it.wpn || it.wpn === CLASSES[q.cls].wpn; }), u = (fit.length ? fit : pool)[rnd((fit.length ? fit : pool).length)];
        st.firsts.add(q.sid); this.dropNear(m, [I[UNIQ[u][1]], 1, 0, [3, m.lvl, u, UNIQ[u][2].slice(), ...(ITEMS[I[UNIQ[u][1]]].wpn ? [weaponLevel(m.lvl, q.lvl)] : [])]], 0, q);
      }
      const { x, y } = this.f.chamber; let exit = at(x, y);
      for (let r = 0; r < 4 && (this.busy(exit) || this.w.o[exit]); r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const i = at(x + dx, y + dy); if (!this.busy(i) && !this.w.o[i]) exit = i; }
      this.set(exit, DO.UP); this.exits.add(exit); // a stair straight back to the open land
      this.all({ t: 'say', k: 0, m: `${def.n} is slain. ${this.D.name} falls silent.` });
      this.top.dungeonEvent('cleared', { d, name: this.D.name, players: here });
    }
    mobTick(dt, now, ps) {
      // A monster's own tricks follow the game's rule of sight: it uses them only on players it knows of, which means it has
      // seen them with nothing in the way, or been hurt by them, and has not lost them since (m.know, kept by Host.mobTick).
      const up = ps.filter(p => !p.dead), near = (m, r) => { let b = null, bd = r; for (const p of up) { if (!knows(m, p)) continue; const q = Math.hypot(p.x - m.x, p.y - m.y); if (q < bd) { bd = q; b = p; } } return b && [b, bd]; };
      for (const m of this.mobs) { // before the usual chase-and-bite
        if (m.gone) continue;
        const def = MOBS[m.kind];
        if (def.dboss) this.bossTick(m, def, dt, now, up);
        else if (def.ai === 'lunge') { // Kiln hound: a sudden sprint at whoever it is hunting
          if (m.lungeTill && now > m.lungeTill) { m.sp = m.sp0; m.lungeTill = 0; }
          if (!m.lungeTill && now > (m.lungeAt || 0) && now >= m.stun) { const t = near(m, 8); if (t && t[1] > 3) { m.sp0 = m.sp; m.sp *= 3; m.lungeTill = now + 700; m.lungeAt = now + 4500 + Math.random() * 1500; } }
        } else if (def.ai === 'slam') { // Bell thrall: a slow overhead blow that hits everyone close
          if (m.slam) {
            if (now < m.stun) { m.slam = 0; m.wind = 0; } // stunning it stops the blow
            else if (now >= m.wind) { m.slam = 0; m.wind = 0; m.cdAt = now + def.cd * 1000; this.fx.push(['nova', r32(m.x), r32(m.y), 23, 2]); for (const p of up) if (knows(m, p) && Math.hypot(p.x - m.x, p.y - m.y) < 2.3) this.hurt(p, m.dmg * 1.4, now, m); }
          } else if (!m.wind && now > (m.slamAt || 0) && now >= m.stun && near(m, 2.2)) { m.slam = 1; m.wind = now + 900; m.slamAt = now + 6000; }
        } else if (def.ai === 'caller') { // Gravesinger: sings up the dead until it is silenced
          if (!m.callAt) m.callAt = now + 2500;
          if (now > m.callAt && now >= m.stun && (m.sung | 0) < 6 && near(m, 10)) { m.callAt = now + 8000; const mine = this.mobs.filter(q => q.owner === m.id && !q.gone).length, n = Math.min(2, 3 - mine); if (n > 0) { m.sung = (m.sung | 0) + n; this.call(m, def.calls, n, m.lvl - 1); } } // six in all, then its voice is spent
        }
      }
      super.mobTick(dt, now, ps);
      for (const m of this.mobs) { // after it: the extra shots of a fan
        const def = MOBS[m.kind]; if (m.gone || !def.fan || !(m.shotAt > (m.fanAt || 0))) continue;
        const fan = def.fan + (def.dboss && m.hp < m.max * .33 ? 2 : 0); // a boss's fan widens when it is nearly beaten
        m.fanAt = m.shotAt; for (let j = 1; j <= fan >> 1; j++) { this.shoot(m, m.a + j * .22, 4, 7.5, 10, m.dmg); this.shoot(m, m.a - j * .22, 4, 7.5, 10, m.dmg); }
      }
      for (const b of this.blasts) if (now >= b.at) {
        b.gone = 1; this.fx.push(['tx', b.id, 1], ['nova', r32(b.x), r32(b.y), Math.round(b.r * 10), 2]);
        for (const p of up) if (Math.hypot(p.x - b.x, p.y - b.y) < b.r) this.hurt(p, b.dmg, now, null);
      }
      this.blasts = this.blasts.filter(b => !b.gone);
    }
    bossTick(m, def, dt, now, up) {
      const ch = this.f.chamber, hx = ch.x + .5, hy = ch.y + .5, home = Math.hypot(m.x - hx, m.y - hy);
      const near = up.filter(p => Math.hypot(p.x - hx, p.y - hy) < ch.r + 2.5);
      if (home > ch.r + 3) { m.x = hx; m.y = hy; m.rage = 0; this.fx.push(['rise', r32(hx), r32(hy)]); return; } // lured out: it steps back through the dark
      if (!near.length) { // left alone: it goes back to its place, mends, and its helpers fall
        if (!m.aloneAt) m.aloneAt = now;
        if (now - m.aloneAt > TUNE.bossHeal[1]) m.hp = Math.min(m.max, m.hp + m.max * TUNE.bossHeal[0] * dt);
        m.rage = 0; m.stun = Math.max(m.stun, now + 150);
        if (m.called && m.hp >= m.max) { m.called = 0; this.crumble(m.id); }
        if (home > .6) { const a = Math.atan2(hy - m.y, hx - m.x), s = Math.min(home, m.sp * 1.5 * dt); m.a = a; m.x += Math.cos(a) * s; m.y += Math.sin(a) * s; }
        return;
      }
      m.aloneAt = 0; m.rage = Math.max(m.rage, now + 2000); // it watches the whole chamber, but still has to see: a pillar hides a player
      const seen = near.filter(p => knows(m, p));
      if (!seen.length) return; // nobody it knows of: no rings, no vents, no steps
      const low = m.hp < m.max * .33, calls = (marks, line, n) => { const c = m.called | 0; if (c < marks.length && m.hp < m.max * marks[c]) { m.called = c + 1; this.call(m, def.calls, n || 3, m.lvl - 3); this.all({ t: 'say', k: 0, m: line }); } };
      if (m.kind === KIND.ABBOT) { // two rings of grave-light, one after the other, and the dead called twice
        if (now > (m.tollAt || (m.tollAt = now + 3000))) { m.tollAt = now + (low ? 4500 : 7000); this.ring(m, 8, 0, 5, 9, .55); m.toll2 = now + 600; }
        if (m.toll2 && now > m.toll2) { m.toll2 = 0; this.ring(m, 8, .39, 5, 9, .55); }
        calls([.66, .33], 'Abbot Morrow calls the unshriven!', 2);
      } else if (m.kind === KIND.KILN) { // the ground under each player bursts a moment after it is marked: keep moving
        if (now > (m.ventAt || (m.ventAt = now + 4000))) {
          m.ventAt = now + (low ? 5000 : 8000);
          for (const p of seen.slice(0, 4)) { this.blast(p.x, p.y, 1.9, m.dmg * 3, 1100, now); if (low) this.blast(p.x + (Math.random() - .5) * 5, p.y + (Math.random() - .5) * 5, 1.9, m.dmg * 3, 1500, now); }
        }
        calls([.5], 'The Kilnmother whistles for her hounds!');
      } else if (m.kind === KIND.VESPER) { // she steps through the dark to whoever stands farthest away, and sings
        if (now > (m.stepAt || (m.stepAt = now + 5000))) {
          m.stepAt = now + (low ? 3500 : 5500);
          const far = seen.reduce((a, p) => Math.hypot(p.x - m.x, p.y - m.y) > Math.hypot(a.x - m.x, a.y - m.y) ? p : a, seen[0]);
          for (let t = 0; t < 12; t++) { const a = Math.random() * 6.283, x = far.x + Math.cos(a) * 1.7, y = far.y + Math.sin(a) * 1.7; if (!DGN.walk(this.w, at(Math.floor(x), Math.floor(y))) || Math.hypot(x - hx, y - hy) > ch.r + .5) continue; this.fx.push(['rise', r32(m.x), r32(m.y)], ['rise', r32(x), r32(y)]); m.x = x; m.y = y; break; }
          m.cdAt = Math.max(m.cdAt, now + 800); this.blast(m.x, m.y, 2.1, m.dmg * .8, 650, now); this.ring(m, 14, Math.random(), 5.5, 9, .5, 7); // she arrives in a burst: move
        }
        if (low && now > (m.dirgeAt || 0)) { m.dirgeAt = now + 2400; m.verse = (m.verse | 0) + 1; this.ring(m, 10, m.verse * .31, 4.5, 9, .45, 7); }
        calls([.7, .4], 'Vesper raises her voice, and the hushed ones answer!');
      }
    }
    slow(night, ps, now) { for (const [id, d] of this.drops) if (now - d.at > 300000) { this.drops.delete(id); this.all({ t: 'dx', ids: [id] }); } } // nothing rises by itself down here
    tick(dt) { if (!this.players.size) return; this.wake(); super.tick(dt); this.t = this.top.t; }
  }

  class DungeonHost extends Host {
    constructor(save) {
      super(save);
      this.mouths = DGN.stampMouths(this.w, this.chooseMouths((save.dg || {}).m));
      for (let i = 0; i < N; i++) if (this.w.o[i] === O.LANTERN) this.lamps.add(i);
      this.everyone = new Map(); this.dgT = 0; this.missed = new Map(); this.seq = 0;
      const s = save.dg || {}, list = (a, d) => Array.isArray(a) && Array.isArray(a[d]) ? a[d].filter(v => typeof v === 'string').slice(0, 400) : [];
      this.dg = DUNGEONS.map((D, d) => ({ epoch: Array.isArray(s.e) ? Math.max(0, s.e[d] | 0) : 0, opened: new Set(list(s.o, d)), firsts: new Set(list(s.f, d)), deep: 1, cleared: false, emptyAt: 0, realms: new Map() }));
    }
    // Where the mouths stand. A list from the save is kept as it is, so mouths never move. A dungeon that has none yet gets
    // the first site where nothing has been built, dug, planted or stored within a few tiles, no saved character stands, and
    // no bed that someone wakes at lies. If a dungeon has no such site, it has no mouth in this world: nothing is ever covered.
    chooseMouths(saved) {
      const w = this.w, C = DGN.CLEAR, keep = Array.isArray(saved) ? DGN.cleanMouths(saved) : null;
      const chars = Object.values(this.saved || {}).filter(c => c && typeof c === 'object'), beds = new Set(chars.map(c => c.sp | 0).filter(Boolean));
      const clean = (x, y) => {
        for (let dy = -C; dy <= C; dy++) for (let dx = -C; dx <= C; dx++) {
          const i = at(x + dx, y + dy);
          if (w.g[i] !== w.bg[i] || w.o[i] !== w.bo[i] || this.chests.has(i) || this.grow.has(i) || beds.has(i)) return false;
        }
        return !chars.some(c => Math.abs(c.x - x - .5) < C && Math.abs(c.y - y - .5) < C);
      };
      return DGN.mouths(w, clean, keep);
    }
    // Nothing on a mouth's site can be broken, dug up or built on, by anyone or anything.
    onSite(i) { return Number.isInteger(i) && DGN.siteAt(this.w, i) >= 0; }
    // Called when something happens in a dungeon. Does nothing here; quests and the like can wrap it.
    // 'enter' {d, k, player} · 'floor' {d, k, player} the first time a delve reaches floor k · 'coffer' {d, k, player} · 'keeper' {d, players} · 'cleared' {d, name, players}
    dungeonEvent(name, info) {}
    player(key) { return this.everyone.get(key); }
    // The open land goes on changing while some players are below. Each change is numbered, so a player who comes back up can be sent what they missed.
    set(i, o, g) { if (this.onSite(i)) return; super.set(i, o, g); this.seq = (this.seq | 0) + 1; if (this.players.size < this.everyone.size) this.missed.set(i, this.seq); else this.missed.clear(); }
    inside(d) { let n = 0; for (const r of this.dg[d].realms.values()) n += r.players.size; return n; }
    whereabouts() { return [...this.everyone.values()].map(p => [p.k, p.realm ? p.realm.d : -1, p.realm ? p.realm.k : 0]); }
    // Runs one of Host's own methods with everyone on the roster, wherever they are. Those below ground count as standing at their dungeon's mouth.
    withEveryone(fn) {
      const mine = this.players, back = [];
      for (const p of this.everyone.values()) if (p.realm) { back.push([p, p.x, p.y]); [p.x, p.y] = this.mouthPoint(p.realm.d); }
      this.players = this.everyone;
      try { return fn(); } finally { this.players = mine; for (const [p, x, y] of back) { p.x = x; p.y = y; } }
    }
    mouthPoint(d) { const [x, y] = this.mouths[d] || [game.CX || W >> 1, (game.CY || W >> 1) - 1]; return [x + .5, y + 1.5]; }
    save() {
      const s = this.withEveryone(() => super.save());
      s.dg = { m: this.mouths, e: this.dg.map(st => st.epoch), o: this.dg.map(st => [...st.opened]), f: this.dg.map(st => [...st.firsts]) };
      return s;
    }
    who() { this.withEveryone(() => super.who()); this.all({ t: 'where', l: this.whereabouts() }); }
    all(m, but) { if (m && (m.t === 'say' || m.t === 'who' || m.t === 'where')) { for (const p of this.everyone.values()) if (p !== but) p.send(m); } else super.all(m, but); }
    join(key, hello, send) {
      if (this.everyone.has(key)) this.leave(key);
      if (this.everyone.size >= 8) { send({ t: 'full' }); return; }
      const mine = this.players; this.players = this.everyone; // so names and the head count take in those below ground
      const tell = m => { send(m); if (m && m.t === 'w') send({ t: 'mouths', l: this.mouths }); }; // right after the world message, before its changes
      let p; try { super.join(key, hello, tell); } finally { p = this.everyone.get(key); this.players = mine; }
      if (p) { mine.set(key, p); p.realm = null; p.send = send; }
    }
    leave(key) {
      const p = this.everyone.get(key); if (!p) return;
      if (p.realm) { const d = p.realm.d; p.realm.exit(p); [p.x, p.y] = this.mouthPoint(d); this.players.set(key, p); } // saved as standing at the mouth
      this.everyone.delete(key); super.leave(key);
    }
    op(key, m) {
      const p = this.everyone.get(key); if (!p || !m || typeof m !== 'object') return;
      if (p.realm) return p.realm.op(key, m);
      if (m.t === 'use' && !p.dead && this.reach(p, m.i) && this.w.o[m.i] === DO.MOUTH) { const d = DGN.mouthAt(this.w, m.i); if (d >= 0) this.descend(p, d); return; }
      if ((m.t === 'hit' || m.t === 'place') && this.onSite(m.i)) return p.send({ t: 'msg', m: 'The ground around a dungeon mouth cannot be changed.' });
      super.op(key, m);
    }
    // ---- moving between places ----
    descend(p, d) { // from the open land. A delve already under way is joined at the deepest floor it has reached.
      const st = this.dg[d];
      if (st.cleared && !this.inside(d)) this.reset(d);
      this.all({ t: 'say', k: 0, m: `${p.name} goes down into ${DUNGEONS[d].name}` });
      this.move(p, d, st.deep, 'up');
    }
    move(p, d, k, side) {
      const st = this.dg[d]; if (k < 1 || k > DUNGEONS[d].floors) return;
      if (p.realm) p.realm.exit(p); else { this.players.delete(p.key); p.open = -1; p.awaySeq = this.seq; }
      let r = st.realms.get(k); if (!r) { r = new Realm(this, d, k); st.realms.set(k, r); }
      r.enter(p, side); st.emptyAt = 0;
      if (k > st.deep) { st.deep = k; this.dungeonEvent('floor', { d, k, player: p }); }
      this.dungeonEvent('enter', { d, k, player: p });
      this.all({ t: 'where', l: this.whereabouts() });
    }
    surface(p) {
      const r = p.realm; if (!r) return;
      r.exit(p); this.players.set(p.key, p); [p.x, p.y] = this.mouthPoint(r.d); p.tp = 1;
      p.send({ t: 'realm', d: -1 });
      for (const [i, n] of this.missed) if (n > (p.awaySeq | 0)) p.send({ t: 'c', i, g: this.w.g[i], o: this.w.o[i] });
      const dr = [...this.drops.values()].filter(q => !q.own || q.own === p.k).map(q => [q.id, r32(q.x), r32(q.y), q.s, 0]);
      for (let n = 0; n < dr.length; n += 6) p.send({ t: 'dr', l: dr.slice(n, n + 6) });
      if (this.traps.length) p.send({ t: 'fx', l: this.traps.map(q => ['trap', q.id, r32(q.x), r32(q.y)]) });
      p.send({ t: 'go', x: p.x, y: p.y });
      this.all({ t: 'where', l: this.whereabouts() });
    }
    reset(d) { // the dungeon closes. If its boss fell, it comes back with a new layout and full coffers.
      const st = this.dg[d]; st.realms.clear(); st.deep = 1; st.emptyAt = 0;
      if (st.cleared) { st.cleared = false; st.epoch++; st.opened.clear(); }
      this.dirty = true;
    }
    tick(dt) {
      super.tick(dt);
      const now = performance.now();
      this.dg.forEach((st, d) => {
        for (const r of st.realms.values()) r.tick(dt);
        if (!st.realms.size) return;
        if (this.inside(d)) st.emptyAt = 0;
        else if (!st.emptyAt) st.emptyAt = now;
        else if (now - st.emptyAt > (st.cleared ? TUNE.clearedReset : TUNE.emptyReset)) this.reset(d);
      });
    }
    // One snapshot for everybody, as before, with one extra block per busy floor: d: [[dungeon, floor, players, monsters, owls], ...].
    // A screen shows the block that lists its own player number. The more floors are busy, the fewer monsters each block lists, so the whole fits the network's size limit.
    snapshot() {
      const s = super.snapshot(), busy = [];
      for (const st of this.dg) for (const r of st.realms.values()) if (r.players.size) busy.push(r);
      if (busy.length) { const cap = busy.length > 1 ? Math.max(6, Math.floor(48 / busy.length)) : 24; s.d = busy.map(r => { const q = r.snapshot(cap); return [r.d, r.k, q.p, q.m, q.o]; }); }
      return s;
    }
  }
  return { DungeonHost, Realm, TUNE, MINEABLE };
}
if (typeof module !== 'undefined') module.exports = makeDungeonHost;
