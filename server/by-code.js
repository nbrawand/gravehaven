'use strict';
// Lets friends into this server's worlds with nothing but the four-letter code, typed on the normal game page. Every
// world kept here is hosted the way a phone hosts one, only without a hero of its own (see node-peer.js).
// The page's own PeerLink does the talking; sync-game.js copies net.js into game/ so both ends always match.
const vm = require('vm'), fs = require('fs'), path = require('path');
const { Peer, free } = require('./node-peer'), { checkSave, rules } = require('./world');
const NAME = code => 'mattbox-world-' + code.toLowerCase(); // KEEP IN STEP with PeerLink in net.js

function pageLink() {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout, setInterval, clearInterval, TextEncoder, TextDecoder, Peer });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'game', 'net.js'), 'utf8'), ctx, { filename: 'net.js' });
  return ctx;
}

module.exports = function byCode({ store, enter, log }) {
  const { PeerLink, Net } = pageLink(), mine = { ...Net.LEVEL, r: rules() }, links = new Map(), said = new Map(); let stopped = false, n = 1;
  const once = (code, t, ...a) => { if (said.get(code) !== t) { said.set(code, t); log(...a); } };

  function open(code) {
    if (stopped || links.has(code)) return;
    const people = new Map();
    const link = new PeerLink(code, true, {
      peer: id => {
        const conn = link.conns.get(id);
        const c = { id: 'p' + n++, in: false, pid: '', heard: performance.now(), got: 0, gotAt: 0,
          msg: m => link.send(id, m),
          snap: text => { if (conn.dataChannel.bufferedAmount > 20000) return; try { conn.sendText('{"s":' + text + '}'); conn.out = Date.now(); } catch {} }, // one that falls behind skips snapshots, as with a phone
          drop: () => link.gone(conn) };
        people.set(id, c); log('friend connected', code, conn.route); enter(c, code);
      },
      msg: (id, m) => { const c = people.get(id); if (c) c.take('m', m); },
      state: (id, s) => { const c = people.get(id); if (c) c.take('s', s); },
      leave: id => { const c = people.get(id); people.delete(id); if (c) { log('friend left', code); c.left(); } },
      fail: t => once(code, t, t === 'unavailable-id' ? code + ' is open somewhere else right now; trying again until it is free' : 'matchmaking: ' + t + ' (' + code + '); trying again')
    });
    link.p.on('open', () => once(code, 'open', 'OPEN TO FRIENDS: ' + code));
    link.p.on('unreached', () => log('a friend asked for ' + code + ' but no route to them was found'));
    links.set(code, link);
  }

  // A world for the admin: made once, under the name asked for, and found again at every later start.
  async function ensure(name) {
    const { cleanName, newSave } = maker();
    name = cleanName(name, 'Our world');
    for (const code of await store.list()) { const s = await store.get(code); if (s && s.name === name) return s; }
    for (let i = 0; i < 20; i++) {
      const s = newSave(name); if (await store.has(s.code) || !await free(NAME(s.code))) continue;
      const bad = checkSave(s); if (bad) throw new Error(bad);
      await store.put(s.code, s); if (!await store.has(s.code)) throw new Error('the new world could not be saved');
      log('made a new world', s.code, name); return s;
    }
    throw new Error('no free code found');
  }
  return {
    open, ensure, ver: { t: 'ver', ...mine, on: 'server' }, fit: v => Net.fit(mine, v),
    async all() { for (const code of await store.list()) open(code); },
    stop() { stopped = true; for (const l of links.values()) l.close(); links.clear(); }
  };
};

// KEEP IN STEP with newCode() and Game.host() in main.js: what the page writes when a player starts a new world.
function maker() {
  const rnd = n => Math.floor(Math.random() * n), LET = 'BCDFGHJKLMNPRSTVWZ', VOW = 'AEIOU', p = s => s[rnd(s.length)];
  return {
    cleanName: (s, d) => String(s || '').replace(/[^\p{L}\p{N} _.'!?-]/gu, '').trim().slice(0, 14) || d,
    newSave: name => ({ v: 2, code: p(LET) + p(VOW) + p(LET) + p(VOW), name, seed: rnd(1e9), wild: 4, at: Date.now() })
  };
}
