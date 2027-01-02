'use strict';
// MattBox: the game loop. It joins the rules (game.js), the drawing (art.js), the screens (ui.js) and the connection (net.js).
// The screens read Game.S and call Game.*; see mattbox-notes/ui-api.md. Everything else in this file stays private to it.
{
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('mattbox.' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('mattbox.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('mattbox.' + k); } catch {} } };
const rid = () => Math.random().toString(36).slice(2, 12);
const num = v => Number.isFinite(v) ? v : 0;
const four = a => Array.isArray(a) && a.length === 4;
const was = store.get('me') || {};
const okPid = v => typeof v === 'string' && /^[\w-]{4,60}$/.test(v);
const me = { name: cleanName(was.name, ''), col: clamp(Number.isInteger(was.col) ? was.col : rnd(8), 0, 7), cls: PLAYABLE.includes(was.cls) ? was.cls : PLAYABLE[0],
  pid: okPid(was.pid) ? was.pid : 'p' + rid() + rid(), alt: Array.isArray(was.alt) ? was.alt.filter(okPid).slice(0, 8) : [] }; // alt: ids this player had in other browsers, brought in with a saved file
store.set('me', me);
const flags = store.get('flags') || {};

// ---- what the screens read ----
const S = { phase: 'menu', touch: matchMedia('(pointer: coarse)').matches, profile: { name: me.name, col: me.col, cls: me.cls }, worlds: [], rooms: [], online: false,
  byCode: !window.claude, codeHint: /^#[A-Za-z]{4}$/.test(location.hash) ? location.hash.slice(1).toUpperCase() : '',
  note: 'Looking for friends…', update: null, sound: store.get('sound') !== false, cool: store.get('cool') === true, music: typeof Sound !== 'undefined' && Sound.musicOn, rev: { menu: 0, inv: 0, char: 0, chest: 0, who: 0, chat: 0, town: 0 } };
const freshPlay = () => Object.assign(S, { world: null, k: 0, who: [], pos: {}, cls: me.cls, lvl: 1, xp: 0, pts: 0, spts: 0, st: CLASSES[me.cls].st.slice(), sk: [1, 0, 0, 0], tr: null, bar: [-1, -1, -1, -1], rs: 0, c: null,
  hp: 1, mp: 0, dead: false, riseAt: 0, inv: emptyInv(), eq: emptyInv(EQN), held: 0, chest: null, cd: [0, 0, 0, 0, 0], cdLen: [1, 1, 1, 1, 1], x: CX + .5, y: CY + .5, w: null, t: .1,
  chat: [], boss: null, usable: '', acts: [], hint: '', duel: null, realm: null, where: {}, town: null, talkTo: null });
freshPlay();
const recalc = () => { S.c = calc({ cls: S.cls, lvl: S.lvl, st: S.st, sk: S.sk, eq: S.eq, tr: S.tr }); };
const cdBy = {}; // with the trees a wait belongs to the skill, whichever button it sits on: skill number -> [ready at, length]
recalc();

// ---- the other files, called so that one bad frame cannot stop the game ----
let told = 0;
const report = e => { if (told++ < 5) console.error(e); };
const ui = (f, ...a) => { try { return window.UI && UI[f] ? UI[f](...a) : undefined; } catch (e) { report(e); } };
const art = (f, ...a) => { try { return Art[f](...a); } catch (e) { report(e); } };
const toast = s => ui('toast', s);
const artText = (x, y, s, c) => art('text', x, y, s, c);

// ---- sound ----
// audio.js (the global Sound) holds only the music and effects Nick has confirmed by name. Everything else is a tone made on the spot.
const snd = typeof Sound !== 'undefined' ? Sound : null;
// Ceckard Dain says the first words of four of his quests aloud (the recordings Nick approved), each once a visit to a world.
const DAIN = [['a1bell', 2, 'audio/dain-after-night.mp3'], ['a1church', 0, 'audio/dain-church.mp3'], ['a1bell', 0, 'audio/dain-bell.mp3'], ['a1next', 0, 'audio/dain-carry.mp3']], dainSaid = new Set(); let dainQ = Promise.resolve();
const DAIN_VOICE = false; // Dain's recorded lines are switched off for now (the files stay in audio/). Set to true to bring them back.
function dainSays(m) {
  if (!DAIN_VOICE) return;
  try {
    const tw = S.town, n = tw && tw.folk.get(m.n), w = S.world && S.world.code; if (!n || !snd || !snd.say || !tw.act || !tw.act.v2 || TOWN.ROLES[n.role].key !== 'reeve' || !Array.isArray(m.q)) return;
    for (const [key, st, file] of DAIN) { if (!m.q.some(r => Array.isArray(r) && TOWN.QUESTS[r[0]] && TOWN.QUESTS[r[0]].key === key && r[1] === st) || dainSaid.has(w + key + st)) continue;
      dainSaid.add(w + key + st); dainQ = dainQ.then(() => { const a = snd.say(file); return a ? a.done : null; }).catch(() => {}); }
  } catch {}
}
const sfx = name => { try { return !!(snd && snd.play(name)); } catch { return false; } }; // false: play the old tone instead
function tune() { // which music belongs where the player is
  if (!snd) return;
  let place = 'town'; // the first screens and the first town share a piece
  if (S.phase === 'play' && C && C.ready) {
    if (S.realm) place = 'dungeon';
    else { // near a town's fire: in within 16 tiles, out beyond 24, so it does not flip at the edge
      let d = C.top && C.top.wild ? 99 : Math.hypot(C.x - CX - .5, C.y - CY - .5); // a world made with the new start has no town in the middle
      if (S.town) for (const t of S.town.towns.values()) d = Math.min(d, Math.hypot(C.x - t.x - .5, C.y - t.y - .5));
      C.inTown = d < 16 || (C.inTown !== false && d < 24); place = C.inTown ? 'town' : 'wilds';
    }
  }
  try { snd.music(place); } catch {}
}
setInterval(tune, 400);
// short tones made on the spot
let ac = null;
const wakeSound = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume().catch(() => {}); } catch {} };
['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(ev => addEventListener(ev, wakeSound, { capture: true, passive: true })); /* iPhones start sound only on a finished touch */

// ---- saved worlds: on this device, and in the player's own Claude storage when there is one ----
let C = null, host = null, link = null, hostPeer = null, lobby = null, db = null, uid = null, tick = 0, joinT = 0, session = null, netDone = false, live = [];
const worlds = new Map();
// ---- the world server (website copy only: a Claude page may not open sockets) ----
// A world that was moved there runs there, open at any hour. This device remembers which codes those are (mattbox.srv:
// { CODE: [name, last seen] }) and keeps its own copy of a moved world untouched, as it was on the day it moved.
// Where the server is: a page that a world server hands out says so itself (window.MATTBOX_SERVER; server/site.js). Players
// open that server's own address. The website and the Claude page name none and know of none (Nick, 2026-12-27).
try { store.del('srvtry'); } catch {} // a test server this device was once told to try
const srvAt = typeof window.MATTBOX_SERVER === 'string' ? window.MATTBOX_SERVER : '';
const SRV = !window.claude && window.ServerLink && /^https?:\/\//.test(srvAt) ? srvAt : '';
if (SRV) { try { fetch(SRV + '/health', { cache: 'no-store' }).catch(() => {}); } catch {} } // a sleeping server starts waking now, so it has usually answered by the time a code is typed
const onServer = new Map(SRV ? Object.entries(store.get('srv') || {}).filter(([c, v]) => /^[A-Z]{4}$/.test(c) && Array.isArray(v)) : []);
const keepServer = () => store.set('srv', Object.fromEntries(onServer));
const markServer = (code, name) => { onServer.set(code, [cleanName(name, 'World'), Date.now()]); keepServer(); listWorlds(); };
const unmarkServer = code => { const had = onServer.delete(code); if (had) { keepServer(); listWorlds(); } return had; };
// ---- saved games kept apart: the hero this device last played in each world. A new key; nothing older is touched ----
const played = (p => { const o = {}; if (p && typeof p === 'object' && !Array.isArray(p)) for (const c of Object.keys(p)) { const v = p[c]; if (/^[A-Z]{4}$/.test(c) && v && typeof v === 'object' && PLAYABLE.includes(v.cls) && Number.isFinite(v.at)) o[c] = { cls: v.cls, name: cleanName(v.name, ''), col: clamp(v.col | 0, 0, 7), lvl: Math.max(1, v.lvl | 0), at: v.at, wn: cleanName(v.wn, 'World'), far: v.far ? 1 : 0, on: v.on === 'server' ? 'server' : v.far ? 'friend' : 'me', by: cleanName(v.by, '') }; } return o; })(store.get('played'));
function mineIn(sv) { // this player's heroes saved in a world, highest level first
  const ids = new Set([me.pid, ...me.alt]); if (typeof uid === 'string' && uid) ids.add('u' + uid);
  const l = []; if (sv && sv.pl && typeof sv.pl === 'object') for (const sid of Object.keys(sv.pl)) { const i = sid.lastIndexOf('.'), cls = +sid.slice(i + 1), h = sv.pl[sid]; if (i > 0 && ids.has(sid.slice(0, i)) && PLAYABLE.includes(cls) && h && typeof h === 'object') l.push({ cls, lvl: Math.max(1, h.lvl | 0) }); }
  return l.sort((a, b) => b.lvl - a.lvl);
}
function heroOf(code, heroes) { // the hero Continue opens that world with: the one last played there, else this player's strongest one saved in it
  const p = played[code], h = p && heroes.find(a => a.cls === p.cls);
  if (p && (h || !heroes.length)) return { cls: p.cls, lvl: h ? h.lvl : p.lvl, name: p.name };
  return heroes.length ? { cls: heroes[0].cls, lvl: heroes[0].lvl, name: '' } : null;
}
function notePlayed() { // called while in a world: remember who was played there
  const code = S.world && S.world.code; if (!/^[A-Z]{4}$/.test(code || '')) return;
  const was = played[code], far = host || worlds.has(code) || onServer.has(code) ? 0 : 1, { on, by } = S.world;
  if (was && was.cls === me.cls && was.name === me.name && was.col === me.col && was.lvl === S.lvl && was.wn === S.world.name && was.far === far && was.on === on && was.by === by && Date.now() - was.at < 60000) return;
  played[code] = { cls: me.cls, name: me.name, col: me.col, lvl: S.lvl, at: Date.now(), wn: S.world.name, far, on, by };
  const fars = Object.keys(played).filter(c => played[c].far).sort((a, b) => played[b].at - played[a].at); for (const c of fars.slice(50)) delete played[c]; // friends' worlds: the fifty latest
  store.set('played', played);
}
const addWorld = s => { if (s && s.v === 2 && /^[A-Z]{4}$/.test(s.code) && Number.isFinite(s.seed) && !((worlds.get(s.code) || {}).at >= s.at)) worlds.set(s.code, s); };
const listWorlds = () => { // srv: it runs on the server. away: only there, this device holds no copy of it
  const rows = [...worlds.values()].map(s => { const v = onServer.get(s.code); return v ? { code: s.code, name: cleanName(s.name, 'World'), at: Math.max(s.at, v[1]), srv: true } : { code: s.code, name: cleanName(s.name, 'World'), at: s.at }; });
  for (const [c, v] of onServer) if (!worlds.has(c)) rows.push({ code: c, name: v[0], at: v[1], srv: true, away: true });
  for (const r of rows) { const sv = worlds.get(r.code); r.heroes = sv ? mineIn(sv) : []; r.hero = heroOf(r.code, r.heroes); }
  for (const r of rows) r.on = r.srv ? 'server' : 'me';
  const marks = SRV ? {} : store.get('srv') || {}; // worlds this device played on a server it no longer knows: still part of the list
  const far = Object.keys(played).filter(c => (played[c].far || marks[c]) && !worlds.has(c) && !onServer.has(c)).map(c => ({ code: c, name: cleanName(played[c].wn, 'World'), at: played[c].at, far: true, on: played[c].far ? played[c].on : 'server', by: played[c].by, hero: heroOf(c, []) }));
  S.saves = [...rows, ...far].sort((a, b) => b.at - a.at);
  S.worlds = rows.sort((a, b) => b.at - a.at); S.server = !!SRV; S.serverKey = !!SRV && (k => Array.isArray(k) && k[0] === SRV && typeof k[1] === 'string' && !!k[1])(store.get('srvkey')); S.rev.menu++; };
function saveNow() {
  if (!host) return;
  const s = host.save(); host.dirty = false; worlds.set(s.code, s); listWorlds();
  const ok = store.set('w2.' + s.code, s); store.set('list2', [...new Set([...(store.get('list2') || []), s.code])]);
  if (!db || !uid) { if (!ok && !saveNow.told) { saveNow.told = 1; toast('This device has no room left to save the world.'); } return; }
  if (saveNow.busy) { saveNow.again = true; return; }
  saveNow.busy = true;
  db.doc(`data/users/${uid}/${s.code}`).set({ code: s.code, name: s.name, at: s.at, j: JSON.stringify(s) })
    .catch(() => { if (!saveNow.told) { saveNow.told = 1; toast(ok ? 'Saved on this device only.' : 'The world could not be saved.'); } })
    .finally(() => { saveNow.busy = false; if (saveNow.again) { saveNow.again = false; saveNow(); } });
}
for (const c of store.get('list2') || []) addWorld(store.get('w2.' + c));
listWorlds();

// ---- a saved file: every world on this device and who you are in them, to keep on the phone or carry to another browser ----
// The Home Screen copy of the website, Safari and every other browser each keep their own storage, so a file is how progress moves.
S.backupAt = store.get('backupAt') || 0;
function keepWorld(s) { // store a world that came from a file, here and in the player's Claude storage when there is one
  worlds.set(s.code, s); const ok = store.set('w2.' + s.code, s); store.set('list2', [...new Set([...(store.get('list2') || []), s.code])]);
  if (db && uid) db.doc(`data/users/${uid}/${s.code}`).set({ code: s.code, name: s.name, at: s.at, j: JSON.stringify(s) }).catch(() => {});
  return ok;
}
function backupText(code) {
  if (host) saveNow();
  const list = [...worlds.values()].filter(s => !code || s.code === code);
  return { n: list.length, name: list.length === 1 ? cleanName(list[0].name, 'World') : '', code: list.length === 1 ? list[0].code : '', text: JSON.stringify({ mattbox: 1, made: Date.now(), me: { name: me.name, col: me.col, cls: me.cls, pid: myPid(), alt: myAlt() }, worlds: list }) };
}
function backup(code) { // call it straight from a tap or click, or the phone will not open its share sheet
  let b; try { b = backupText(typeof code === 'string' ? code : ''); } catch (e) { report(e); return toast('The file could not be made.'); }
  const d = new Date(), two = n => String(n).padStart(2, '0'), day = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())}`; // the player's own date and time
  const fname = `${GAME_NAME} ${(b.name || 'worlds').replace(/[^\w -]/g, '').trim() || 'world'}${/^[A-Z]{4}$/.test(b.code) ? ' ' + b.code : ''} ${day}.txt`; // the world's code and the minute, so two saves never share a name and a phone never offers to replace one with another
  const done = () => { S.backupAt = Date.now(); store.set('backupAt', S.backupAt); S.rev.menu++; };
  const download = () => {
    try { const u = URL.createObjectURL(new Blob([b.text], { type: 'text/plain' })), a = document.createElement('a'); a.href = u; a.download = fname; a.style.display = 'none'; document.body.append(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(u); }, 4000); done(); toast(b.n ? 'Saved to a file. Look in your downloads.' : 'Saved your hero to a file.'); }
    catch (e) { report(e); toast('This browser would not save a file.'); }
  };
  try {
    const file = new File([b.text], fname, { type: 'text/plain' });
    if (S.touch && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) { // phones: the share sheet, where "Save to Files" keeps it on the phone
      navigator.share({ files: [file], title: GAME_NAME + ' save' }).then(() => { done(); toast('Saved. Keep the file somewhere safe.'); }, e => { if (!e || e.name !== 'AbortError') download(); });
      return;
    }
  } catch (e) { report(e); }
  download();
}
function restoreText(text) { // returns what to tell the player. Never replaces a world that is already here.
  let f; try { f = JSON.parse(text); } catch { f = null; }
  if (!f || typeof f !== 'object' || f.mattbox !== 1 || !Array.isArray(f.worlds)) return 'That file is not a ' + GAME_NAME + ' save.';
  let added = 0, same = 0, twin = 0; const sig = w => JSON.stringify([w.d, w.ch, w.pl]); // what was built, stored and earned
  for (const s of f.worlds.slice(0, 40)) {
    if (!s || typeof s !== 'object' || s.v !== 2 || !/^[A-Z]{4}$/.test(s.code) || !Number.isFinite(s.seed) || !Number.isFinite(s.at)) continue;
    if ([...worlds.values()].some(w => w.seed === s.seed && (w.at === s.at || sig(w) === sig(s)))) { same++; continue; } // this very save is already here
    if (worlds.has(s.code) || live.some(a => a.code === s.code)) { s.code = newCode(); s.name = cleanName(cleanName(s.name, 'World').slice(0, 9).trim() + ' file', 'World'); twin++; } // a different save of a world that is here: keep both
    keepWorld(s); added++;
  }
  const m = f.me && typeof f.me === 'object' ? f.me : {}, ids = [m.pid, ...(Array.isArray(m.alt) ? m.alt : [])].filter(okPid).filter(v => v !== me.pid && v !== myPid());
  const hadIds = me.alt.length; me.alt = [...new Set([...ids, ...me.alt])].slice(0, 8);
  if (!me.name && typeof m.name === 'string') { me.name = cleanName(m.name, ''); if (Number.isInteger(m.col)) me.col = clamp(m.col, 0, 7); if (PLAYABLE.includes(m.cls)) me.cls = m.cls; S.profile = { name: me.name, col: me.col, cls: me.cls }; }
  store.set('me', me); listWorlds();
  if (added) return `Loaded ${added} world${added > 1 ? 's' : ''} from the file.` + (twin ? ' A world you already had was kept too. The one from the file has “file” in its name.' : '');
  if (same) return 'Those worlds are already here.' ;
  return me.alt.length > hadIds || ids.length ? 'Loaded your hero from the file. You will have your characters in friends’ worlds.' : 'There were no worlds in that file.';
}
function restore() { // opens the phone's or computer's file picker. Call it straight from a tap or click.
  if (S.phase !== 'menu') return toast('Leave the world first, then load a file.');
  const inp = document.createElement('input'); inp.type = 'file'; inp.style.cssText = 'position:fixed;left:-99px;top:-99px;opacity:0'; document.body.append(inp);
  inp.addEventListener('change', () => {
    const file = inp.files && inp.files[0]; inp.remove(); if (!file) return;
    if (file.size > 30e6) return toast('That file is too big to be a ' + GAME_NAME + ' save.');
    file.text().then(t => toast(restoreText(t)), () => toast('That file could not be read.'));
  });
  setTimeout(() => inp.remove(), 300000); inp.click();
}
addEventListener('pointerdown', () => { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch {} }, { once: true, capture: true }); // ask the browser not to clear saved worlds

// ---- a session: hosting a world, or joining a friend's ----
const LET = 'BCDFGHJKLMNPRSTVWZ', VOW = 'AEIOU';
const newCode = () => { const p = s => s[rnd(s.length)]; let c; do c = p(LET) + p(VOW) + p(LET) + p(VOW); while (worlds.has(c) || live.some(a => a.code === c)); return c; };
const myPid = () => uid ? 'u' + uid : me.pid;
const myAlt = () => [...new Set([me.pid, ...me.alt])].filter(v => v !== myPid()).slice(0, 8);
// Which version this is (net.js, LEVEL): sent with every hello, and by a host before it lets anyone in.
const myVer = () => ({ ...(window.Net && Net.LEVEL || { v: 4, old: 1 }), r: typeof window.MATTBOX_RULES === 'string' ? window.MATTBOX_RULES : '' });
const fitWith = v => window.Net && Net.fit ? Net.fit(myVer(), v) : 'same';
let tellT = 0;
function tell(text) { clearTimeout(tellT); let n = 0; (function again() { toast(text); if (++n < 4) tellT = setTimeout(again, 2500); })(); } // a notice worth ten seconds, where a toast lasts three
const UPD = 'tap Update ready on the main menu';
const hello = () => ({ t: 'hello', name: cleanName(me.name, 'Wanderer'), col: me.col, cls: me.cls, pid: myPid(), alt: myAlt(), ...myVer() }); // v: what this page can draw. 3: worlds with the open map. 2: worlds made with the new start, which have no old town
const myState = () => ({ x: +C.x.toFixed(2), y: +C.y.toFixed(2), a: +C.a.toFixed(2), h: S.held });
const send = m => { if (host) host.op('me', m); else if (link && hostPeer) link.send(hostPeer, m); };
const freshC = () => ({ w: null, top: null, ready: false, x: CX + .5, y: CY + .5, a: .8, moving: false, ents: new Map(), mobs: new Map(), owls: new Map(), drops: new Map(), prefer: 0, preferAt: 0,
  gcd: 0, atkAt: 0, chestAt: -1e9, sentAt: 0, slowAt: 0, hintAt: 0, hov: -1, hovMob: 0 });
function begin(mine, note) {
  session = mine; freshPlay(); recalc(); C = freshC(); S.phase = 'joining'; S.note = note; S.rev.menu++; act.tile = -1; ptr.down = false; ptr.hold = -1; keys.clear(); art('reset');
}
const openRoom = code => RoomLink.open(lobby, code);
const every = (fn, ms) => window.Net && Net.every ? Net.every(fn, ms) : (id => () => clearInterval(id))(setInterval(fn, ms)); // keeps its pace in a background tab
const awake = on => { try { if (window.Net && Net.keepAwake) Net.keepAwake(on); } catch {} };
async function startHost(save) {
  const mine = { host: 1, code: save.code }; begin(mine, 'Opening the world…');
  await new Promise(r => setTimeout(r, 30)); // let the screen say so before the world is built
  if (session !== mine) return;
  try { host = new DungeonHost(save); Towns.attach(host, save); } catch (e) { report(e); host = null; return quit('That world could not be opened.'); }
  host.join('me', hello(), m => onMsg(JSON.parse(JSON.stringify(m))));
  let last = performance.now(), n = 0;
  tick = every(() => {
    if (!host) return;
    const now = performance.now(), dt = Math.min(1, (now - last) / 1000); last = now;
    const q = host.player('me'); if (q && C.ready) host.state(q, myState());
    host.tick(dt); const s = host.snapshot(); onSnap(s); if (link) link.setState(s);
    if (++n % 200 === 0 && host.dirty) saveNow();
    if (n % 20 === 0) { advertise(); sweep(); }
  }, 100);
  saveNow(); goLive(mine);
}
// A friend says hello: both sides learn each other's version first. False when the two cannot play together.
function letIn(mine, p, m) {
  const f = m.v | 0 && m.v >= (host.wild >= 4 ? 10 : host.wild >= 3 ? 6 : host.wild >= 2 ? 3 : host.wild ? 2 : 0) || !host.wild ? fitWith({ v: m.v | 0 || 1, old: m.old, r: m.r }) : 'they', /* the same line as Host.join in game.js draws */ who = cleanName(m.name, 'A friend'), key = m.pid + ' ' + m.v + ' ' + m.r;
  if (link) link.send(p, { t: 'ver', ...myVer(), by: cleanName(me.name, 'The host') });
  const ok = f === 'same' || f === 'differs';
  if (!ok && !m.old && link) { // a page from before versions were told shows only this
    link.send(p, { t: 'msg', m: f === 'they' ? 'This world needs the newest version. On the main menu tap Update ready, or reload the page.' : 'The host has to update the game before you can join.' }); link.send(p, { t: 'full' });
  }
  mine.told = mine.told || new Set(); if (f === 'same' || (ok && mine.told.has(key))) return ok; mine.told.add(key);
  if (f === 'they') tell(`${who} could not join: their game is too old. They need to update it.`);
  else if (f === 'me') tell(`${who} could not join: your game is too old. To update, leave and ${UPD}.`);
  else checkUpdate().then(u => { if (session === mine) tell(u ? `Your game is older than ${who}’s. You can keep playing. To update later, ${UPD}.` : `${who} has a different version of the game. You can still play together.`); });
  return ok;
}
// The other end: what the host says about its version, or null when it says nothing because it is older than this.
function hostVer(mine, v, again) {
  const f = fitWith(v); if (f === 'same') return true;
  const srv = !!(v && v.on === 'server'), who = srv ? 'This server' : v && v.by ? cleanName(v.by, 'The host') + '’s game' : 'The host’s game';
  if (f === 'me') { quit('Your game is too old for this world. To play, ' + UPD + ', then join again. If it is not there, reload the page.'); checkUpdate(); return false; }
  if (f === 'they') { quit(who + ' is too old for your version. ' + (srv ? 'Whoever runs the server needs to update it' : 'The host needs to update: ' + UPD) + '. Then you can join.'); return false; }
  if (again) return true; // back after a lost connection: it has been said
  checkUpdate().then(u => {
    const text = u ? `Your game is an older version. You can still play. To update later, ${UPD}.` : BUILD ? `${who} is an older version. You can still play. ${srv ? 'Whoever runs it can update it.' : 'The host can update it later.'}` : `${who} is a different version. You can still play.`;
    (function when() { if (session !== mine) return; if (C && C.ready) tell(text); else setTimeout(when, 500); })();
  });
  return true;
}
// A host takes messages from anyone who has the world's code, so it guards itself the way the world server does (server/server.js):
// one connection gets at most 120 messages a second (a page sends about 15), a fault in one message never reaches the world's clock,
// and a connection that has not become a player within 30 seconds is closed, so idle ones cannot fill the world's places.
const seen = new Map(); // connection -> { at: when it came, t and n: messages counted in the running second }
const fair = p => { const c = seen.get(p), t = performance.now(); if (!c) return true; if (t - c.t > 1000) { c.t = t; c.n = 0; } return ++c.n <= 120; };
function sweep() { if (!host || !link || !link.kick) return; const t = performance.now(); for (const [p, c] of seen) if (t - c.at > 30000 && !host.player(p)) { seen.delete(p); try { link.kick(p); } catch (e) { report(e); } } }
async function goLive(mine) { // let friends in
  seen.clear();
  const on = {
    peer: p => { seen.set(p, { at: performance.now(), n: 0, t: 0 }); },
    msg: (p, m) => { if (!host || !m || typeof m !== 'object' || !fair(p)) return; try { if (m.t === 'hello' && !letIn(mine, p, m)) return; if (m.t === 'hello') host.join(p, m, x => link && link.send(p, x && x.t === 'w' ? { ...x, by: cleanName(me.name, '') } : x)); else host.op(p, m); } catch (e) { report(e); } },
    state: (p, s) => { if (!fair(p)) return; try { const q = host && host.player(p); if (q) host.state(q, s); } catch (e) { report(e); } },
    leave: p => { seen.delete(p); try { if (host) host.leave(p); } catch (e) { report(e); } },
    // said once and gone with the toast: the link keeps trying by itself and fails again every few seconds, which used to keep the message up for good (Nick, 2027-01-02). Said again after ten minutes of trouble at the earliest.
    fail: t => { if (session !== mine) return; const now = performance.now(); if (now - (mine.failAt || -1e9) < 600000) return; mine.failAt = now; toast(t === 'unavailable-id' ? 'This world is already open on another device.' : 'Friends cannot reach this world right now.'); },
    dead: () => { if (session === mine) toast('The connection to Claude was closed. Friends cannot join until you reopen the world.'); } };
  try {
    if (lobby) { const r = await openRoom(mine.code); if (session !== mine) { if (r !== lobby && r.leave) r.leave().catch(() => {}); return; } link = new RoomLink(r, mine.code, true, on, () => openRoom(mine.code)); advertise(); }
    else if (!window.claude) { await loadPeer(); if (session === mine) link = new PeerLink(mine.code, true, on, window.MATTBOX_PEER); }
  } catch (e) { report(e); if (session === mine) toast('Playing alone for now. Friends cannot connect.'); }
}
let adKey = '';
function advertise() {
  if (!lobby) return;
  const ad = host ? { c: host.code, n: host.name, p: host.everyone.size, h: cleanName(me.name, 'Someone') } : null, j = JSON.stringify(ad);
  if (j === adKey) return; adKey = j; lobby.presence({ ad }).catch(() => { adKey = ''; });
}
const loadPeer = () => window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'peerjs.min.js'; /* the copy that comes with the page (site/build.sh): the game runs no script from another address */ s.onload = ok; s.onerror = no; document.head.append(s); });
async function startJoin(code) {
  code = String(code || '').toUpperCase().replace(/[^A-Z]/g, ''); if (code.length !== 4) return;
  const mine = { code }; begin(mine, 'Finding the world…'); hostPeer = null; let look = null; // look: the server is still being asked whether it has this world
  const lost = msg => { if (session === mine) quit(msg); };
  const on = {
    peer: p => { if (!hostPeer) { hostPeer = p; link.send(p, hello()); } },
    msg: (p, m) => {
      if (p !== hostPeer || !m) return;
      if (m.t === 'ver') { const again = mine.ver; mine.ver = 1; hostVer(mine, m, again); return; }
      if (m.t === 'w' && !mine.ver) { mine.ver = 1; if (!hostVer(mine, m.on ? { on: m.on } : null)) return; } // a host that does not say is older
      onMsg(m);
    },
    state: (p, s) => { if (p === hostPeer) onSnap(s); },
    leave: p => { if (p === hostPeer) lostHost(mine); },
    quiet: (p, q) => { if (p !== hostPeer || session !== mine || !C || !C.ready) return; S.note = q ? 'Waiting for the host…' : ''; if (q) toast('Waiting for the host…'); },
    fail: t => {
      if (look && !(C && C.ready)) { // no friend answered, but the server has not said yet whether it has this world (it may be waking): its answer decides
        if (t === 'peer-unavailable') { S.note = 'No friend has it open. Asking the server…'; S.rev.menu++; }
        look.then(info => { if (!info && session === mine && !mine.srv) lost(t === 'peer-unavailable' ? 'No open world has the code ' + code + '. It has to be open on a friend’s device, or moved to the server.' : 'Could not connect. Check your internet and try again.'); }); return; }
      if (!C || !C.ready) lost(t === 'peer-unavailable' ? 'No open world has the code ' + code + '. It has to be open on a friend’s device.' : 'Could not connect. Check your internet and try again.'); },
    dead: () => lost('The connection to Claude was closed.') };
  clearTimeout(joinT); joinT = setTimeout(() => { if (session === mine && !(C && C.ready)) quit('That world did not answer. It has to be open on a friend’s device.'); }, SRV ? 95000 : 25000);
  try {
    if (lobby) { const r = await openRoom(code); if (session !== mine) { if (r !== lobby && r.leave) r.leave().catch(() => {}); return; } link = new RoomLink(r, code, false, on, () => openRoom(code)); link.setState({ x: CX, y: CY }); }
    else if (!window.claude) {
      const viaServer = () => { // the world runs on the server, so the server is the host
        if (session !== mine || mine.srv || (C && C.ready)) return;
        mine.srv = 1; closeLink(); S.note = 'Finding the world on the server…'; S.rev.menu++;
        clearTimeout(joinT); joinT = setTimeout(() => { if (session === mine && !(C && C.ready)) quit('The server did not answer. Try again in a minute.'); }, 120000);
        link = new ServerLink(SRV, code, { ...on,
          peer: p => { if (window.MATTBOX_RULES && link && link.rules && link.rules !== window.MATTBOX_RULES) checkUpdate(); on.peer(p); }, // the server runs other rules than this page: see whether a newer page is out
          msg: (p, m) => { if (m && m.t === 'w' && session === mine && (!worlds.has(code) || onServer.has(code))) markServer(code, m.name); on.msg(p, m); }, // remember it for the list, but never turn a world this device holds into the server's: only toServer and fromServer do that
          wait: w => { if (session === mine && !(C && C.ready)) { S.note = w ? 'Waking the server. This can take a minute…' : 'Finding the world on the server…'; S.rev.menu++; } },
          fail: t => {
            if (session !== mine) return;
            if (t === 'peer-unavailable') { unmarkServer(code); lost('The server has no world with the code ' + code + '.'); }
            else if (t === 'replaced') lost('This hero is now being played in another window or on another device.');
            else if (t === 'full') lost('That world is full.');
            else if (t === 'server-unreachable') lost('The server did not answer. Try again in a minute.');
          } });
      };
      if (SRV && onServer.has(code)) viaServer();
      else {
        if (SRV) look = ServerLink.find(SRV, code, 80000).then(info => { look = null; if (info) viaServer(); return info; });
        try { await loadPeer(); } catch (e) { if (!look && !mine.srv) throw e; }
        if (session === mine && !mine.srv) {
          if (window.Peer) link = new PeerLink(code, false, on, window.MATTBOX_PEER);
          else if (look) look.then(info => { if (!info) lost('Could not connect. Check your internet and try again.'); });
        }
      }
    }
    else lost('Sign in to Claude to play with friends.');
  } catch (e) { report(e); lost('Could not connect. Try again in a moment.'); }
}
function lostHost(mine) { // a host whose phone locked comes back, so keep the link and wait; the link says hello again when it does
  if (session !== mine) return;
  hostPeer = null; if (!C || !C.ready) return;
  ui('close'); art('reset'); freshPlay(); recalc(); C = freshC(); S.phase = 'joining'; S.note = mine.srv ? 'Lost the server. Joining again…' : 'The host’s device is asleep or offline. Waiting…'; S.rev.menu++; act.tile = -1; ptr.down = false; ptr.hold = -1; keys.clear();
  clearTimeout(joinT); joinT = setTimeout(() => { if (session === mine && !(C && C.ready)) quit('The host did not come back.'); }, 180000);
}
function closeLink() { if (link) { try { link.close(); } catch (e) { report(e); } } link = null; hostPeer = null; }
function quit(msg) {
  if (host) { saveNow(); host = null; advertise(); }
  if (tick) tick(); tick = 0; clearTimeout(joinT); closeLink(); awake(false); session = null; C = null; act.tile = -1; ptr.down = false; ptr.hold = -1;
  ui('close'); art('reset'); freshPlay(); recalc(); listWorlds(); S.phase = 'menu'; S.note = msg || netNote(); S.rev.menu++;
}
const netNote = () => !netDone ? 'Looking for friends…' : lobby ? '' : window.claude ? 'You can play alone here. Friends need to be signed in to Claude and invited to this page.' : '';

// ---- messages from the host ----
const USABLE = new Set([O.DOOR, O.DOOROPEN, O.CHEST, O.BED, O.ROLL, O.COFFER, O.MOUTH, O.DDOWN, O.DUP, O.DFONT, O.DSEAL, O.KINGSTONE, O.WAY, 60, 61]); // 60, 61: a church and its walls (act.js)
function nameEnt(e) { const w = S.who.find(a => a[0] === e.k); if (w) { e.name = w[1]; e.col = w[2]; e.cls = w[3]; e.lvl = w[4]; } }
// What a quest pays in experience: a share of the level the hero is working through, by the same sum as Towns.finish in town.js.
function questXP(tpl, lvl) { return tpl && tpl.xp && lvl < MAXLVL ? Math.round(need(lvl) * tpl.xp) : 0; }
// The host says "Quest done: <title>." once everyone in the open land has been paid. Tell this player what they got.
function questPaid(m) {
  if ((m.k | 0) || S.realm || typeof TOWN === 'undefined') return; // nobody below ground is paid
  const tpl = TOWN.QUESTS.find(q => m.m === `Quest done: ${q.title}.`); if (!tpl) return;
  // The new level and experience are already here. Less experience than the quest gave means it carried the hero over a level, so it was reckoned at the level before.
  const now = questXP(tpl, S.lvl), up = S.lvl > 1 && (S.lvl >= MAXLVL ? false : S.xp < now), xp = up ? questXP(tpl, S.lvl - 1) : now;
  toast(`Quest done! You get ${tpl.silver} silver${xp ? ` and ${xp} XP` : ''}.${up ? ` You are now level ${S.lvl}.` : ''}`);
}
function chat(k, m) {
  const w = S.who.find(a => a[0] === k);
  S.chat.push({ k, name: k ? (w ? w[1] : 'Someone') : '', col: w ? w[2] : 0, m, at: Date.now() }); if (S.chat.length > 40) S.chat.shift(); S.rev.chat++;
  const e = k && C.ents.get(k); if (e) { e.say = m; e.sayAt = performance.now(); }
}
const TOWNMSG = new Set(['towns', 'folk', 'plots', 'quests', 'npc', 'town1', 'act', 'astore']);
function townMsg(m) { // what the host says about towns, townsfolk and quests; TownClient keeps it for the screens
  if (!S.town) return;
  try { if (!S.town.msg(m)) return; } catch (e) { return report(e); }
  S.rev.town++;
  if (m.t === 'plots' && !host && C.top) C.top.houses = S.town.houses(C.baseHouses); // roofs for what the folk built (the host's own map already has them)
  if (m.t === 'npc') { C.talkAt = performance.now(); ui('open', 'talk'); dainSays(m); } else if (m.t === 'town1') { if (!m.re) ui('open', 'town'); } else if (m.t === 'act' && m.won) { S.actWon = Date.now(); ui('actWon'); }
}
function onMsg(m) {
  if (!C || !m || typeof m !== 'object') return;
  if (TOWNMSG.has(m.t)) return townMsg(m);
  const now = performance.now();
  switch (m.t) {
    case 'w':
      C.w = S.w = C.top = host ? host.w : makeWorld(m.seed | 0, clamp(m.wild | 0, 0, 4)); S.k = m.k | 0; S.realm = null;
      C.baseHouses = (C.top.houses || []).slice(); S.town = new TownClient(); S.town.wild = !!m.wild; S.talkTo = null; S.acts = []; acts = []; S.rev.town++;
      if (!host && Dungeon.stampMouths.length < 2) Dungeon.stampMouths(C.top);
      S.world = { name: cleanName(m.name, 'World'), code: String(m.code || '').slice(0, 4), host: !!host, srv: !!(session && session.srv), wild: !!m.wild, on: host ? 'me' : m.on === 'server' || (session && session.srv) ? 'server' : 'friend', by: host ? '' : cleanName(m.by, '') }; break;
    case 'd': if (!host && C.w && typeof m.s === 'string') { applyDiff(C.w, m.s); S.note = `Unpacking the world: ${Math.round(num(m.n) / (num(m.of) || 1) * 100)}%`; } break;
    case 'c':
      if (!C.w || !Number.isInteger(m.i) || m.i < 0 || m.i >= N) break;
      if (!host) { if (Number.isInteger(m.g) && m.g >= 0 && m.g < 36) C.w.g[m.i] = m.g; if (m.o === 0 || (Number.isInteger(m.o) && OBJ[m.o])) C.w.o[m.i] = m.o; }
      if (act.tile === m.i) act.wait = 0; break;
    case 'mouths': // where the dungeons open. The host chose the spots; they become part of the made map here too
      if (Array.isArray(m.l)) C.mouthL = m.l.slice(0, 8).filter(Array.isArray);
      if (!host && C.top && Array.isArray(m.l)) { const l = m.l.slice(0, 8).filter(a => Array.isArray(a) && Number.isInteger(a[0]) && Number.isInteger(a[1]) && a[0] > 3 && a[1] > 3 && a[0] < W - 4 && a[1] < H - 4).map(a => [a[0], a[1]]); try { Dungeon.stampMouths(C.top, l); } catch (e) { report(e); } }
      break;
    case 'realm': { // going below, between floors, or back up to the open land
      if (!C.top) break;
      const d = Number.isInteger(m.d) ? m.d : -1, k = m.k | 0; let fw = null;
      if (d >= 0 && Dungeon.DUNGEONS[d]) {
        if (host) { const q = host.player('me'); fw = q && q.realm ? q.realm.w : null; }
        else try {
          fw = Dungeon.floorWorld(Dungeon.makeFloor(C.top.seed, d, k, m.e | 0), C.top.seed);
          for (const c of Array.isArray(m.ch) ? m.ch.slice(0, 3000) : []) if (Array.isArray(c) && Number.isInteger(c[0]) && c[0] >= 0 && c[0] < N) { if (Number.isInteger(c[1]) && c[1] >= 0 && c[1] < 36) fw.g[c[0]] = c[1]; if (c[2] === 0 || (Number.isInteger(c[2]) && OBJ[c[2]])) fw.o[c[0]] = c[2]; }
        } catch (e) { report(e); fw = null; }
        if (!fw) break;
      }
      C.mobs.clear(); C.owls.clear(); C.drops.clear(); for (const q of [...C.ents.keys()]) if (q !== S.k) { C.ents.delete(q); delete S.pos[q]; }
      act.tile = -1; S.boss = null; if (S.chest) { S.chest = null; S.rev.chest++; ui('close', 'chest'); }
      art('reset'); C.w = S.w = fw || C.top; S.realm = fw ? { d, k, name: Dungeon.floorName(d, k) } : null; S.rev.who++;
      if (fw) toast(S.realm.name);
      break; }
    case 'where': { // who is where: dungeon (-1 for the open land) and floor
      const o = {}; for (const a of Array.isArray(m.l) ? m.l.slice(0, 8) : []) if (Array.isArray(a)) o[a[0] | 0] = [Number.isInteger(a[1]) ? a[1] : -1, a[2] | 0];
      S.where = o; S.rev.who++; break; }
    case 'go':
      if (!C.w) break;
      C.x = clamp(num(m.x) || CX + .5, 1, W - 1); C.y = clamp(num(m.y) || CY + .5, 1, H - 1);
      if (!C.ready) { C.ready = true; S.phase = 'play'; S.note = ''; clearTimeout(joinT); } break;
    case 'char':
      if (CLASSES[m.cls]) S.cls = m.cls;
      S.lvl = clamp(m.lvl | 0, 1, MAXLVL); notePlayed(); S.xp = Math.max(0, num(m.xp)); S.pts = Math.max(0, m.pts | 0); S.spts = Math.max(0, m.spts | 0);
      if (four(m.st)) S.st = m.st.map(v => v | 0); if (four(m.sk)) S.sk = m.sk.map(v => clamp(v | 0, 0, 10));
      if (typeof Skills !== 'undefined' && Array.isArray(m.tr) && m.tr.length === 15 && Array.isArray(m.bar)) { // the hero's tree and what sits on the skill buttons
        if (!S.tr) for (const k in cdBy) delete cdBy[k];
        S.tr = m.tr.map(v => clamp(v | 0, 0, Skills.MAX)); S.rs = Math.max(0, m.rs | 0);
        const b = [0, 1, 2, 3].map(n => Number.isInteger(m.bar[n]) && m.bar[n] >= 0 && m.bar[n] < 15 ? m.bar[n] : -1);
        if (b.join() !== S.bar.join()) { S.bar = b; b.forEach((i, n) => { const c = cdBy[i]; S.cd[n + 1] = c ? c[0] : 0; S.cdLen[n + 1] = c ? c[1] : 1; }); }
      }
      recalc(); S.rev.char++; break;
    case 'inv': {
      const o = m.o === 15 ? 15 : 0, l = Array.isArray(m.s) ? m.s : [];
      for (let j = 0; j < 15; j++) S.inv[o + j] = cleanSlot(l[j]);
      if (Array.isArray(m.e)) S.eq = cleanInv(m.e, EQN);
      recalc(); S.rev.inv++; break; }
    case 'chest':
      if (!Number.isInteger(m.i) || m.i < 0) { if (S.chest) { S.chest = null; S.rev.chest++; ui('close', 'chest'); } break; }
      { const o = m.o === 12 ? 12 : 0, l = Array.isArray(m.s) ? m.s : [], first = !S.chest || S.chest.i !== m.i;
        if (first && now - C.chestAt > 5000) { send({ t: 'close' }); break; } // we had already walked away
        if (first) S.chest = { i: m.i, s: emptyInv(CHN) };
        for (let j = 0; j < 12; j++) S.chest.s[o + j] = cleanSlot(l[j]);
        S.rev.chest++; if (first) ui('open', 'chest'); }
      break;
    case 'who':
      S.who = (Array.isArray(m.l) ? m.l : []).slice(0, 8).filter(Array.isArray).map(a => [a[0] | 0, cleanName(a[1], 'Stranger'), clamp(a[2] | 0, 0, 7), CLASSES[a[3]] ? a[3] : PLAYABLE[0], clamp(a[4] | 0, 1, MAXLVL)]);
      for (const e of C.ents.values()) nameEnt(e); S.rev.who++; break;
    case 'say': if (typeof m.m === 'string') { questPaid(m); chat(m.k | 0, m.m.replace(/\p{C}/gu, '').slice(0, 80)); } break;
    case 'vit': {
      S.hp = Math.max(0, num(m.hp)); S.mp = Math.max(0, num(m.mp)); const d = !!m.dead;
      if (d && !S.dead) { S.riseAt = now + DEATH.wait; act.tile = -1; sfx('fall'); if (S.chest) { S.chest = null; S.rev.chest++; ui('close', 'chest'); } }
      S.dead = d; break; }
    case 'ouch': if (sel && sel.k !== 'm' && nearestMob(CLASSES[S.cls].range + 1.5)) sel = null; artText(C.x, C.y, '-' + (m.n | 0), '#ff5a4a'); break;
    case 'got': {
      const x = num(m.x) / 32, y = num(m.y) / 32, named = typeof m.name === 'string' ? m.name.replace(/\p{C}/gu, '').slice(0, 40) : '';
      (Array.isArray(m.l) ? m.l : []).slice(0, 6).forEach(d => { const it = Array.isArray(d) && ITEMS[d[0]]; if (it) artText(x, y, named || `+${d[1] | 0} ${it.name}`, (window.QCOL || [])[clamp(m.q | 0, 0, 3)] || '#e8dcc0'); });
      break; }
    case 'made': { const it = ITEMS[m.id]; if (it && it.coin) { toast(`${m.n | 0} ${it.name.toLowerCase()} in your pouch.`); break; } toast('Made ' + (typeof m.name === 'string' && m.name ? m.name.slice(0, 40) : ((m.n | 0) > 1 ? (m.n | 0) + ' × ' : '') + (it ? it.name : 'something'))); break; }
    case 'put': break;
    case 'duel': { // from: who asks you. with: who you are fighting
      const k = m.k | 0;
      if (m.s === 'ask' && k) { S.duel = { from: k, with: 0 }; }
      else if (m.s === 'on' && k) { S.duel = { from: 0, with: k }; const w = S.who.find(a => a[0] === k); toast(`The duel with ${w ? w[1] : 'your friend'} begins. Nobody dies in a duel.`); }
      else S.duel = null;
      break; }
    case 'msg': if (typeof m.m === 'string') toast(m.m.slice(0, 120)); break;
    case 'full': quit('That world is full.'); break;
    case 'flag': if (m.f === 'boss' || m.f === 'coffer') { flags[m.f] = 1; store.set('flags', flags); } break;
    case 'dr':
      for (const d of Array.isArray(m.l) ? m.l.slice(0, 12) : []) { const s = Array.isArray(d) && cleanSlot(d[3]); if (s && Number.isInteger(d[0])) C.drops.set(d[0], { id: d[0], x: num(d[1]) / 32, y: num(d[2]) / 32, s, mine: d[4] === S.k, tryAt: 0 }); }
      break;
    case 'dx': for (const id of Array.isArray(m.ids) ? m.ids.slice(0, 40) : []) C.drops.delete(id); break;
    case 'fx': for (const e of Array.isArray(m.l) ? m.l.slice(0, 40) : []) if (Array.isArray(e) && typeof e[0] === 'string') { fxHere(e, now); art('fx', e); } break;
  }
}
function toll(at, v) { // one stroke of a church bell: a deep hum and its overtones, dying away
  if (!S.sound) return;
  const c = snd && snd.ctx && snd.ctx.state === 'running' ? snd.ctx : ac; if (!c) return;
  if (c.state !== 'running') { const from = performance.now(); c.resume().then(() => { if (c.state === 'running' && performance.now() - from < 4000) strike(c, at, v); }).catch(() => {}); return; } /* asleep: wake it, ring if that is soon */
  strike(c, at, v);
}
function strike(ac, at, v) {
  const t = ac.currentTime + at, out = ac.createGain(); out.gain.value = v; out.connect(ac.destination);
  [[.5, .2, 3.4], [1, 1, 2.8], [1.2, .6, 2.2], [1.5, .45, 1.9], [2, .7, 1.8], [2.51, .35, 1.2], [3.01, .25, .9], [4, .15, .6]].forEach(([r, a, d]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = 392 * r;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(a * .25, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .05); });
}
function fxHere(e, now) { // the few effects this file reacts to; art.js draws them all
  if (e[0] === 'lvl' && e[1] === S.k) sfx('levelup');
  else if (e[0] === 'sw') { const q = C.ents.get(e[1]), a = num(e[2]) / 100; if (e[1] === S.k) { if (Number.isFinite(a)) C.a = a; } else if (q) q.ta = a; } // my own: face where the aim help sent it
  else if (e[0] === 'bell') { const d = Math.hypot(num(e[1]) / 32 - C.x, num(e[2]) / 32 - C.y), v = d < 14 ? 1 : d < 60 ? .55 : .3; toll(0, v); toll(1.5, v); } // a church bell is rung: two strokes, fainter from far off
}
// what the host says about everyone, ten times a second
function onSnap(s) {
  if (!C || !s || typeof s !== 'object') return;
  if (Number.isFinite(s.tm)) S.t = clamp(s.tm, 0, 1);
  // Below ground, the block that lists me is the one to show. If the snapshot and my place disagree for a moment, wait for the next.
  if (S.town) { try { const was = S.town.near.length; S.town.snap(S.realm ? null : s); if (was || S.town.near.length) S.rev.town++; } catch (e) { report(e); } }
  const below = Array.isArray(s.d) ? s.d.find(b => Array.isArray(b) && Array.isArray(b[2]) && b[2].some(r => Array.isArray(r) && r[0] === S.k)) : null;
  if (!!below !== !!S.realm || (below && (below[0] !== S.realm.d || below[1] !== S.realm.k))) return;
  if (below) s = { p: below[2], m: below[3], o: below[4] };
  const seen = new Set(); let boss = null;
  for (const a of Array.isArray(s.p) ? s.p.slice(0, 8) : []) {
    if (!Array.isArray(a) || !(a[0] | 0)) continue;
    const k = a[0] | 0, x = clamp(num(a[1]) / 32, 0, W), y = clamp(num(a[2]) / 32, 0, H); seen.add(k);
    let e = C.ents.get(k);
    if (!e) { e = { k, x, y, a: num(a[3]) / 10, cls: PLAYABLE[0], col: 0, name: '', lvl: 1, say: '', sayAt: 0, moving: false }; C.ents.set(k, e); nameEnt(e); }
    e.tx = x; e.ty = y; e.ta = num(a[3]) / 10; e.wpn = ITEMS[a[4]] ? a[4] : 0; e.dead = a[5] === 2; e.hp = clamp(num(a[6]), 0, 10);
    if (Math.hypot(e.x - x, e.y - y) > 6) { e.x = x; e.y = y; }
    S.pos[k] = [x, y];
  }
  for (const k of [...C.ents.keys()]) if (!seen.has(k) && k !== S.k) { C.ents.delete(k); delete S.pos[k]; }
  const follow = (map, list, make) => {
    const here = new Set();
    for (const a of Array.isArray(list) ? list.slice(0, 40) : []) {
      if (!Array.isArray(a) || !Number.isInteger(a[0])) continue;
      const v = make(a); if (!v) continue;
      here.add(a[0]); let e = map.get(a[0]);
      if (!e) { e = { id: a[0], x: v.x, y: v.y, moving: false }; map.set(a[0], e); }
      Object.assign(e, v, { x: e.x, y: e.y, tx: v.x, ty: v.y });
      if (Math.hypot(e.x - v.x, e.y - v.y) > 6) { e.x = v.x; e.y = v.y; }
    }
    for (const id of [...map.keys()]) if (!here.has(id)) map.delete(id);
  };
  follow(C.mobs, s.m, a => { const kind = a[1] | 0, d = MOBS[kind]; if (!d) return null; const fl = a[5] | 0, hp = clamp(num(a[4]), 0, 10);
    if (d.boss || d.dboss) boss = { name: d.n, hp };
    return { kind, x: num(a[2]) / 32, y: num(a[3]) / 32, hp, flags: fl, name: d.dboss ? d.n : fl & 1 || d.boss ? mobName(a[0], kind, fl) : '' }; });
  follow(C.owls, s.o, a => ({ x: num(a[1]) / 32, y: num(a[2]) / 32, big: a[3] ? 1 : 0 }));
  const sg = !boss && S.town && !S.realm && S.town.act && S.town.act.sg; // a town's fire under attack is shown where a boss's life is
  if (sg && sg.on) { const t = S.town.towns.get(sg.id); boss = { name: `The fire of ${t ? t.name : 'the town'}, wave ${Math.max(1, sg.wave)} of ${sg.waves}`, hp: sg.hp, fire: 1 }; }
  S.boss = boss;
}

// ---- phones: the page must never zoom. An iPhone ignores the page's own "no zoom" setting, so a quick second tap (which
// would zoom in) and two-finger pinches are stopped here. The second tap still counts as a tap.
{
  const field = t => !!(t && t.closest && t.closest('input, textarea, select, [contenteditable]'));
  let endAt = -1e9, sx = 0, sy = 0, st = 0;
  addEventListener('touchstart', e => { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = e.timeStamp; } }, { passive: true, capture: true });
  addEventListener('touchend', e => {
    const t = e.changedTouches[0], quick = e.timeStamp - endAt < 400; endAt = e.timeStamp;
    if (!quick || e.touches.length || field(e.target) || !e.cancelable) return;
    e.preventDefault();
    if (t && Math.hypot(t.clientX - sx, t.clientY - sy) < 12 && e.timeStamp - st < 600 && e.target && e.target.click) e.target.click();
  }, { passive: false, capture: true });
  for (const n of ['gesturestart', 'gesturechange', 'gestureend']) addEventListener(n, e => e.preventDefault(), { passive: false });
  addEventListener('touchmove', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
  addEventListener('dblclick', e => { if (!field(e.target)) e.preventDefault(); });
  // if the page is zoomed in all the same, put it back: setting the viewport again makes the browser return to full view
  const vv = window.visualViewport, meta = document.querySelector('meta[name=viewport]'); let fixAt = -1e9;
  const unzoom = () => {
    if (!vv || !meta || vv.scale < 1.02 || performance.now() - fixAt < 800) return;
    fixAt = performance.now(); const c = meta.getAttribute('content'); meta.setAttribute('content', c + ', minimum-scale=1'); setTimeout(() => meta.setAttribute('content', c), 80);
  };
  if (vv) { vv.addEventListener('resize', unzoom); addEventListener('touchend', () => setTimeout(unzoom, 350), { passive: true }); }
}

// ---- hands: keys, mouse and touch ----
const keys = new Set(), ptr = { x: 0, y: 0, down: false, mouse: false, at: -1e9, hold: -1, tid: -1, downAt: 0, placed: -1 }; // hold: the tile a finger is pressed on, for as long as it stays down
const act = { tile: -1, prog: 0, wait: 0, done: false, noAt: -1e9, hintAt: -1e9, was: false };
let sel = null; // what the player chose with a tap or click: { k: 'm' monster | 'n' villager | 't' tile, id or i, o, w, auto }
let dpr = 1;
const typing = () => { const e = document.activeElement; return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.isContentEditable); };
const busy = () => !!ui('isOpen');
const playing = () => S.phase === 'play' && C && C.ready;
addEventListener('keydown', e => {
  if (!playing() || typing() || e.ctrlKey || e.metaKey || e.altKey || busy()) return;
  const k = e.code;
  if (k === 'Space' || k.startsWith('Arrow')) e.preventDefault();
  keys.add(k); if (e.repeat) return;
  if (k === 'KeyQ') cast(1); else if (k === 'KeyE') cast(2); else if (k === 'KeyR') cast(3); else if (k === 'KeyT') cast(4); else if (k === 'KeyZ') ui('horn'); else if (k === 'Tab') { e.preventDefault(); selNext(); } else if (k === 'KeyF') use(0); else if (k === 'KeyG') use(1); else if (k === 'KeyV') use(2); else if (/^Digit[1-8]$/.test(k)) hold(+k[5] - 1);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); ptr.down = false; ptr.hold = -1; });
const pxy = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; };
const pick = (x, y) => art('pick', x, y) || { mob: 0, drop: 0, i: -1 };
cv.addEventListener('pointerdown', e => {
  if (!playing() || S.dead) return;
  [ptr.x, ptr.y] = pxy(e);
  if (e.pointerType === 'mouse') {
    ptr.mouse = true; ptr.at = performance.now();
    if (e.button === 2) useAt(pick(ptr.x, ptr.y).i);
    else if (e.button === 0) { const p = pick(ptr.x, ptr.y), n = folkAt(p); if (clickAt(p)) return; if (n) talk(n); else if (!p.mob && p.i >= 0 && reach(p.i) && usableAt(p.i) && !heldTool()) sendUse(p.i); else { ptr.down = true; ptr.downAt = performance.now(); ptr.placed = -1; const job = heldJob(); if (job === 'build') buildAt(p.i); else if (job && p.i >= 0 && !reach(p.i)) say('Too far away. Walk closer.'); } }
  } else { ptr.mouse = false; ptr.hold = -1; ptr.tid = e.pointerId; ptr.downAt = performance.now(); tapAt(ptr.x, ptr.y); }
});
cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { [ptr.x, ptr.y] = pxy(e); ptr.mouse = true; ptr.at = performance.now(); } });
// Gathering takes a press that is held: letting go stops the work and loses what was done. A quick tap or click only says so.
const holdHint = () => {}; // a quick tap chooses the thing and the big button names its work, so nothing needs saying
addEventListener('pointerup', e => { if (e.pointerType === 'mouse') { if (e.button === 0 && ptr.down) { holdHint(); ptr.down = false; } } else if (e.pointerId === ptr.tid && ptr.hold >= 0) { holdHint(); ptr.hold = -1; } });
addEventListener('pointercancel', e => { if (e.pointerType !== 'mouse' && e.pointerId === ptr.tid) ptr.hold = -1; });
cv.addEventListener('contextmenu', e => e.preventDefault());

const tileXY = i => [i % W + .5, Math.floor(i / W) + .5];
const reach = i => { const [x, y] = tileXY(i); return Math.hypot(x - C.x, y - C.y) < REACH + .5; };
const heldItem = () => { const s = S.inv[S.held]; return s ? ITEMS[s[0]] : null; };
const heldTool = () => { const it = heldItem(); return !!(it && it.tool); };
// A tool or a building material in the hand: a tap or click on the world does that thing's job and never attacks.
// The attack and skill buttons and their keys fight as always.
const heldJob = () => { const it = heldItem(); return !it ? '' : it.tool ? 'tool' : it.place || it.floor !== undefined ? 'build' : ''; };
const roomAt = (it, i) => { // may the held thing be set down on this tile
  const o = C.w.o[i], g = C.w.g[i];
  if (it.floor !== undefined) return !((o && OBJ[o] && OBJ[o].solid) || g === it.floor || g === G.FLOOR || g === G.PATH);
  return !((o && o !== O.TALL && o !== O.FLOWER) || isWater(g));
};
const say = m => { const now = performance.now(); if (now - act.noAt > 2500) { act.noAt = now; toast(m); } }; // not said over and over
function buildAt(i) { // set the held building material down on one tile
  const it = heldItem(); if (i < 0 || !it) return;
  if (!reach(i)) return say('Too far away. Walk closer.');
  if (!roomAt(it, i)) return say('There is no room there.');
  send({ t: 'place', s: S.held, i }); ptr.placed = i;
}
const angTo = (x, y) => Math.atan2(y - C.y, x - C.x);
const CONE = Math.PI / 4; // the attack button looks this far to each side of where the hero faces: 90 degrees in all (Nick)
function nearestMob(r, face) { // with a facing, only what stands in that cone
  const now = performance.now(), sees = t => face === undefined || adiff(angTo(t.x, t.y), face) <= CONE; let best = null, bd = r;
  if (C.prefer && now - C.preferAt < 6000) { const m = C.mobs.get(C.prefer); if (m && Math.hypot(m.x - C.x, m.y - C.y) < r + 1 && sees(m)) return m; }
  for (const m of C.mobs.values()) { const d = Math.hypot(m.x - C.x, m.y - C.y); if (d < bd && sees(m)) { bd = d; best = m; } }
  const rv = S.duel && S.duel.with ? C.ents.get(S.duel.with) : null; // a duel partner counts as a target too
  if (rv && !rv.dead && Math.hypot(rv.x - C.x, rv.y - C.y) < bd && sees(rv)) best = rv;
  return best;
}
function mobBy(x, y, r) { // the monster nearest a spot in the world, within r tiles
  let best = null, bd = r;
  for (const m of C.mobs.values()) { const d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; best = m; } }
  return best;
}
function aim() { // where an attack goes when nothing says otherwise
  // A mouse aims by hand while it is in use: at the monster nearest the pointer, or else where it points. A mouse left
  // lying still, a keyboard and a touch screen aim at the nearest monster. The host then leads the target (assist in game.js).
  const now = performance.now(), live = ptr.mouse && (ptr.down || now - ptr.at < 4000), w = ptr.mouse ? art('toWorld', ptr.x, ptr.y) : null, ok = w && Number.isFinite(w[0]);
  if (live && ok) { const m = mobBy(w[0], w[1], 1.8); return m ? angTo(m.x, m.y) : angTo(w[0], w[1]); }
  const m = nearestMob(CLASSES[S.cls].range + 1.5); return m ? angTo(m.x, m.y) : ok ? angTo(w[0], w[1]) : C.a;
}
function tryAtk(a) {
  const now = performance.now(); if (now < S.cd[0] || now < C.gcd) return;
  S.cdLen[0] = S.c.atk * 1000; S.cd[0] = now + S.cdLen[0]; C.a = a; C.atkAt = now; send({ t: 'atk', s: 0, a: +a.toFixed(2) });
}
function cast(s) {
  if (!playing() || S.dead) return;
  const now = performance.now();
  if (!s) { const m = nearestMob(CLASSES[S.cls].range); if (m && !ptr.mouse) return tryAtk(angTo(m.x, m.y)); tryAtk(aim()); return; }
  if (S.tr && typeof Skills !== 'undefined') return castTree(s, now);
  const sk = CLASSES[S.cls].skills[s - 1]; if (!sk || sk.passive) return;
  if (!S.sk[s - 1]) return toast(S.lvl < sk.lvl ? `${sk.n} opens at level ${sk.lvl}.` : `Spend a skill point on ${sk.n} in Hero.`);
  if (now < S.cd[s] || now < C.gcd) return;
  if (S.mp < sk.mp) return toast('Not enough mana.');
  const a = aim(); S.cdLen[s] = sk.cd * 1000; S.cd[s] = now + S.cdLen[s]; C.gcd = now + 250; C.a = a; C.atkAt = now; act.tile = -1;
  send({ t: 'atk', s, a: +a.toFixed(2) });
}
function castTree(s, now) { // a skill button with the trees: the skill is whatever the player put on that button (S.bar)
  const i = S.bar[s - 1], sk = Skills.TREES[S.cls].skills[i];
  if (!sk) return toast('That button is empty. Open Hero to put a skill on it.');
  if (!S.tr[i]) return toast(Skills.why(S, i) || `Spend a skill point on ${sk.n} in Hero.`);
  if (now < S.cd[s] || now < C.gcd) return;
  if (S.mp < sk.mp) return toast('Not enough mana.');
  const a = sk.move ? (C.moving && Number.isFinite(C.mva) ? C.mva : C.a) : aim(); // a skill that moves the hero goes the way they walk, not at the nearest monster
  S.cdLen[s] = sk.cd * 1000; S.cd[s] = now + S.cdLen[s]; cdBy[i] = [S.cd[s], S.cdLen[s]]; C.gcd = now + 250; C.a = a; C.atkAt = now; act.tile = -1;
  send({ t: 'atk', s, a: +a.toFixed(2) });
}
// gathering: stand by a thing and keep a finger or the mouse button held on it for as long as it takes
function startWork(i) { if (act.tile !== i) { act.tile = i; act.prog = 0; act.wait = 0; } act.done = false; }
function frontTile(solid) { // the first tile ahead that the player is not standing in
  const r = .3;
  for (let d = .7; d < 2.4; d += .15) {
    const tx = Math.floor(C.x + Math.cos(C.a) * d), ty = Math.floor(C.y + Math.sin(C.a) * d);
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return -1;
    const over = C.x + r > tx && C.x - r < tx + 1 && C.y + r > ty && C.y - r < ty + 1;
    if (solid ? !over : tx !== Math.floor(C.x) || ty !== Math.floor(C.y)) return at(tx, ty);
  }
  return -1;
}
function work(dt, now, held) {
  const i = act.tile; if (i < 0) return null;
  if (!held || !reach(i)) { act.tile = -1; return null; }
  const pl = plan(C.w, S.inv, S.held, i);
  if (!pl.time || (act.done && now >= act.wait)) { act.tile = -1; return null; }
  const [tx, ty] = tileXY(i); C.a = angTo(tx, ty); C.atkAt = now;
  if (now >= act.wait && !act.done) {
    if ((act.prog += dt) >= pl.time) { send({ t: 'hit', i }); act.wait = now + 800; act.prog = 0; act.done = true; }
  }
  return { i, prog: act.done ? 1 : clamp(act.prog / pl.time, 0, 1) };
}
const vigil = i => !!(S.town && !S.realm && C.w.o[i] === O.LANTERN && S.town.fireAt(i)); // a town's fire can be used: it shows the town sheet
// A church (60 its middle, 61 its walls): the tile of its middle, the town whose bell can be rung there now, and whether this host says so at all.
const churchBell = i => { const o = C.w.o[i]; if (o !== 60 && o !== 61) return null; let c = i; if (o === 61) { c = -1; const x = i % W, y = Math.floor(i / W); for (let dy = -1; dy <= 1 && c < 0; dy++) for (let dx = -1; dx <= 1; dx++) { const j = at(x + dx, y + dy); if (x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H && C.w.o[j] === 60) { c = j; break; } } if (c < 0) return null; }
  const a = S.town && !S.realm && S.town.act, l = a && a.v2 ? a.towns : []; return { c, t: l.find(t => t.rb === c) || null, known: l.some(t => t.rb !== undefined) }; };
const usableAt = i => { const k = churchBell(i); return k ? !!k.t || !k.known : USABLE.has(C.w.o[i]) || vigil(i); }; // a church is only there to ring its bell
function talk(n) { if (n) { send({ t: 'talk', n: n.id }); } }
function sendUse(i) { const k = churchBell(i); if (k && k.t) { send({ t: 'abell', id: k.t.id }); return; } if (C.w.o[i] === O.CHEST) C.chestAt = performance.now(); send({ t: 'use', i }); }
function placeTile() { // where the held thing would go
  const it = heldItem(); if (!it || !(it.place || it.floor !== undefined)) return -1;
  const i = ptr.mouse && C.hov >= 0 && reach(C.hov) ? C.hov : frontTile(!!(it.place && OBJ[it.place].solid));
  if (i < 0) return -1;
  if (it.place === 60) { const c = churchSpot(i); return c[1] ? c[0] : -1; }
  return roomAt(it, i) ? i : -1;
}
function churchSpot(i) { // a church covers three tiles by three: its middle, and whether all nine are clear
  const it = heldItem(), c = typeof Act !== 'undefined' && Act.churchC ? Act.churchC(C.x, C.y, i) : i, x = c % W, y = Math.floor(c / W); let ok = true;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (x + dx < 0 || y + dy < 0 || x + dx >= W || y + dy >= H || !roomAt(it, at(x + dx, y + dy))) ok = false;
  return [c, ok];
}
function useAt(i) { // right click on one tile
  if (i < 0 || !reach(i)) return;
  if (usableAt(i)) return sendUse(i);
  const it = heldItem(); if (!it) return;
  if (it.place || it.floor !== undefined) send({ t: 'place', s: S.held, i }); else if (it.food || it.pot || it.scroll) send({ t: 'eat', s: S.held });
}
// ---- choosing (Nick, 2026-12-31): one tap or click chooses a monster, a villager, a rock, a tree, a door, a building.
// The yellow square marks it. The big button and Space then do what fits it, held or pressed once; with nothing chosen they attack.
// Nothing is ever chosen for the player except by Tab: the button never works on whatever happens to be nearest.
const WORK = { axe: 'Chop', pick: 'Mine', shovel: 'Dig' };
const canSel = i => i >= 0 && (usableAt(i) || (!!C.w.o[i] && !!OBJ[C.w.o[i]] && OBJ[C.w.o[i]].hard !== Infinity)); // things, not bare ground: a shovel digs as before
const DOORS = o => o === O.DOOR || o === O.DOOROPEN;
const choose = s => { sel = s; s.w = C.w; if (s.k === 't') s.o = C.w.o[s.i]; act.tile = -1; };
const selMob = () => sel && sel.k === 'm' ? C.mobs.get(sel.id) || null : null;
const selFolk = () => sel && sel.k === 'n' && S.town && !S.realm ? S.town.near.find(q => q.id === sel.id) || null : null;
const selXY = () => { if (!sel) return null; if (sel.k === 't') return tileXY(sel.i); const e = sel.k === 'm' ? selMob() : selFolk(); return e ? [e.x, e.y] : null; };
function selCheck() { // let go of what is gone, changed or far behind
  if (!sel) return;
  const p = S.dead || sel.w !== C.w ? null : selXY();
  if (!p || Math.hypot(p[0] - C.x, p[1] - C.y) > 14) return void (sel = null);
  if (sel.k === 't' && (!canSel(sel.i) || (C.w.o[sel.i] !== sel.o && !(DOORS(sel.o) && DOORS(C.w.o[sel.i]))))) sel = null;
}
function selWord() { // the word on the big button; '' when it attacks
  if (!sel || sel.k === 'm') return '';
  if (sel.k === 'n') return 'Talk';
  const i = sel.i; if (usableAt(i) && !heldTool()) return tileWord(i).replace(/ (door|chest)$/, '');
  const d = OBJ[C.w.o[i]]; return !d ? 'Dig' : d.built ? 'Take down' : d.tool ? WORK[d.tool] || 'Work' : 'Gather';
}
function selDo(edge, now) { // the big button or Space with something chosen; edge: the press has only just begun
  if (sel.k === 'm') { const m = selMob(); act.tile = -1; C.prefer = m.id; C.preferAt = now; return tryAtk(angTo(m.x, m.y)); }
  if (sel.k === 'n') { if (!edge) return; const n = selFolk(); return Math.hypot(n.x - C.x, n.y - C.y) <= TOWN.T.TALK ? talk(n) : say('Too far away. Walk closer.'); }
  const i = sel.i;
  if (!reach(i)) { act.tile = -1; return say('Too far away. Walk closer.'); }
  if (usableAt(i) && !heldTool()) { if (edge) sendUse(i); return; }
  const pl = plan(C.w, S.inv, S.held, i);
  if (pl.time) return startWork(i); // only while the button stays down, like a finger held on the thing: letting go loses the work, so nothing breaks by accident (Nick)
  if (edge && pl.no) toast(pl.no);
}
function selTap(p, hit) { // a tap or click on the world: true when it was used up by choosing
  if (heldJob() === 'build') return false; // with a building piece in hand a tap sets it down, as before
  const n = p.folk && S.town && !S.realm ? S.town.near.find(q => q.id === p.folk) : null;
  if (n) { if (sel && sel.k === 'n' && sel.id === n.id) { if (Math.hypot(n.x - C.x, n.y - C.y) <= TOWN.T.TALK) talk(n); else say('Too far away. Walk closer.'); } else choose({ k: 'n', id: n.id }); return true; }
  if (hit) { if (!(sel && sel.k === 'm' && sel.id === hit.id)) choose({ k: 'm', id: hit.id }); return heldJob() === 'tool'; } // and the tap strikes at it, as before, unless a tool is in hand
  const i = p.i;
  if (canSel(i)) {
    const same = sel && sel.k === 't' && sel.i === i; if (!same) choose({ k: 't', i });
    if (usableAt(i) && !heldTool()) { if (same) { if (reach(i)) sendUse(i); else say('Too far away. Walk closer.'); } return true; } // a second tap on it does it
    return !reach(i); // a thing to work on: within reach, a press that stays down still works on it at once
  }
  if (sel) { sel = null; return true; } // a tap on bare ground lets go
  return false;
}
const clickAt = p => selTap(p, p.mob && C.mobs.has(p.mob) ? C.mobs.get(p.mob) : null);
function selNext() { // Tab: the next thing within reach, monsters first, then villagers, then things to use or work on
  if (!playing() || S.dead) return;
  const l = [], cx = Math.floor(C.x), cy = Math.floor(C.y), R = CLASSES[S.cls].range + 1.5;
  for (const m of C.mobs.values()) { const d = Math.hypot(m.x - C.x, m.y - C.y); if (d < R) l.push({ d: d - 100, s: { k: 'm', id: m.id }, key: 'm' + m.id }); }
  if (S.town && !S.realm) for (const n of S.town.near) { const d = Math.hypot(n.x - C.x, n.y - C.y); if (d <= TOWN.T.TALK) l.push({ d: d - 50, s: { k: 'n', id: n.id }, key: 'n' + n.id }); }
  for (let ty = cy - 2; ty <= cy + 2; ty++) for (let tx = cx - 2; tx <= cx + 2; tx++) { if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue; const i = at(tx, ty); if (canSel(i) && reach(i) && (C.w.o[i] || usableAt(i))) l.push({ d: Math.hypot(tx + .5 - C.x, ty + .5 - C.y), s: { k: 't', i }, key: 't' + i }); }
  if (!l.length) { sel = null; return; }
  l.sort((a, b) => a.d - b.d); const cur = sel ? sel.k + (sel.k === 't' ? sel.i : sel.id) : '', at0 = l.findIndex(e => e.key === cur);
  choose(l[(at0 + 1) % l.length].s);
}
// Every action in reach, nearest first. The Use button and F do the first, G the second, V the third (S.acts for the screens).
const ACTKEYS = 'FGV';
let acts = [];
const tileWord = i => { const o = C.w.o[i], k = churchBell(i); return k && k.t ? 'Ring bell' : vigil(i) ? 'Town' : o === O.KINGSTONE ? 'Touch the stone' : o === O.WAY ? 'Step through' : o === O.DOOROPEN ? 'Close door' : o === O.DOOR ? 'Open door' : o === O.CHEST ? 'Open chest' : o === O.BED || o === O.ROLL ? 'Rest' : o === O.COFFER ? 'Loot' : o === O.MOUTH ? 'Descend' : o === O.DDOWN ? 'Go down' : o === O.DUP ? 'Go up' : o === O.DFONT ? 'Drink' : o === O.DSEAL ? 'Sealed' : 'Open'; };
function findActs() {
  if (!playing() || S.dead) return [];
  const near = [];
  if (S.town && !S.realm) for (const n of S.town.near) { const d = Math.hypot(n.x - C.x, n.y - C.y); if (d <= 2.2) near.push({ id: 'n' + n.id, sc: d, w: 'Talk', to: n.name || '', n: n.id }); } // only villagers you stand by, so building near the folk still works
  const cx = Math.floor(C.x), cy = Math.floor(C.y);
  for (let ty = cy - 2; ty <= cy + 2; ty++) for (let tx = cx - 2; tx <= cx + 2; tx++) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H || !usableAt(at(tx, ty))) continue;
    const dx = tx + .5 - C.x, dy = ty + .5 - C.y, dist = Math.hypot(dx, dy); if (dist > 2.2) continue;
    const i = at(tx, ty), w = tileWord(i), k = churchBell(i), id = 't' + (k ? k.c : i) + w, sc = dist + adiff(Math.atan2(dy, dx), C.a) * .5, was = k && near.find(e => e.id === id); // a church is one thing, whichever of its tiles is near
    if (was) { if (sc < was.sc) { was.sc = sc; was.i = i; } } else near.push({ id, sc, w, i });
  }
  near.sort((p, q) => p.sc - q.sc);
  const it = heldItem(), hw = !it ? '' : it.pot ? 'Drink' : it.food ? 'Eat' : it.scroll ? 'Read' : it.place || it.floor !== undefined ? 'Place' : '';
  const list = near.slice(0, hw ? ACTKEYS.length - 1 : ACTKEYS.length); if (hw) list.push({ id: 'h' + hw, w: hw, held: 1 });
  // the same actions keep the order they had, so a button does not move under a finger while the hero stands and turns
  if (list.length === acts.length && list.every(x => acts.some(y => y.id === x.id))) return acts.map(y => list.find(x => x.id === y.id));
  return list;
}
function use(k) { // the Use buttons and the F, G and V keys
  if (!playing() || S.dead) return;
  acts = findActs(); const a = acts[Number.isInteger(k) && k > 0 ? k : 0]; if (!a) return;
  if (a.n !== undefined) { const n = S.town && S.town.near.find(q => q.id === a.n); return n ? talk(n) : undefined; }
  if (a.i !== undefined) return usableAt(a.i) ? sendUse(a.i) : undefined;
  const it = heldItem(); if (!it) return;
  if (it.food || it.pot || it.scroll) return send({ t: 'eat', s: S.held });
  const i = placeTile(); if (i >= 0) send({ t: 'place', s: S.held, i }); else if (it.place || it.floor !== undefined) toast('There is no room there.');
}
const folkAt = p => { const n = p && p.folk && S.town ? S.town.near.find(q => q.id === p.folk) : null; return n && Math.hypot(n.x - C.x, n.y - C.y) <= TOWN.T.TALK ? n : null; }; // a villager under the pointer, if close enough to speak to
function tapAt(px, py) { // a finger on the world
  const p = pick(px, py), now = performance.now();
  const who = folkAt(p); if (who) return talk(who);
  const w = art('toWorld', px, py), wok = w && Number.isFinite(w[0]), job = heldJob();
  const hit = job ? null : p.mob && C.mobs.has(p.mob) ? C.mobs.get(p.mob) : wok ? mobBy(w[0], w[1], 1.2) : null; // a finger near a monster counts as on it
  if (selTap(p, hit || (job === 'tool' && p.mob && C.mobs.get(p.mob)) || null)) return;
  if (hit) { C.prefer = hit.id; C.preferAt = now; return tryAtk(angTo(hit.x, hit.y)); }
  const i = p.i;
  if (job === 'build') return i >= 0 && reach(i) && usableAt(i) ? sendUse(i) : buildAt(i); // a door or chest still opens; anywhere else the thing is set down
  if (job && i >= 0 && !reach(i)) return say('Too far away. Walk closer.');
  if (i >= 0 && reach(i)) {
    const o = C.w.o[i];
    if (usableAt(i) && !heldTool()) return sendUse(i);
    const pl = plan(C.w, S.inv, S.held, i);
    if (pl.time) { ptr.hold = i; return startWork(i); } // worked on while the finger stays down
    if (pl.no && o !== O.COFFER) return toast(pl.no);
  }
  if (!job && wok) tryAtk(angTo(w[0], w[1]));
}
function hold(i) {
  if (!playing() || !Number.isInteger(i) || i < 0 || i >= HOT) return;
  const s = S.inv[i], it = s && ITEMS[s[0]];
  if (i === S.held && it && (it.food || it.pot || it.scroll)) send({ t: 'eat', s: i }); else { S.held = i; act.tile = -1; }
}
function usableWord() { // also keeps S.acts, the whole list
  acts = findActs();
  const sig = acts.map(a => a.id + (a.to || '')).join('|'); if (sig !== C.actSig) { C.actSig = sig; S.acts = acts.map((a, k) => ({ w: a.w, to: a.to || '', key: ACTKEYS[k] })); }
  const a = acts[0]; S.talkTo = a && a.n !== undefined ? { id: a.n, name: a.to } : null;
  return a ? a.w.replace(/ (door|chest)$/, '') : '';
}
function hint() {
  if (S.realm) return '';
  if (S.pts || S.spts) return 'You have points to spend. Open Hero.';
  const has = k => countOf(S.inv, I[k]) > 0, tool = t => S.inv.some(s => s && ITEMS[s[0]].tool === t);
  if (S.world && S.world.wild) { // the new start: there is no town until the players light its fire, and no workshop until they build one
    const n = k => countOf(S.inv, I[k]), first = 'Gather fallen branches, flint and dry grass. They lie all around you.';
    const A1 = S.town && S.town.act && REG ? S.town.act : null;
    if (!(S.town && (A1 ? A1.towns.length : S.town.towns.has(0)))) {
      if (has('hearth')) return 'Put the Campfire in your belt and set it down where your town should stand.';
      if (!tool('axe')) return has('stick') && has('pebble') && has('fibre') ? 'Open Craft and make a flint axe.' : first;
      return n('log') >= 3 && n('stick') >= 4 && n('pebble') >= 2 ? 'Open Craft and make a Campfire.' : 'A Campfire takes 3 timber, 4 sticks and 2 flint. Fell a tree with your axe.';
    }
    if (!tool('axe')) return has('stick') && has('pebble') && has('fibre') ? 'Open Craft and make a flint axe.' : first;
    if (!tool('pick')) return 'Make a workbench from planks, set it down near the fire, and craft a flint pick there.';
    if (A1) { const g = S.town.goal()[0]; return g && !g.done ? g.title + '. ' + g.line : ''; } // an act world: what the act asks for next
    if (S.lvl < 3) return 'Monsters wait beyond the firelight. They carry gear and potions.';
    if (!flags.coffer) return 'Ruins in the wilds hide an old coffer, and its guardian.';
    return !flags.boss && S.lvl >= 8 ? 'The Hollow King holds court at the far edge of the land.' : '';
  }
  if (!tool('axe')) return has('stick') && has('pebble') && has('fibre') ? 'Open Craft and make a flint axe.' : 'Gather fallen branches, flint and dry grass around the town.';
  if (!tool('pick')) return 'Stand by the workbench in the town workshop and craft a flint pick.';
  if (S.lvl < 3) return 'Monsters wait beyond the braziers. They carry gear and potions.';
  if (!flags.coffer) return 'Ruins in the wilds hide an old coffer, and its guardian.';
  if (!flags.boss && S.lvl >= 8) return 'The Hollow King holds court at the far edge of the land.';
  return '';
}

// ---- one frame of play ----
const R = .28;
const blocked = (x, y) => solidAt(C.w, Math.floor(x - R), Math.floor(y - R)) || solidAt(C.w, Math.floor(x + R), Math.floor(y - R)) || solidAt(C.w, Math.floor(x - R), Math.floor(y + R)) || solidAt(C.w, Math.floor(x + R), Math.floor(y + R));
function step(dt, now) {
  const open = busy(), inp = ui('input') || {}, can = !S.dead && !open;
  // walking
  let mx = num(inp.mx), my = num(inp.my);
  if (can) { mx += (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0); my += (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0); }
  const len = Math.hypot(mx, my); C.moving = false;
  if (can && len > .15) {
    const v = art('dir', mx / len, my / len) || [mx / len, my / len], d = S.c.speed * Math.min(1, len) * dt, free = blocked(C.x, C.y);
    const nx = clamp(C.x + v[0] * d, 1, W - 1); if (free || !blocked(nx, C.y)) C.x = nx;
    const ny = clamp(C.y + v[1] * d, 1, H - 1); if (free || !blocked(C.x, ny)) C.y = ny;
    C.moving = true; C.mva = Math.atan2(v[1], v[0]); if (now - C.atkAt > 350) C.a = C.mva;
  }
  // what the mouse is over
  C.hov = -1; C.hovMob = 0;
  if (ptr.mouse && can) { const p = pick(ptr.x, ptr.y); C.hov = p.i; C.hovMob = p.mob; }
  // fighting and gathering
  if (ptr.hold >= 0 && !(can && reach(ptr.hold) && plan(C.w, S.inv, S.held, ptr.hold).time)) ptr.hold = -1;
  selCheck(); if (!can && sel) sel.auto = false;
  const strike = can && (!!inp.atk || keys.has('Space'));
  if (sel && sel.auto && !strike && !(sel.k === 't' && ptr.hold < 0 && !ptr.down && reach(sel.i) && plan(C.w, S.inv, S.held, sel.i).time)) sel.auto = false;
  const auto = !!(can && sel && sel.auto), held = can && (strike || ptr.down || ptr.hold >= 0 || auto);
  if (held) {
    if (strike && sel) { act.lock = true; selDo(!act.was, now); } // something was chosen on purpose: the button does what fits it
    else if (auto && !strike) startWork(sel.i);
    else if (strike && act.lock) act.tile = -1; // the chosen thing is gone and the button is still down: no swinging until it is pressed again
    else if (strike) { // with nothing chosen the attack button and Space only ever attack: they never gather, dig or pick up
      const face = C.moving ? C.mva : C.a, m = nearestMob(CLASSES[S.cls].range, face); act.tile = -1; tryAtk(m ? angTo(m.x, m.y) : face);
    } else if (ptr.hold >= 0) startWork(ptr.hold);
    else if (ptr.down) {
      const m = C.hovMob && C.mobs.get(C.hovMob), i = C.hov, job = heldJob();
      if (job === 'build') { act.tile = -1; if (i >= 0 && i !== ptr.placed && reach(i) && !usableAt(i) && roomAt(heldItem(), i)) buildAt(i); } // dragging lays a row
      else if (m && !job) { act.tile = -1; tryAtk(angTo(m.x, m.y)); }
      else if (i >= 0 && reach(i) && (C.w.o[i] || job) && plan(C.w, S.inv, S.held, i).time) startWork(i);
      else if (job) act.tile = -1;
      else { act.tile = -1; tryAtk(aim()); }
    }
  }
  act.was = strike; if (!strike) act.lock = false;
  let target = can ? work(dt, now, held) : (act.tile = -1, null), ghost = null;
  if (sel && sel.auto && act.done && !strike) sel.auto = false;
  const sw = selWord(); if (S.sel !== sw) S.sel = sw;
  const it = heldItem();
  if (can && !target) {
    const i = placeTile();
    if (i >= 0) { if (it.place) ghost = { i, o: it.place }; else target = { i, prog: 0 }; }
    else if (it && it.place === 60) { const j = ptr.mouse && C.hov >= 0 && reach(C.hov) ? C.hov : frontTile(true); if (j >= 0) ghost = { i: churchSpot(j)[0], o: 60, no: 1 }; } // no room: the outline shows red
    else if (C.hov >= 0 && reach(C.hov) && C.w.o[C.hov] && !C.hovMob) target = { i: C.hov, prog: 0 };
  }
  // everyone else glides towards where the host last saw them
  const k = 1 - Math.exp(-dt * 14);
  for (const e of C.ents.values()) {
    if (e.k === S.k) continue;
    const dx = e.tx - e.x, dy = e.ty - e.y; e.moving = Math.hypot(dx, dy) > .04; e.x += dx * k; e.y += dy * k;
    let da = (e.ta - e.a) % 6.2832; if (da > 3.1416) da -= 6.2832; else if (da < -3.1416) da += 6.2832; e.a += da * k;
    if (e.say && now - e.sayAt > 5000) e.say = '';
  }
  let mine = C.ents.get(S.k);
  if (!mine) { mine = { k: S.k, name: cleanName(me.name, 'Wanderer'), col: me.col, cls: S.cls, lvl: S.lvl, say: '', sayAt: 0, wpn: S.eq[0] ? S.eq[0][0] : 0, hp: 10, dead: false }; C.ents.set(S.k, mine); nameEnt(mine); }
  mine.x = C.x; mine.y = C.y; mine.a = C.a; mine.moving = C.moving; mine.dead = S.dead; mine.swing = !!target && target.prog > 0; if (mine.say && now - mine.sayAt > 5000) mine.say = '';
  for (const map of [C.mobs, C.owls]) for (const e of map.values()) { const dx = e.tx - e.x, dy = e.ty - e.y; e.moving = Math.hypot(dx, dy) > .04; e.x += dx * k; e.y += dy * k; }
  // a few slower jobs
  if (now - C.slowAt > 150) {
    C.slowAt = now;
    if (!S.dead) for (const d of C.drops.values()) {
      const dist = Math.hypot(d.x - C.x, d.y - C.y);
      if (d.mine) { if (dist > 1.8) d.mine = false; continue; } // what you dropped stays down until you walk away
      if (dist < 1.3 && now > d.tryAt) { d.tryAt = now + 1500; send({ t: 'take', id: d.id }); }
    }
    if (S.chest) { const [x, y] = tileXY(S.chest.i); if (Math.hypot(x - C.x, y - C.y) > REACH + .8) { send({ t: 'close' }); S.chest = null; S.rev.chest++; ui('close', 'chest'); } }
    S.usable = usableWord();
    if (S.town && S.town.talking) { const n = S.town.near.find(q => q.id === S.town.talking.n); if ((!n || Math.hypot(n.x - C.x, n.y - C.y) > TOWN.T.TALK + .8) && now - (C.talkAt || 0) > 1500) { S.town.talking = null; S.rev.town++; ui('close', 'talk'); } }
    if (S.town && S.town.sheet) { const t = S.town.towns.get(S.town.sheet.id); if (!t || Math.hypot(t.x + .5 - C.x, t.y + .5 - C.y) > 6) { S.town.sheet = null; S.rev.town++; ui('close', 'town'); } }
    if (now - C.hintAt > 1000) { C.hintAt = now; S.hint = hint(); }
    if (typeof Act !== 'undefined') { Act.me = [C.x, C.y]; Act.world = { mouths: C.mouthL || [] }; }
  }
  S.x = C.x; S.y = C.y; S.pos[S.k] = [C.x, C.y];
  if (!host && link && now - C.sentAt > 80) { C.sentAt = now; link.setState(myState()); }
  return { now, w: C.w, t: S.t, cam: [C.x, C.y], me: S.k, players: [...C.ents.values()], mobs: [...C.mobs.values()], owls: [...C.owls.values()], drops: [...C.drops.values()], target, ghost, sel: selXY(),
    folk: S.town && !S.realm ? S.town.near : [], vigils: S.town && !S.realm ? [...S.town.towns.values()].filter(t => !t.fixed || t.hearth).map(t => t.y * W + t.x) : [],
    units: S.town && !S.realm && S.town.units || [], beacons: S.town && !S.realm && S.town.act ? S.town.act.beacons : [], siege: siegeAt(), seals: S.town && S.town.act ? [0, 1, 2].filter(k => S.town.act.seals & 1 << k).length : 0,
    hearth: S.town && !S.realm ? [...S.town.towns.values()].filter(t => t.hearth).map(t => t.y * W + t.x).concat(-1)[0] : -1, // the fire of the town the players founded
    reach: lightReach(it) };
}
// With a road beacon in hand: every light a new beacon may start from (placed beacons, towns that have grown), and how far it carries.
function lightReach(it) {
  const a = it && typeof Act !== 'undefined' && it.place === O.BEACON && S.town && !S.realm && S.town.act; if (!a) return null;
  const l = (a.beacons || []).map(i => [i % W + .5, Math.floor(i / W) + .5]);
  for (const t of a.towns || []) if (t.size > 0) { const q = S.town.towns.get(t.id); if (q) l.push([Math.floor(q.x) + .5, Math.floor(q.y) + .5]); }
  return { r: Act.A.STEP, l };
}
const siegeAt = () => { const a = S.town && !S.realm && S.town.act, g = a && a.sg && a.sg.on ? S.town.towns.get(a.sg.id) : null; return g ? { x: g.x, y: g.y, hp: a.sg.hp } : null; };
let demo = null, last = performance.now(), drawnAt = 0;
// Behind the opening screens and behind an open page (bag, map, talk) little moves, so the world is painted 30 times a second there, not 60: phones ran hot.
// The game itself (step) and the screens still run every frame.
// Cool mode (a switch beside Sounds, off unless the player turns it on): 30 pictures a second everywhere and a slightly softer picture, for phones that run hot.
const calm = () => S.cool || !playing() || busy();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
  let view;
  if (playing()) { try { view = step(dt, now); } catch (e) { report(e); } }
  if (!view && W !== 144 && (host || (C && C.w))) { ui('frame', now); return; } // an act world is being opened: its larger map must not be swapped for the menu's
  if (!view) { // the menu looks out over a quiet stretch of the wilds at dusk
    if (!demo || W !== 144) { demo = makeWorld(777); art('reset'); } // and puts the map's size back after an act world
    view = { now, w: demo, t: .6, cam: [CX + Math.cos(now / 23000) * 7, CY + Math.sin(now / 23000) * 7], me: 0, players: [], mobs: [], owls: [], drops: [], target: null, ghost: null };
  }
  if (!calm() || now - drawnAt > 29) { drawnAt = now; art('draw', ctx, view); }
  ui('frame', now);
}
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, S.cool ? 1.5 : 2);
  const w = Math.max(1, Math.round(innerWidth * dpr)), h = Math.max(1, Math.round(innerHeight * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  art('resize', w, h, dpr);
}
addEventListener('resize', resize);
addEventListener('visibilitychange', () => { if (document.hidden) { keys.clear(); ptr.down = false; ptr.hold = -1; if (host && host.dirty) saveNow(); } });
addEventListener('pagehide', () => { if (host) saveNow(); });

// ---- what the screens call ----
let share = null, shareS = null;
// ---- moving a world to the server, and bringing a copy back ----
// Each returns a Promise of one sentence to show. The key is the one the server's keeper chose; it is kept on this device once it works.
// Only toServer and fromServer mark a world this device holds as the server's. Joining never does, so a clash of codes cannot hide a player's own world.
const srvKey = k => { const kept = store.get('srvkey'); return (typeof k === 'string' && k.trim()) || (Array.isArray(kept) && kept[0] === SRV && typeof kept[1] === 'string' ? kept[1] : ''); }; // kept for the server it worked on, never offered to another
const keepKey = k => { store.set('srvkey', [SRV, k]); if (!S.serverKey) listWorlds(); };
const badKey = key => { if (typeof key === 'string' && key.trim()) return 'That is not the server key.'; store.del('srvkey'); listWorlds(); return 'The key kept on this device no longer works. Type the server key again.'; }; // so the screens ask for it again
async function toServer(code, key) {
  if (!SRV) return 'This copy of the game has no server.';
  if (S.phase !== 'menu') return 'Leave the world first.';
  const s = worlds.get(code); if (!s) return 'That world is not on this device.';
  if (onServer.has(code)) return 'That world is already on the server.';
  const k = srvKey(key); if (!k) return 'Type the server key first.';
  const r = await ServerLink.add(SRV, s, k);
  if (r.ok) { keepKey(k); markServer(code, s.name); return 'Moved. Friends can now join ' + cleanName(s.name, 'the world') + ' with the code ' + code + ' at any hour. The copy on this device is kept as it is.'; }
  return r.status === 403 ? badKey(key) : r.status === 429 ? 'Too many wrong keys. Wait a minute and try again.' : r.status === 409 ? 'The server already has a world with the code ' + code + '.'
    : r.status === 413 ? 'That world is too big for the server.' : r.status === 507 ? 'The server holds as many worlds as it may.' : r.status === 0 ? 'The server did not answer. It may be waking: try again in a minute.' : 'The server would not take that world.';
}
async function fromServer(code, key) { // the world as it is on the server now, kept on this device too (for "Save to a file"); it goes on running on the server
  if (!SRV) return 'This copy of the game has no server.';
  if (S.phase !== 'menu') return 'Leave the world first.';
  const k = srvKey(key); if (!k) return 'Type the server key first.';
  let st = 0, s = null;
  try { const r = await fetch(SRV + '/worlds/' + code + '/save', { cache: 'no-store', headers: { 'x-keeper-key': k } }); st = r.status; if (r.ok) s = await r.json(); } catch {}
  if (st === 403) return badKey(key);
  if (st === 429) return 'Too many wrong keys. Wait a minute and try again.';
  if (st === 404) return 'The server has no world with the code ' + code + '.';
  if (!s || s.v !== 2 || s.code !== code || !Number.isFinite(s.seed)) return st ? 'The server did not give that world. Try again in a minute.' : 'The server did not answer. It may be waking: try again in a minute.';
  keepKey(k);
  const own = worlds.get(code); // like loading a file, this never replaces what the device holds with something else or something older
  if (own && own.seed !== s.seed) return 'This device has a different world with the code ' + code + '. It was kept as it is.';
  if (own && own.at > s.at) return 'The copy on this device is newer than the one on the server, so it was kept.';
  keepWorld(s); markServer(code, s.name); return 'A copy of ' + cleanName(s.name, 'the world') + ' as it is now is on this device.';
}
async function offServer(code) { // stop treating a world as the server's, so the copy on this device is played again. The world on the server is not touched.
  if (S.phase !== 'menu') return 'Leave the world first.';
  if (!unmarkServer(code)) return 'That world is not marked as on the server.';
  return worlds.has(code) ? 'This device will open its own copy again. What happened on the server since is not in it.' : 'Forgotten on this device.';
}
window.Game = {
  questXP, // (quest template, level): the experience it pays a hero of that level, for the talk panel
  S,
  call(id, w) { // a town's strike (w 0) or squad (w 1): the strike falls on the nearest monster, or a little way ahead
    if (!playing() || S.dead) return; const m = w ? null : nearestMob(10), x = m ? m.x : C.x + Math.cos(C.a) * 4, y = m ? m.y : C.y + Math.sin(C.a) * 4;
    send({ t: 'acall', id, w: w ? 1 : 0, x, y });
  },
  op(m) { if (!playing() || !m || typeof m !== 'object') return; if (m.t === 'close' && S.chest) { S.chest = null; S.rev.chest++; } send(m); },
  profile(p) {
    if (!p) return;
    if (typeof p.name === 'string') me.name = cleanName(p.name, ''); if (Number.isInteger(p.col)) me.col = clamp(p.col, 0, 7); if (PLAYABLE.includes(p.cls)) me.cls = p.cls;
    store.set('me', me); S.profile = { name: me.name, col: me.col, cls: me.cls }; S.rev.menu++;
  },
  host(code, name) {
    if (S.phase !== 'menu') return;
    awake(true);
    if (code && onServer.has(code)) return startJoin(code); // it runs on the server now; the copy on this device is a keepsake
    if (code && live.some(a => a.code === code)) return startJoin(code); // it is already open on another of your devices
    const s = code ? worlds.get(code) : { v: 2, code: newCode(), name: cleanName(name, 'New world'), seed: rnd(1e9), wild: 4, at: Date.now() }; // wild: the new start (1), and the open map as well (2). There is no town until the players light its fire
    if (s) startHost(s);
  },
  join(code) { if (S.phase === 'menu') { awake(true); startJoin(code); } },
  resume(code) { // Continue: open a saved game as the hero that was played in it
    if (S.phase !== 'menu') return;
    const r = (S.saves || []).find(a => a.code === code); if (!r) return;
    if (r.hero) { me.cls = r.hero.cls; const p = played[code]; if (p && p.cls === r.hero.cls) { if (p.name) me.name = p.name; me.col = p.col; } store.set('me', me); S.profile = { name: me.name, col: me.col, cls: me.cls }; S.rev.menu++; }
    if (r.far) Game.join(code); else Game.host(code);
  },
  forget(code) {
    const away = unmarkServer(code); // forgetting never touches the world on the server
    if (played[code]) { delete played[code]; store.set('played', played); if (!worlds.has(code)) { listWorlds(); return; } }
    if (!worlds.delete(code)) { if (away) listWorlds(); return; }
    store.del('w2.' + code); store.set('list2', (store.get('list2') || []).filter(c => c !== code));
    if (db && uid) db.doc(`data/users/${uid}/${code}`).delete().catch(() => {});
    listWorlds();
  },
  leave() { if (S.phase !== 'menu') quit(''); },
  hold, cast, use, unselect: () => { if (!sel) return false; sel = null; return true; }, backup, restore, toServer, fromServer, offServer,
  duel(k, yes) { if (!playing()) return; send({ t: 'duel', k: k | 0, yes: !!yes }); if (!yes && S.duel && S.duel.from === (k | 0)) S.duel = null; }, // challenge or accept with true; decline or yield with false
  invite() { if (share && shareS) { try { share.set({ open: !shareS.open }); return; } catch (e) { report(e); } } toast('Share this page from Claude, then friends open it and pick your world.'); },
  cool(on) { S.cool = !!on; store.set('cool', S.cool); resize(); S.rev.menu++; },
  sound(on) { S.sound = !!on; store.set('sound', S.sound); if (snd) snd.setSfx(S.sound); S.rev.menu++; },
  music(on) { S.music = !!on; if (snd) snd.setMusic(S.music); S.rev.menu++; },
  update() { // the "Update ready" button: keep the world, then load the newest version. A fresh address is always fetched anew, where a plain reload may bring the old page back.
    try { if (host && host.dirty) saveNow(); } catch (e) { report(e); }
    const v = S.update && S.update.v; if (v) location.replace(location.pathname + '?v=' + encodeURIComponent(v) + location.hash); else location.reload();
  },
  _: { backupText, restoreText, checkUpdate, get C() { return C; }, get host() { return host; }, get link() { return link; }, act, ptr, keys, onMsg, onSnap, lightReach }
};

// ---- a newer version ----
// The website build stamps the page (a meta tag) and keeps the newest stamp in version.json. When the two differ, a newer
// version is out and S.update says so for the main menu's "Update ready" button. Nothing ever reloads by itself.
// The Claude page has no stamp, so none of this runs there.
const BUILD = (() => { try { const m = document.querySelector('meta[name="mattbox-build"]'); return m && m.content || ''; } catch { return ''; } })();
try { if (/^\?v=[\w.:+%-]*$/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash); } catch {} // the address an update left behind, so links made from it stay clean
function checkUpdate() { // resolves to S.update
  if (!BUILD || S.update) return Promise.resolve(S.update);
  return fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => {
    const v = j && typeof j.v === 'string' && /^[\w.:+-]{1,40}$/.test(j.v) ? j.v : '';
    if (v && v !== BUILD && !S.update) { S.update = { v }; S.rev.menu++; }
    return S.update;
  }).catch(() => S.update);
}
const autoCheck = () => { if (!document.hidden) checkUpdate(); };
if (BUILD) { setTimeout(autoCheck, 4000); setInterval(autoCheck, 180000); document.addEventListener('visibilitychange', () => setTimeout(autoCheck, 1500)); }

// ---- start ----
function boot(data) {
  resize(); ui('init'); requestAnimationFrame(frame);
  if (data && data.host && worlds.has(data.host)) startHost(worlds.get(data.host));
  else if (data && data.join) { const go = n => lobby ? startJoin(data.join) : n && setTimeout(go, 500, n - 1); go(20); }
}
const cl = window.claude, hot = cl && cl.hot;
(async () => {
  try { await Art.ready; } catch (e) { report(e); }
  // a new version reloads the page: pick the same world back up
  if (hot && hot.snapshot) hot.snapshot(() => { if (host) { saveNow(); return { host: host.code }; } return session && C && C.ready ? { join: session.code } : {}; });
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
  if (!cl || !cl.use) { netDone = true; S.online = true; if (S.phase === 'menu') { S.note = netNote(); S.rev.menu++; } return; } // on a plain website friends join with the world's code
  cl.use('room').then(r => {
    lobby = r; netDone = true; S.online = !!r; if (S.phase === 'menu') S.note = netNote(); S.rev.menu++;
    if (!r) return;
    r.onPeers(({ peers }) => {
      const seen = new Set(), l = [];
      for (const p of peers) {
        const a = !p.sameTab && p.presence && p.presence.ad;
        if (!a || typeof a !== 'object' || !/^[A-Z]{4}$/.test(a.c) || seen.has(a.c)) continue;
        seen.add(a.c); l.push({ code: a.c, name: cleanName(a.n, 'World'), n: clamp(a.p | 0, 1, 8), host: cleanName(a.h, 'Someone') });
      }
      if (JSON.stringify(l) !== JSON.stringify(live)) { live = l; S.rooms = l; S.rev.menu++; }
    }, () => {});
    if (host && !link) goLive(session);
  });
  cl.use('ui').then(async u => { if (!u || !u.share) return; try { share = await u.share({ at: document.getElementById('share-at') || document.body, change(s) { shareS = s; } }); } catch (e) { report(e); } });
  const [d, u] = await Promise.all([cl.use('db'), cl.use('user')]);
  try { uid = u ? await u.id() : null; } catch { uid = null; }
  db = d; if (uid) listWorlds(); if (!db || !uid) return;
  try { const q = await db.collection('data/users/' + uid).get(); for (const s of q.docs) { try { addWorld(JSON.parse(s.data().j)); } catch {} } listWorlds(); } catch {}
})();
}

// Ceckard Dain's story cards: a screen file, loaded last and only in a page. If it never arrives the game plays on without them.
// (The act 1 movies were loaded here as movie.js, with Dain's voice files set in its onload. They are out of the game for now; the file is kept in the project's notes.)
if (typeof document !== 'undefined' && document.head) { const s = document.createElement('script'); s.src = 'story.js'; document.head.append(s); }
