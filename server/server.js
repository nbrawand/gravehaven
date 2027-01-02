'use strict';
// Keeps the game's worlds open on this computer, with no hero of its own, so friends can join at any hour with the
// four-letter code on the normal game page. It runs each world with the game's own rule files (world.js), is found the
// way a phone that hosts is found (by-code.js, node-peer.js), and keeps the worlds as files (store-file.js).
// Settings (environment): DATA_DIR, WORLD (name of the world to make if it is not here yet), NO_SLEEP=1 (keep a Mac from
// going to sleep by itself); PEER_HOST and PEER_ICE are in node-peer.js. install.sh fills them in.
const path = require('path'), fs = require('fs');
const { openWorld, rules } = require('./world'), Store = require('./store-file'), byCode = require('./by-code');
const env = process.env, store = new Store(env.DATA_DIR || path.join(__dirname, 'data'));
const log = (...a) => console.log(new Date().toISOString(), ...a), now = () => performance.now();
const rooms = new Map(), opening = new Map(); let stopping = false;

const UPDATE = 'To update this server: git pull && ./install.sh "' + (env.WORLD || 'Our world') + '"', told = new Set(), SAY = {
  differs: 'VERSIONS DIFFER: a friend has another version of the game. They can still play. If the game has been updated since this server was, update it. ' + UPDATE,
  me: 'THIS SERVER IS TOO OLD: a friend with a newer version of the game could not join. ' + UPDATE,
  they: 'A friend could not join: their game is too old. They need to reload the page or tap Update ready.' };

