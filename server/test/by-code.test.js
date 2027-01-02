'use strict';
// The whole thing in real Chrome: the server makes a world with nobody in it, and phones on the normal game page (which
// knows of no server) get in with the code alone. A matchmaking server runs here, so nothing leaves this machine.
//   NODE_PATH=<folder with playwright, peer>:$(npm root -g) node test/by-code.test.js <built website folder> <browser.js of the connection tests>
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { spawn } = require('child_process'), { PeerServer } = require('peer'), { world } = require(path.resolve(process.argv[3]));
const sleep = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const step = async (n, f) => { const t = Date.now(); try { const x = await f(); console.log('ok   ' + n + (x ? '  [' + x + ']' : '') + `  (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { bad++; console.log('FAIL ' + n + '\n     ' + (e && e.message || e)); } };
(async () => {
  const PORT = 9300 + Math.floor(Math.random() * 500), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worlds-'));
  const start = () => { const p = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { PATH: process.env.PATH, DATA_DIR: dir, WORLD: 'Friday world', PEER_HOST: 'http://127.0.0.1:' + PORT, PEER_ICE: '[]' } }); p.text = ''; for (const s of [p.stdout, p.stderr]) s.on('data', d => { p.text += d; }); p.gone = new Promise(r => p.on('exit', r)); return p; };
  const until = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await sleep(100); } return false; };
  PeerServer({ port: PORT, path: '/', host: '127.0.0.1' });
  let srv = start(), code; const W = await world(path.resolve(process.argv[2])), peer = { host: '127.0.0.1', port: PORT, path: '/', secure: false, config: { iceServers: [] } };
  const phone = async (name, cls) => { const d = await W.device(name, { plain: true, peer, viewport: { width: 390, height: 844 }, dpr: 2, mobile: true }); await d.eval(([n, c]) => Game.profile({ name: n, col: 1, cls: c }), [name, cls]); return d; };
  const join = async d => { await d.eval(c => Game.join(c), code); assert.ok(await d.until(() => Game.S.phase === 'play', null, 20000), await d.eval(() => Game.S.phase + ' ' + Game.S.note)); };
  let a, b;
  await step('the server makes a world, prints its code and writes it to a file', async () => {
    assert.ok(await until(() => /OPEN TO FRIENDS/.test(srv.text) && fs.existsSync(path.join(dir, 'CODE.txt'))), srv.text);
    code = fs.readFileSync(path.join(dir, 'CODE.txt'), 'utf8').trim(); assert.match(code, /^[A-Z]{4}$/); assert.ok(srv.text.includes('has the code ' + code)); return code;
  });
  await step('two phones on the normal page join with the code; nobody else is there', async () => {
    a = await phone('ana', 2); b = await phone('ben', 1); assert.strictEqual(await a.eval(() => window.MATTBOX_SERVER), undefined);
    await join(a); await join(b); assert.ok(await a.until(() => Game.S.who.length === 2)); assert.strictEqual(await a.eval(() => Game.S.world.name), 'Friday world');
  });
  await step('the page is told that the world is kept on a server', async () => {
    await b.eval(() => { Game.leave(); const P = PeerLink.prototype, was = P.give; P.give = function (c, d) { if (d.m && d.m.t === 'w') window.__w = d.m; return was.call(this, c, d); }; });
    await join(b); assert.strictEqual(await b.eval(() => window.__w.on), 'server');
  });
  let spot;
  await step('one walks and the other sees it', async () => {
    const at = () => b.eval(() => [...Game._.C.ents.values()].map(e => [e.x, e.y])); const was = JSON.stringify(await at());
    await a.eval(() => Game._.keys.add('KeyD')); await sleep(1500); await a.eval(() => Game._.keys.delete('KeyD')); await sleep(500); assert.notStrictEqual(JSON.stringify(await at()), was); spot = await a.eval(() => [Game._.C.x, Game._.C.y]);
  });
  await step('leaving is noticed, and the same phone gets back in', async () => {
    await b.eval(() => Game.leave()); assert.ok(await a.until(() => Game.S.who.length === 1)); await join(b); assert.ok(await a.until(() => Game.S.who.length === 2));
  });
  await step('the server restarts: the friends come back by themselves, same world, same place', async () => {
    srv.kill('SIGTERM'); await srv.gone; assert.ok(fs.existsSync(path.join(dir, code + '.json'))); await sleep(1500); srv = start();
    assert.ok(await until(() => /OPEN TO FRIENDS/.test(srv.text)), srv.text); assert.ok(!/made a new world/.test(srv.text), 'it made a second world');
    assert.ok(await a.until(() => Game.S.phase === 'play' && Game.S.who.length === 2, null, 60000), await a.eval(() => Game.S.phase + ' ' + Game.S.note));
    const now = await a.eval(() => [Game._.C.x, Game._.C.y]); assert.ok(Math.hypot(now[0] - spot[0], now[1] - spot[1]) < 2, spot + ' ' + now);
  });
  await step('everyone leaves: the world is put away but stays open to join', async () => {
    await a.eval(() => Game.leave()); await b.eval(() => Game.leave()); assert.ok(await until(() => /closed \w+ empty/.test(srv.text), 25000), srv.text);
    await join(a);
  });
  await step('a connection that never becomes a player is closed after 30 seconds, and the friend plays on', async () => {
    assert.ok(await b.eval(code => new Promise(done => { const p = new Peer(window.MATTBOX_PEER); p.on('open', () => { const c = window.__idle = p.connect('mattbox-world-' + code.toLowerCase(), { reliable: true, serialization: 'json' }); c.on('open', () => { c.send({ i: 'idle-device' }); setInterval(() => { try { if (c.open) c.send({ b: 1 }); } catch (e) {} }, 1000); done(true); }); c.on('close', () => { window.__idleClosed = Date.now(); }); }); setTimeout(() => done(false), 15000); }), code), 'the idle connection never opened');
    const t = Date.now(); await sleep(20000); assert.ok(!await b.eval(() => window.__idleClosed), 'it was closed too early');
    assert.ok(await b.until(() => !!window.__idleClosed, null, 25000), 'it was never closed'); assert.ok(await a.eval(() => Game.S.phase === 'play')); return Math.round((Date.now() - t) / 1000) + ' s';
  });
  await step('worlds.js lists the world with its code and when it was played', async () => {
    const t = require('child_process').execFileSync(process.execPath, [path.join(__dirname, '..', 'worlds.js')], { env: { DATA_DIR: dir } }).toString(); assert.ok(t.includes(code + '  Friday world') && !/not played/.test(t), t);
  });
  await step('no errors on the pages or the server', async () => { assert.deepStrictEqual([...a.errors, ...b.errors].filter(e => !/404/.test(e)), []); assert.ok(!/failed|uncaught/.test(srv.text), srv.text); });
  console.log(bad ? '\n' + srv.text : ''); srv.kill('SIGTERM'); await srv.gone; await W.browser.close(); process.exit(bad ? 1 : 0);
})();
