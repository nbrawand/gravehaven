'use strict';
// How devices talk to each other.
// Both links offer the same calls: send(peer, msg) arrives once and in order; setState(obj) goes to everyone and only the latest counts.
// Callbacks, all optional but msg and state: on.peer(id), on.msg(id, msg), on.state(id, obj), on.leave(id),
// on.quiet(id, bool) when someone stops or resumes answering, on.fail(type), on.dead(code) when the link is beyond repair.
// RoomLink runs inside claude.ai, where a page may not open sockets of its own. PeerLink runs anywhere else, browser to browser.
{
const NET = {
  TICK: 80,     // ms between regular sends
  GAP: 40,      // ms at least between any two sends
  BEAT: 2000,   // a link changes its presence at least this often, so silence means something
  QUIET: 5000,  // silent this long: tell the game, it may want to say so
  GONE: 6000,   // missing from the room this long: they left
  DEAD: 30000,  // in the room but silent this long: they left
  HOLD: 3000,   // how long a reloaded page waits for its old self to be cleared away
  CAP: 3700,    // bytes of one presence, kept under the room's 4 KiB with room to spare
  PART: 900,    // bytes of the largest single item; larger messages travel in pieces
  QUEUE: 5000   // unsent items for one peer before the link gives up on it
};
const utf8 = new TextEncoder();
const cost = s => utf8.encode(JSON.stringify(s)).length - 2; // bytes a text takes once it sits inside a JSON string
const rnd = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0');
function pieces(s, max) { // cut a text into pieces that each cost at most max
  const out = [];
  for (let i = 0; i < s.length;) {
    let n = Math.min(max, s.length - i), c;
    while ((c = cost(s.substr(i, n))) > max) n = Math.max(1, Math.floor(n * max / c));
    out.push(s.substr(i, n)); i += n;
  }
  return out;
}
// One id per device, so a page that reloads can be told from a second player.
const DEVICE = (() => {
  for (const name of ['localStorage', 'sessionStorage']) {
    try { const st = globalThis[name]; let v = st.getItem('mattbox.dev'); if (!v) st.setItem('mattbox.dev', v = rnd() + rnd()); if (v && st.getItem('mattbox.dev') === v) return v; } catch {}
  }
  return rnd() + rnd();
})();
// A timer that keeps its pace in a background tab, where the browser allows a worker. Returns the function that stops it.
function every(fn, ms) {
  let w = null, id = 0, done = false;
  const plain = () => { if (w) { try { w.terminate(); } catch {} w = null; } if (!done && !id) id = setInterval(fn, ms); };
  try {
    w = new Worker(URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${+ms})`], { type: 'text/javascript' })));
    w.onmessage = () => { if (!done) fn(); }; w.onerror = plain;
  } catch { w = null; plain(); }
  return () => { done = true; if (w) { try { w.terminate(); } catch {} } clearInterval(id); };
}
// Keeps the screen from switching itself off while a world is open, where the browser allows it. Call it from a tap.
async function keepAwake(on = true) {
  keepAwake.want = on;
  try {
    if (!on) { if (keepAwake.lock) await keepAwake.lock.release(); keepAwake.lock = null; return false; }
    if (!keepAwake.lock || keepAwake.lock.released) keepAwake.lock = await navigator.wakeLock.request('screen');
    return true;
  } catch { return false; }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (keepAwake.want && document.visibilityState === 'visible') keepAwake(); });

class RoomLink {
  // Everything travels in presence, because invited friends may set presence but may not send events.
  // Presence only keeps the latest value, so each link repeats its unconfirmed messages until the other side counts them in.
  // rejoin, if given, returns a promise of the room again; the link uses it when the room is lost for a passing reason.
  constructor(room, code, host, on, rejoin) {
    this.room = room; this.code = code; this.host = !!host; this.on = on; this.rejoin = rejoin;
    this.e = rnd();                 // changes every time this link starts over
    this.recs = new Map();          // the peers on the other side of this world: hosts for a joiner, joiners for the host
    this.gens = new Map(); this.held = new Map(); this.dropped = new Map();
    this.stJ = ''; this.stC = 0; this.last = ''; this.sent = 0; this.turn = false; this.tries = 0; this.cap = NET.CAP;
    this.ran = this.woke = Date.now();
    this.listen();
    this.stop = every(() => this.flush(), NET.TICK);
  }
  listen() { this.me = null; this.off = this.room.onPeers(c => this.sync(c.peers), e => this.lost(e)); }
  lost(e) {
    if (this.closed) return;
    const code = e && e.code;
    if (!this.rejoin || !this.room.leave || code !== 'upstream_error' && code !== 'limit_reached' || this.tries >= 6) { if (this.on.dead) this.on.dead(code); return; }
    setTimeout(() => {
      if (this.closed) return;
      Promise.resolve().then(() => this.rejoin()).then(r => {
        if (this.closed) { if (r && r.leave) r.leave().catch(() => {}); return; }
        this.room = r; this.last = ''; this.listen();
      }, () => this.lost(e));
    }, 500 * 2 ** this.tries++);
  }
  add(peer, p, g, by) {
    const r = { e: p.e, dev: p.i, by: by || null, g: g || (this.gens.get(peer + p.e) || 0) + 1, inN: 0, out: [], base: 0, buf: '', raw: null, text: null, at: Date.now(), gone: 0, quiet: false };
    this.recs.set(peer, r); this.dropped.delete(peer);
    if (this.on.peer) this.on.peer(peer);
    return r;
  }
  drop(peer) {
    const r = this.recs.get(peer); if (!r) return;
    this.recs.delete(peer); this.gens.set(peer + r.e, r.g); this.dropped.set(peer, r.text);
    if (this.on.leave) this.on.leave(peer);
  }
  read(text) {
    try { const p = JSON.parse(text); return p && typeof p === 'object' && p.w === this.code && !!p.h !== this.host && typeof p.e === 'string' ? p : null; } catch { return null; }
  }
  sync(peers) {
    if (this.closed) return;
    this.tries = 0;
    const now = Date.now(), here = new Set(), live = new Set(); let kick = false;
    for (const q of peers) { if (q.sameTab) this.me = q.peer; else here.add(q.peer); }
    for (const q of peers) {
      if (this.closed) return;
      if (q.sameTab || q.kind === 'agent') continue;
      const raw = q.presence && q.presence.n; let r = this.recs.get(q.peer);
      if (r && r.raw === raw) { live.add(q.peer); continue; }
      const text = Array.isArray(raw) ? raw.join('') : typeof raw === 'string' ? raw : null;
      if (r && r.text === text) { r.raw = raw; live.add(q.peer); continue; }
      if (!r && this.dropped.get(q.peer) === text) continue; // still showing what it showed when it was let go: not back yet
      const p = text === null ? null : this.read(text);
      if (!p) continue;                                      // not part of this world; if it was, the wait below decides when it has left
      if (p.x) { this.drop(q.peer); continue; }              // it said goodbye
      live.add(q.peer);
      if (r && r.e !== p.e) { this.drop(q.peer); r = null; if (this.closed) return; }
      if (!r) {
        // The same device or the same person again under a new label is usually a reloaded page. It takes the place of
        // its old self at once, unless the old one is still talking, which makes it a second tab or device and a second player.
        const old = [...this.recs].find(([k, o]) => k !== q.peer && (o.dev === p.i || q.by && o.by === q.by));
        if (old) {
          const [k, o] = old, h = this.held.get(q.peer) || { at: now, text: o.text };
          if (!here.has(k) || now - h.at > NET.HOLD) { this.drop(k); if (this.closed) return; }
          else if (o.text === h.text) { this.held.set(q.peer, h); continue; }
        }
        this.held.delete(q.peer);
        r = this.add(q.peer, p, 0, q.by);
        if (this.closed || this.recs.get(q.peer) !== r) continue;
      }
      r.raw = raw; r.text = text; r.at = now; r.gone = 0;
      if (r.quiet) { r.quiet = false; if (this.on.quiet) this.on.quiet(q.peer, false); }
      const m = this.me && p.l && p.l[this.me];
      if (Array.isArray(m) && m[0] === this.e && Number.isInteger(m[1])) {
        if (m[1] > r.g) { // the other side started over with us, so we start over with it
          this.drop(q.peer); if (this.closed) return;
          r = this.add(q.peer, p, m[1], q.by); if (this.closed || this.recs.get(q.peer) !== r) continue;
          r.raw = raw; r.text = text;
        }
        if (m[1] === r.g) {
          const done = m[3] - r.base;
          if (Number.isInteger(done) && done > 0 && done <= r.out.length) { r.out.splice(0, done); r.base = m[3]; if (r.out.length) kick = true; }
          if (Array.isArray(m[4])) for (let k = 0; k < m[4].length; k++) {
            if (m[2] + k !== r.inN) continue;
            r.inN++; kick = true; this.take(q.peer, r, m[4][k]);
            if (this.closed || this.recs.get(q.peer) !== r) break;
          }
        }
      }
      if (this.closed) return;
      if (p.s !== undefined && this.recs.get(q.peer) === r) this.on.state(q.peer, p.s);
    }
    if (this.closed) return;
    for (const [k, r] of this.recs) if (!live.has(k) && !r.gone) r.gone = now; // brief gaps are normal, so wait before calling it a goodbye
    for (const k of this.held.keys()) if (!here.has(k)) this.held.delete(k);
    for (const k of this.dropped.keys()) if (!here.has(k)) this.dropped.delete(k);
    if (kick) this.soon();
  }
  take(peer, r, it) {
    let msg = it;
    if (typeof it === 'string') { // a piece of a long message
      r.buf += it.slice(1);
      if (it[0] !== '.') { if (r.buf.length > 4e5) r.buf = ''; return; }
      try { msg = JSON.parse(r.buf); } catch { msg = undefined; }
      r.buf = '';
    }
    if (msg !== undefined) this.on.msg(peer, msg);
  }
  send(peer, msg) {
    const r = this.recs.get(peer); if (!r || this.closed) return false;
    const j = JSON.stringify(msg); if (j === undefined) return false;
    const c = cost(j);
    if (c <= NET.PART && typeof msg !== 'string') r.out.push({ v: j, c: c + 1 });
    else pieces(j, NET.PART - 12).forEach((s, i, a) => { const v = JSON.stringify((i < a.length - 1 ? '+' : '.') + s); r.out.push({ v, c: cost(v) + 1 }); });
    if (r.out.length > NET.QUEUE) { this.drop(peer); return false; } // nothing has got through for a long time
    this.soon();
    return true;
  }
  setState(s) { const j = s === undefined ? '' : JSON.stringify(s); if (j === this.stJ) return; this.stJ = j || ''; this.stC = j ? cost(j) + cost(',"s":') : 0; this.soon(); }
  soon() { if (!this.kick && !this.closed) this.kick = setTimeout(() => { this.kick = 0; this.flush(); }, Math.max(0, NET.GAP - (Date.now() - this.sent))); }
  flush() {
    if (this.closed) return;
    const now = Date.now();
    if (now - this.ran > 1500) this.woke = now; // this page was asleep, so the silence is its own and not the others'
    this.ran = now;
    for (const [k, r] of [...this.recs]) {
      const idle = now - Math.max(r.at, this.woke);
      if (r.gone && now - Math.max(r.gone, this.woke) > NET.GONE || idle > NET.DEAD) this.drop(k);
      else if (idle > NET.QUIET && !r.quiet) { r.quiet = true; if (this.on.quiet) this.on.quiet(k, true); }
      if (this.closed) return;
    }
    if (this.held.size) { this.sync(this.room.peers()); if (this.closed) return; }
    if (now - this.sent < NET.GAP) return this.soon();
    const head = `{"w":${JSON.stringify(this.code)},"e":"${this.e}","h":${this.host ? 1 : 0},"i":"${DEVICE}","b":${Math.floor(now / NET.BEAT)}`;
    const ents = [...this.recs].map(([k, r]) => ({ r, pre: `${JSON.stringify(k)}:[${JSON.stringify(r.e)},${r.g},${r.base},${r.inN},[`, items: [] }));
    let room = this.cap - cost(head) - cost(',"l":{}}'), owed = 0;
    for (const en of ents) { room -= cost(en.pre) + 3; for (const it of en.r.out) { owed += it.c; if (owed > this.cap) break; } }
    let st = '';
    if (this.stJ) {
      if (this.stC > room) { if (!this.big) { this.big = true; if (this.on.fail) this.on.fail('state-too-big'); } }
      // When messages are waiting and the state would crowd them out, the state takes every other turn.
      else if (!owed || room - this.stC >= owed || (this.turn = !this.turn)) { st = ',"s":' + this.stJ; room -= this.stC; }
    }
    for (let d = 0, more = true; more && d < 64; d++) {
      more = false;
      for (const en of ents) {
        if (en.full || en.r.out.length <= d) continue;
        const it = en.r.out[d];
        if (it.c > room) { en.full = true; continue; }
        room -= it.c; en.items.push(it.v); more = true;
      }
    }
    const text = head + st + ',"l":{' + ents.map(en => en.pre + en.items.join(',') + ']]').join(',') + '}}';
    if (text === this.last) return;
    this.last = text; this.sent = now;
    Promise.resolve().then(() => this.room.presence({ n: pieces(text, 1000) })).catch(e => {
      this.last = '';
      if (e && e.code === 'invalid_argument' && this.cap > 1500) { this.cap -= 400; if (this.on.fail) this.on.fail('presence-refused'); }
    });
  }
  close() {
    if (this.closed) return;
    this.closed = true; this.stop(); clearTimeout(this.kick); if (this.off) this.off();
    const room = this.room, bye = { n: [JSON.stringify({ w: this.code, e: this.e, h: this.host ? 1 : 0, x: 1 })] };
    // The goodbye needs a moment to go out before the room is left, or the others only notice the absence seconds later.
    const done = Promise.resolve().then(() => room.presence(bye)).catch(() => {}).then(() => room.leave && new Promise(ok => setTimeout(ok, 200)).then(() => room.leave())).catch(() => {});
    if (room.leave && room.name) { RoomLink.leaving.set(room.name, done); done.then(() => { if (RoomLink.leaving.get(room.name) === done) RoomLink.leaving.delete(room.name); }); }
  }
}
// The room for one world. Waits for a goodbye still on its way out of that room, so a quick leave and rejoin cannot cross.
RoomLink.leaving = new Map();
RoomLink.open = async (lobby, code) => {
  const name = 'mb-' + String(code).toLowerCase();
  await RoomLink.leaving.get(name);
  try { return await lobby.join(name); } catch (e) { if (e && e.code === 'not_permitted') return lobby; throw e; }
};

class PeerLink {
  // The host takes a fixed id made from the world code and every joiner connects to it through a public matchmaking server.
  constructor(code, host, on, opts) {
    this.on = on; this.host = !!host; this.conns = new Map(); this.wait = new Set(); this.id = 'mattbox-world-' + String(code).toLowerCase();
    this.ran = this.woke = Date.now(); this.was = false; this.pending = null; this.dialAt = 0;
    this.p = host ? new Peer(this.id, opts) : new Peer(opts);
    this.p.on('error', e => {
      if (this.closed) return;
      if (!this.host && e.type === 'peer-unavailable') { this.drop(this.pending); if (this.was) return; } // a host that was there before may be back shortly: keep trying quietly
      if (on.fail) on.fail(e.type);
    });
    this.p.on('disconnected', () => setTimeout(() => { if (!this.closed && !this.p.destroyed && this.p.disconnected) this.p.reconnect(); }, 2000));
    this.live = new Set(); // every connection a host has taken and not yet let go, open or still opening
    if (host) this.p.on('connection', c => {
      if (this.live.size >= PeerLink.MOST) { try { c.on('open', () => this.drop(c)); c.on('error', () => {}); } catch {} return; } // a world has eight places: more connections than this are someone filling it up
      c.born = Date.now(); this.live.add(c); this.add(c);
    }); else this.p.on('open', () => this.dial());
    this.stop = every(() => this.check(), 1000);
  }
  dial() { if (this.closed || this.host || this.conns.size || this.pending) return; this.dialAt = Date.now(); this.add(this.pending = this.p.connect(this.id, { reliable: true, serialization: 'json' })); }
  drop(c) { if (!c) return; if (this.pending === c) this.pending = null; this.wait.delete(c); this.live.delete(c); try { c.close(); } catch {} }
  add(c) {
    c.on('open', () => {
      if (this.closed) return this.drop(c);
      if (this.pending === c) this.pending = null;
      c.at = c.out = c.since = Date.now();
      if (this.host) { c.buf = []; this.wait.add(c); }            // let in once it has said which device it is
      else { this.put(c, { i: DEVICE }); this.admit(c); }
    });
    c.on('data', d => {
      if (this.closed || !d || typeof d !== 'object') return;
      c.at = Date.now();
      if (c.buf) { if (typeof d.i === 'string') { c.dev = d.i; this.judge(c); } else if (c.buf.length < 500) c.buf.push(d); return; }
      if (this.conns.get(c.peer) !== c) return;
      if (c.quiet) { c.quiet = false; if (this.on.quiet) this.on.quiet(c.peer, false); }
      this.give(c, d);
    });
    c.on('close', () => this.gone(c)); c.on('error', () => this.gone(c));
  }
  give(c, d) { if ('s' in d) this.on.state(c.peer, d.s); else if ('m' in d) this.on.msg(c.peer, d.m); }
  // The same device connecting again is usually a reloaded page. It takes the place of its old self once that has
  // been silent for a moment; an old one that keeps talking is a second tab and a second player.
  judge(c) {
    const now = Date.now(), old = c.dev && [...this.conns.values()].find(o => o !== c && o.dev === c.dev);
    if (old && now - old.at > 2500) this.gone(old);
    else if (old && now - c.since < 3000) return;
    this.admit(c);
  }
  admit(c) {
    if (this.closed) return;
    const buf = c.buf || []; c.buf = null; this.wait.delete(c);
    const was = this.conns.get(c.peer); if (was && was !== c) this.gone(was);
    this.conns.set(c.peer, c); this.was = true;
    if (this.on.peer) this.on.peer(c.peer);
    for (const d of buf) if (this.conns.get(c.peer) === c && !this.closed) this.give(c, d);
  }
  gone(c) {
    this.wait.delete(c); this.live.delete(c); if (this.pending === c) this.pending = null;
    if (this.conns.get(c.peer) === c) { this.conns.delete(c.peer); if (!this.closed && this.on.leave) this.on.leave(c.peer); }
    try { c.close(); } catch {}
  }
  check() {
    if (this.closed) return;
    const now = Date.now(); if (now - this.ran > 2500) this.woke = now; this.ran = now;
    for (const c of [...this.conns.values()]) {
      const idle = now - Math.max(c.at, this.woke);
      if (idle > 15000) this.gone(c);
      else if (idle > NET.QUIET && !c.quiet) { c.quiet = true; if (this.on.quiet) this.on.quiet(c.peer, true); }
      if (now - c.out >= NET.BEAT) this.put(c, { b: 1 });
      if (this.closed) return;
    }
    for (const c of [...this.wait]) { if (c.dev || now - c.since > 3000) this.judge(c); if (this.closed) return; }
    for (const c of [...this.live]) if (!c.open && now - c.born > 30000) this.drop(c); // one that never opened, or closed without a word
    // A call to the host can get lost on the way (seen about once in 40 joins): no answer within 4 s, or no open
    // connection within 10 s, and it is made again rather than left hanging until the game gives up.
    if (this.pending && (now - this.dialAt > 10000 || (now - this.dialAt > 4000 && this.unanswered(this.pending)))) { this.drop(this.pending); this.again = true; }
    if (!this.host && (this.was || this.again) && !this.conns.size && !this.pending && now - this.dialAt > 3000 && this.p.open) this.dial(); // look for the host again
  }
  unanswered(c) { const pc = c.peerConnection; return !pc || pc.signalingState === 'have-local-offer'; }
  kick(peer) { const c = this.conns.get(peer); if (c) this.gone(c); } // the host closes a connection that never became a player
  put(c, d) { try { c.send(d); c.out = Date.now(); return true; } catch { return false; } }
  send(peer, m) { const c = this.conns.get(peer); return !!c && this.put(c, { m }); }
  setState(s) { for (const c of this.conns.values()) if (!c.dataChannel || c.dataChannel.bufferedAmount < 20000) this.put(c, { s }); }
  close() { if (this.closed) return; this.closed = true; this.stop(); try { this.p.destroy(); } catch {} }
}
PeerLink.MOST = 24; // connections a host keeps at once: a world has eight places, and the rest is room for reloads and late goodbyes
// ---- which versions can play together ----
// Host and friend tell each other { v, old, r } before the world is sent. v counts up; old is the lowest v of the other
// side that this version can still play with; r is the mark of the rule files (the website build and the server write it).
// WHEN A RELEASE CHANGES WHAT HOST AND FRIEND MUST AGREE ON (how a map or dungeon floor is made, the lists of items and
// objects, what a message means): raise v by one, and if the version before could not play along, set old to the new v.
// Everything else only needs the new r, which the build makes by itself: the players are told, and play on.
const LEVEL = { v: 10, old: 1 };
const FIRST = 3; // a page or server that says nothing about its version is from before this was added
// 'same', 'differs' (they can play), or who has to update before they can play: 'me' or 'they'
function fit(mine, theirs) {
  const t = { v: theirs && theirs.v | 0 || FIRST, old: theirs && theirs.old | 0, r: theirs && typeof theirs.r === 'string' ? theirs.r : '' };
  if (t.v < mine.old) return 'they';
  if (mine.v < t.old) return 'me';
  return t.v !== mine.v || (t.r && mine.r && t.r !== mine.r) ? 'differs' : 'same';
}
// Every script of the game shares one scope, so only these names leave this file.
Object.assign(globalThis, { RoomLink, PeerLink, Net: { NET, every, keepAwake, LEVEL, fit } });
if (typeof module !== 'undefined') module.exports = { RoomLink, PeerLink, NET, every, keepAwake, LEVEL, fit };
}