class Room { // one open world
  constructor(code, save) {
    this.code = code; this.host = openWorld(save); this.conns = new Map(); this.last = this.emptyAt = now();
    this.n = this.faults = this.snapAt = 0; this.snap = ''; this.closed = false; this.timer = setInterval(() => this.tick(), 100);
  }
  tick() {
    const t = now(), dt = Math.min(1, (t - this.last) / 1000); this.last = t;
    if (!this.conns.size) { if (t - this.emptyAt > 15000) this.close('empty'); return; } // nobody here: time stands still, then the world is put away
    for (const c of [...this.conns.values()]) if (!c.in && t - c.since > 30000) c.drop(); // connected but never became a player: it may not keep a place (a world takes 16 connections)
    if (!this.conns.size) return;
    let text;
    try { this.host.tick(dt); text = JSON.stringify(this.host.snapshot()); this.faults = 0; }
    catch (e) { // one bad tick is logged; a world that keeps failing is closed WITHOUT saving, so the last good save stands
      log('tick failed', this.code, e && e.stack || e); if (++this.faults >= 20) this.close('fault', false); return;
    }
    if (text !== this.snap || t - this.snapAt > 1000) { this.snap = text; this.snapAt = t; for (const c of this.conns.values()) if (c.in) c.snap(text); }
    if (++this.n % 200 === 0 && this.host.dirty) this.save();
  }
  save() {
    try { const s = this.host.save(); this.host.dirty = false; return store.put(this.code, s).catch(e => { this.host.dirty = true; log('save failed', this.code, e.message); }); }
    catch (e) { log('save failed', this.code, e && e.stack || e); return Promise.resolve(); }
  }
  join(c, hello) {
    // The same device again while its old connection has gone silent is a reload: the old one makes way.
    if (typeof hello.pid === 'string') for (const q of [...this.conns.values()]) if (q !== c && q.pid === hello.pid && now() - q.heard > 2500) q.drop();
    c.pid = typeof hello.pid === 'string' ? hello.pid : '';
    if (!this.letIn(c, hello)) return;
    this.host.join(c.id, hello, m => c.msg(m.t === 'w' ? { ...m, on: 'server' } : m)); // the mark tells the page's list of past worlds where this one is kept
    if (!this.host.player(c.id)) c.in = false; // full
  }
  // Each side tells its version before anything else, and the friend's page says what that means for them (net.js, LEVEL;
  // KEEP IN STEP with letIn() in main.js). False when the two versions cannot play together.
  letIn(c, h) {
    c.msg(codes.ver); const f = codes.fit({ v: h.v | 0 || 1, old: h.old, r: h.r }), ok = f === 'same' || f === 'differs';
    if (!ok && !h.old) { // a page from before versions were told shows only this
      c.msg({ t: 'msg', m: f === 'they' ? 'This world needs the newest version. On the main menu tap Update ready, or reload the page.' : 'This server has to be updated before you can join.' }); c.msg({ t: 'full' });
    }
    const key = f + h.v + h.r; if (f !== 'same' && !told.has(key)) { if (told.size > 200) told.clear(); told.add(key); log(SAY[f]); }
    c.in = ok; return ok;
  }
  take(c, kind, m) { // one message from a player
    const t = now(); c.heard = t; if (t - c.gotAt > 1000) { c.gotAt = t; c.got = 0; }
    if (++c.got > 120 || !m || typeof m !== 'object') return; // more than a page ever sends in a second: the rest is dropped
    try {
      if (kind === 's') { const p = c.in && this.host.player(c.id); if (p) this.host.state(p, m); }
      else if (m.t === 'hello') this.join(c, m); else if (c.in) this.host.op(c.id, m);
    } catch (e) { log('message failed', this.code, m.t, e && e.stack || e); }
  }
  leave(c) {
    if (!this.conns.delete(c.id)) return;
    if (c.in) try { this.host.leave(c.id); } catch (e) { log('leave failed', this.code, e && e.stack || e); }
    if (!this.conns.size && !this.closed) { this.emptyAt = now(); this.save(); }
  }
  close(why, keep = true) {
    if (this.closed) return Promise.resolve(); this.closed = true; clearInterval(this.timer); rooms.delete(this.code);
    const done = keep ? this.save() : Promise.resolve(); for (const c of [...this.conns.values()]) c.drop();
    log('closed', this.code, why); return done;
  }
}
function roomFor(code) {
  if (rooms.has(code)) return rooms.get(code); if (opening.has(code)) return opening.get(code);
  const p = store.get(code).then(s => { if (!s || stopping) return null; const r = new Room(code, s); rooms.set(code, r); log('opened', code); return r; }).finally(() => opening.delete(code));
  opening.set(code, p); return p;
}
async function enter(c, code) { // a friend's phone has connected
  const early = []; let room = null;
  c.take = (kind, m) => { if (room) room.take(c, kind, m); else if (early.length < 20) early.push([kind, m]); };
  c.left = () => { c.gone = true; if (room) room.leave(c); };
  let r = null; try { r = await roomFor(code); } catch (e) { log('open failed', code, e && e.stack || e); }
  if (c.gone) return; if (!r || r.closed || r.conns.size >= 16) return c.drop();
  room = r; c.since = now(); r.conns.set(c.id, c); for (const [k, m] of early) r.take(c, k, m);
}

const codes = byCode({ store, enter, log });
async function start() {
  log('rules', rules());
  if (process.platform === 'darwin' && env.NO_SLEEP === '1') require('child_process').spawn('/usr/bin/caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' }).on('error', e => log('cannot keep this Mac awake:', e.message)); // for as long as this program runs
  await codes.all();
  for (let wait = 2000; !stopping; wait = Math.min(60000, wait * 2)) {
    try {
      const w = await codes.ensure(env.WORLD || 'Our world'); codes.open(w.code); fs.writeFileSync(path.join(store.dir, 'CODE.txt'), w.code + '\n');
      return log(`Your world "${w.name}" has the code ${w.code}. Friends open the game, choose Join a friend and type it.`);
    } catch (e) { log('no world yet, trying again:', e.message); await new Promise(r => setTimeout(r, wait)); }
  }
}
async function stop() {
  if (stopping) return; stopping = true;
  await Promise.all([...rooms.values()].map(r => r.close('stopping')));
  codes.stop(); await new Promise(r => setTimeout(r, 300)); process.exit(0); // the codes are let go only once every world is saved
}
process.on('SIGTERM', stop); process.on('SIGINT', stop);
process.on('uncaughtException', e => log('uncaught', e && e.stack || e)); // a fault in one message must not take every world down
start();
