'use strict';
// The game's screens (the folders still say mattbox): the menu, the HUD, and the tome (bag, chest, crafting, hero sheet, map, pause).
// Owned by the screens thread. The contract with main.js is mattbox-notes/ui-api.md:
// this file reads Game.S, calls Game.*, builds everything inside #ui, and defines one global, UI.
(() => {
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; };
  const svg = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const on = (e, type, fn, opt) => e.addEventListener(type, fn, opt);
  // The name players read is written once, in game.js. It is spelled nowhere in this file.
  const NAME = typeof GAME_NAME === 'string' && GAME_NAME ? GAME_NAME : document.title || 'The game';
  const icon = id => { try { return typeof iconURL === 'function' ? iconURL(id) : 'none'; } catch (e) { return 'none'; } }; // an item the art has no picture for yet shows an empty square, not a broken panel
  const skillIcon = (cls, i) => typeof skillURL === 'function' ? skillURL(cls, i) : 'none';
  // Skill trees (skills.js). Until the game has them, the hero's three first skills are used as before.
  const SKEYS = 'QERT', treeOf = cls => typeof Skills !== 'undefined' && Skills.TREES ? Skills.TREES[cls] || null : null;
  const tree = () => (S && Array.isArray(S.tr) && Array.isArray(S.bar) ? treeOf(S.cls) : null);
  const treeIcon = (cls, i) => (typeof Skills.icon === 'function' && Skills.icon(cls, i)) || 'none';
  function barSkill(s) { // what sits on skill button s (1 to 4): { i, n, mp, lvl, rank }, or null for an empty button
    const T = tree();
    if (T) { const i = S.bar[s - 1], k = i >= 0 ? T.skills[i] : null; return k ? { i, n: k.n, mp: k.mp || 0, lvl: k.lvl, rank: S.tr[i] | 0 } : null; }
    const k = s <= 3 ? CLASSES[S.cls].skills[s - 1] : null; return k ? { i: s - 1, n: k.n, mp: k.mp || 0, lvl: k.lvl, rank: (S.sk && S.sk[s - 1]) | 0 } : null;
  }
  const qcol = q => (typeof QCOL !== 'undefined' && QCOL[q]) || '#ddd2bd';
  const pcol = c => (typeof COLS !== 'undefined' && COLS[c]) || '#bd9750';
  const art = () => typeof Art !== 'undefined' ? Art : null;
  const typing = () => /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '');
  const btn = (cls, text, fn) => { const b = h('button', cls, text); b.type = 'button'; if (fn) on(b, 'click', fn); return b; };
  // a rebuilt list keeps the keyboard focus on the same control
  const refocus = (box, build) => { const f = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.f : null; build(); if (f) { const e = box.querySelector(`[data-f="${f}"]`); if (e && !e.disabled) e.focus({ preventScroll: true }); } };

  let S = null, root, phase = '';
  const K = {};                 // what was last painted, so nothing is repainted without a change
  const MN = {}, HD = {}, TM = {}, PG = {}, BG = {};

  // ================= menu =================
  let prof = { name: '', col: 0, cls: 3 };
  // The way in is a short run of full screens, each a quiet step: the title, the main menu, your hero,
  // then the worlds (or joining a friend). The game's own world turns slowly behind them all.
  const SCREENS = ['title', 'main', 'hero', 'worlds', 'join', 'saves'];
  let scr = 'title', next = 'worlds', begun = false;
  const codeHint = () => S && S.byCode && S.codeHint ? String(S.codeHint).toUpperCase().slice(0, 4) : '';
  function firstTap() {
    // The first tap or key press on the title screen. Browsers only allow sound after a touch,
    // so THIS is where title music can start: main.js may give Game.begin() and it is called once, here.
    if (begun) return; begun = true;
    try { if (typeof Game.begin === 'function') Game.begin(); } catch (e) {}
  }
  function go(name) {
    if (!SCREENS.includes(name)) return; if (name !== 'title') firstTap();
    scr = name; K.vis = null; if (MN.el) MN.el.scrollTop = 0;
    if (document.activeElement && MN.el && MN.el.contains(document.activeElement)) document.activeElement.blur();
  }
  const backFrom = { main: 'title', hero: 'main', worlds: 'hero', join: 'hero', saves: 'main' };
  const backOf = name => name === 'hero' && next === 'worlds' && savesOf().length ? 'saves' : backFrom[name]; // a new world is begun from the list of worlds
  function onward() { // the hero screen's main button
    saveProfile(); const c = codeHint();
    if (next === 'code' && c) Game.join(c); else go(next === 'join' ? 'join' : 'worlds');
  }
  // Sound and music switches. The game keeps the state and saves it; these only ask it to change.
  const hasMusic = () => typeof Game.music === 'function';
  const soundOn = () => typeof S.sound === 'boolean' ? S.sound : typeof Sound !== 'undefined' && Sound && typeof Sound.sfxOn === 'boolean' ? Sound.sfxOn : true;
  const musicOn = () => typeof S.music === 'boolean' ? S.music : typeof Sound !== 'undefined' && Sound ? Sound.musicOn !== false : true;
  const swKey = () => [typeof Game.sound === 'function', soundOn(), hasMusic(), musicOn(), !!S.cool].join();
  function switches(box) { // (re)builds the row of switches in box
    box.textContent = ''; const add = (f, word, onNow, fn) => { const b = btn('u-btn sm u-sw', '', () => { fn(!onNow); K.sw = K.pause = null; }); b.dataset.f = f; b.setAttribute('aria-pressed', onNow); b.setAttribute('aria-label', word + (onNow ? ' on' : ' off')); b.append(h('span', '', word), h('b', '', onNow ? 'On' : 'Off')); box.append(b); };
    if (hasMusic()) add('music', 'Music', musicOn(), v => Game.music(v));
    if (typeof Game.sound === 'function') add('sound', 'Sounds', soundOn(), v => Game.sound(v));
    if (typeof Game.cool === 'function') { add('cool', 'Cool mode', !!S.cool, v => Game.cool(v)); box.append(h('p', 'u-swnote', 'Cool mode draws less often and a little softer, so a phone stays cooler and its battery lasts longer.')); }
    box.hidden = !box.childNodes.length;
  }
  function buildMenu() {
    const menu = MN.el = h('div', 'u-menu'); MN.scr = {}; MN.notes = [];
    const screen = (name, tag) => { const e = h(tag || 'div', 'u-scr u-s-' + name); e.hidden = true; MN.scr[name] = e; menu.append(e); return e; };
    const note = () => { const n = h('p', 'u-note'); n.setAttribute('role', 'status'); MN.notes.push(n); return n; };
    const foot = (...kids) => { const f = h('div', 'u-foot'); f.append(...kids); return f; };
    const back = name => { const b = btn('u-btn u-back', 'Back', () => go(backOf(name))); b.dataset.f = 'back'; return b; };
    const mark = () => { const m = h('header', 'u-title'); const t = h('h1', '', NAME); t.style.setProperty('--n', Math.max(6, NAME.length)); m.append(h('i', 'u-orn'), t, h('p', '', 'Gather, build, and hold back the dark with friends.')); return m; };

    // ---- 1. the title: the whole screen is the button ----
    const t = screen('title'); t.setAttribute('role', 'button'); t.tabIndex = 0; MN.invited = h('p', 'u-invited'); MN.invited.hidden = true; MN.press = h('span', 'u-press');
    const tm = mark(); tm.classList.add('big'); t.append(tm, MN.invited, MN.press);
    on(t, 'click', () => { const c = codeHint(); firstTap(); if (c) { next = 'code'; go('hero'); } else go('main'); });

    // ---- 2. the main menu ----
    const m = screen('main'); MN.nav = h('nav', 'u-nav2'); MN.nav.setAttribute('aria-label', 'Main menu'); MN.sw = h('div', 'u-switches'); m.append(mark(), MN.nav, MN.sw, note());

    // ---- 3. your hero, standing with the others ----
    const hs = screen('hero'), stage = MN.classes = h('div', 'u-stage'); stage.setAttribute('role', 'radiogroup'); stage.setAttribute('aria-label', 'Calling'); MN.arch = [];
    PLAYABLE.forEach((cls, n) => {
      const C = CLASSES[cls], b = btn('u-arch', '', () => { prof.cls = cls; saveProfile(); paintProfile(); }), cv = h('canvas'), tt = PLAYABLE.length > 1 ? n / (PLAYABLE.length - 1) : .5, depth = Math.sin(Math.PI * tt);
      cv.width = 192; cv.height = 240; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `${C.name}, ${C.role}`); b.style.setProperty('--x', (13 + 74 * tt).toFixed(1) + '%'); b.style.setProperty('--d', depth.toFixed(3));
      b.append(h('i', 'u-shade'), cv, h('b', '', C.name)); stage.append(b); MN.arch.push({ b, cv, cls });
    });
    const you = h('section', 'u-plate u-card'); MN.hname = h('h2'); MN.hrole = h('p', 'u-role');
    const nf = h('label', 'u-field'); MN.name = h('input'); Object.assign(MN.name, { type: 'text', id: 'u-name', maxLength: 14, autocomplete: 'off', placeholder: 'Your name' });
    nf.append(h('span', '', 'Name'), MN.name); on(MN.name, 'change', saveProfile);
    // no colour to choose: a hero keeps the colour the game gave it (main.js picks one for a new hero), and it is passed on unchanged
    MN.cls = h('div', 'u-cls'); const hh = h('div', 'u-hhead'); hh.append(MN.hname, MN.hrole); MN.blurb = h('div', 'u-blurb'); you.append(hh, MN.blurb, nf);
    const more = h('section', 'u-plate u-card'); more.append(h('h3', '', 'What they can do'), MN.cls);
    const later = CLASSES.map((c, i) => PLAYABLE.includes(i) ? '' : c.name).filter(Boolean); if (later.length) more.append(h('p', 'u-later', `The ${later.join(' and the ')} arrive in a later update.`));
    MN.onward = btn('u-btn go', 'Onward', onward); MN.onward.dataset.f = 'onward';
    const hh2 = h('h2', 'u-scrh', 'Choose your hero'); hs.append(hh2, stage, you, more, note(), foot(back('hero'), MN.onward));

    // ---- 4. worlds: yours, a new one, and the files that keep them safe ----
    const ws = screen('worlds'), wl = h('section', 'u-plate u-card'); MN.who = h('p', 'u-mute');
    const mineS = h('div', 'u-sect'); MN.mine = h('div', 'u-list'); mineS.append(h('h3', '', 'Your worlds'), MN.mine);
    const newS = h('form', 'u-sect'), row = h('div', 'u-row'); MN.wname = h('input'); Object.assign(MN.wname, { type: 'text', id: 'u-wname', maxLength: 14, autocomplete: 'off', placeholder: 'Name a new world' });
    MN.wname.setAttribute('aria-label', 'New world name'); const begin = h('button', 'u-btn go', 'Begin'); row.append(MN.wname, begin); newS.append(h('h3', '', 'A new world'), row); if (typeof Founding !== 'undefined') newS.append(h('p', 'u-mute', 'A new world has no town yet. You wake in the wild, gather what a campfire takes, and light it where ' + NAME + ' should stand.'));
    on(newS, 'submit', e => { e.preventDefault(); Game.host(null, MN.wname.value.trim() || 'New world'); });
    // a file on the phone or computer keeps worlds safe. Both calls must run straight inside the tap, or an iPhone refuses them.
    MN.fileS = h('div', 'u-sect u-files'); const frow = h('div', 'u-row');
    MN.save = btn('u-btn', 'Save to a file', () => Game.backup()); MN.load = btn('u-btn', 'Load from a file', () => Game.restore()); MN.save.dataset.f = 'fsave'; MN.load.dataset.f = 'fload';
    MN.fileAt = h('p', 'u-mute'); frow.append(MN.save, MN.load); MN.fileS.append(h('h3', '', 'Keep them safe'), frow, h('p', 'u-mute', 'A file keeps your worlds safe and moves them to another phone or browser.'), MN.fileAt); MN.fileS.hidden = true;
    MN.invite = btn('u-btn', 'Invite friends', () => Game.invite(MN.invite));
    wl.append(mineS, newS, MN.fileS, MN.invite, note()); ws.append(h('h2', 'u-scrh', 'Worlds'), MN.who, wl, foot(back('worlds')));

    // ---- 5. joining a friend: a four-letter code, or a world that is open now ----
    const js = screen('join'), codeS = MN.codeS = h('form', 'u-plate u-card u-codebox'), crow = h('div', 'u-row'); codeS.hidden = true; MN.code = h('input');
    Object.assign(MN.code, { type: 'text', id: 'u-code', maxLength: 4, autocomplete: 'off', spellcheck: false, placeholder: 'Four letters' }); MN.code.setAttribute('autocapitalize', 'characters'); MN.code.setAttribute('aria-label', 'World code');
    MN.codeErr = h('p', 'u-why'); MN.codeErr.setAttribute('role', 'status'); crow.append(MN.code, h('button', 'u-btn go', 'Join')); codeS.append(h('h3', '', 'With a code'), h('p', 'u-mute', 'A friend who opened a world can give you its four letters.'), crow, MN.codeErr);
    on(MN.code, 'input', () => { const was = MN.code.value, v = was.replace(/[^A-Za-z]/g, ''); if (v !== was) { const at = Math.max(0, (MN.code.selectionStart || 0) - (was.length - v.length)); MN.code.value = v; try { MN.code.setSelectionRange(at, at); } catch (x) {} } MN.codeErr.textContent = ''; }); // shown in capitals by the stylesheet
    on(codeS, 'submit', e => { e.preventDefault(); const c = MN.code.value.toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) { MN.codeErr.textContent = 'A world code is four letters. Ask the friend who opened the world for it.'; return; } Game.join(c); });
    MN.roomsS = h('section', 'u-plate u-card'); MN.rooms = h('div', 'u-list'); MN.roomsS.append(h('h3', '', 'Friends playing now'), MN.rooms);
    MN.nobody = h('p', 'u-mute'); js.append(h('h2', 'u-scrh', 'Join a friend'), codeS, MN.roomsS, MN.nobody, note(), foot(back('join')));

    // ---- 6. saved games: Continue leads here when there is more than one. Each opens as the hero last played in it ----
    const ss = screen('saves'), sv = h('section', 'u-plate u-card'); MN.saves = h('div', 'u-list'); sv.append(MN.saves);
    ss.append(h('h2', 'u-scrh', 'Your worlds'), h('p', 'u-mute', 'Every world you have played on this device. Press one to go back in as the hero you last played there.'), sv, note(), foot(back('saves'), MN.fresh = btn('u-btn go', 'New world', () => { next = 'worlds'; go('hero'); }))); MN.fresh.dataset.f = 'fresh';

    MN.wait = h('section', 'u-plate u-card u-wait'); MN.wait.hidden = true; MN.waitT = h('h2', '', 'Opening the gate'); MN.waitP = h('p', 'u-note'); MN.waitP.setAttribute('role', 'status');
    MN.wait.append(MN.waitT, MN.waitP, btn('u-btn', 'Back', () => Game.leave())); menu.append(MN.wait);
    // sparks drift up the title and the main menu
    MN.embers = h('div', 'u-embers'); for (let i = 0; i < 16; i++) { const e = h('i'), r = n => ((i * 7919 + n * 104729) % 1000) / 1000; e.style.cssText = `--x:${(r(1) * 100).toFixed(1)}%;--t:${(7 + r(2) * 9).toFixed(1)}s;--w:${(-r(3) * 16).toFixed(1)}s;--z:${(2 + r(4) * 3).toFixed(1)}px;--q:${(r(5) * 60 - 30).toFixed(0)}px`; MN.embers.append(e); }
    root.append(menu, MN.embers);
  }
  function saveProfile() { prof.name = MN.name.value.trim().slice(0, 14); Game.profile({ name: prof.name, col: prof.col, cls: prof.cls }); }
  function paintProfile() {
    for (const a of MN.arch) a.b.setAttribute('aria-checked', a.cls === prof.cls);
    const key = prof.cls + ''; if (K.cls === key) return; K.cls = key;
    const C = CLASSES[prof.cls], c = calc({ cls: prof.cls, lvl: 1, st: C.st.slice(), sk: [1, 0, 0, 0], eq: [] }), box = MN.cls; box.textContent = '';
    MN.hname.textContent = C.name; MN.hrole.textContent = C.role; MN.blurb.textContent = ''; MN.blurb.append(h('p', '', C.blurb), h('p', 'u-mute u-num', `Starts with ${c.life} life and ${c.mana} mana.`));
    const bars = h('div', 'u-bars'); C.st.forEach((v, i) => { const bar = h('i'); bar.style.setProperty('--w', Math.min(100, v / 40 * 100) + '%'); bars.append(h('span', '', STATN[i]), bar, h('span', 'u-num', v)); });
    const sl = h('div', 'u-sklist'); C.skills.forEach((sk, i) => { const r = h('div', 'u-sk-row'), ic = h('i'), mid = h('div'), nm = h('b', '', sk.n); ic.style.backgroundImage = skillIcon(prof.cls, i); nm.append(h('small', '', sk.passive ? 'always on' : sk.lvl > 1 ? 'from level ' + sk.lvl : 'from the start')); mid.append(nm, h('p', '', sk.d(1))); r.append(ic, mid); sl.append(r); });
    const T = treeOf(prof.cls);
    if (T) { sl.textContent = ''; T.branches.forEach((b, k) => { const r = h('div', 'u-sk-row'), ic = h('i'), mid = h('div'); ic.style.backgroundImage = treeIcon(prof.cls, k * 5); mid.append(h('b', '', b.n), h('p', '', b.d)); r.append(ic, mid); sl.append(r); }); }
    box.append(bars, sl);
  }
  const ago = at => { const m = (Date.now() - at) / 60000, hrs = Math.round(m / 60), d = Math.round(m / 1440); return !(m >= 0) ? '' : m < 2 ? 'just now' : m < 60 ? Math.round(m) + ' minutes ago' : m < 1440 ? hrs + (hrs === 1 ? ' hour ago' : ' hours ago') : d < 2 ? 'yesterday' : d + ' days ago'; };
  const when = at => { const d = new Date(at), o = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }; if (!(at > 0) || isNaN(d)) return ''; if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric'; return d.toLocaleString(undefined, o); };
  const whereOf = g => g.on === 'server' || g.srv ? 'Hosted on a game server' : g.far ? `Hosted by ${g.by || 'a friend'} · opens while they are playing` : 'Hosted on this device';
  // Saved games (S.saves, Game.resume): each world keeps its own heroes. Without them Continue opens the newest world as before.
  const savesOf = () => typeof Game.resume === 'function' && Array.isArray(S.saves) ? S.saves : [];
  const heroText = (hero, short) => { const C = hero && CLASSES[hero.cls]; return !C ? '' : (hero.name && !short ? hero.name + ' the ' : '') + C.name + ', level ' + (hero.lvl || 1); };
  function drawMenu(now) {
    const joining = S.phase === 'joining', vis = joining ? 'wait' : scr, ch = codeHint();
    if (vis !== K.vis) {
      K.vis = vis; for (const n of SCREENS) MN.scr[n].hidden = n !== vis; MN.wait.hidden = !joining;
      MN.el.className = 'u-menu s-' + vis; MN.embers.hidden = vis !== 'title' && vis !== 'main';
    }
    if (joining) { const n = S.note || 'One moment.'; if (MN.waitP.textContent !== n) MN.waitP.textContent = n; return; }
    if (scr === 'hero') for (const a of MN.arch) portrait(a, now);
    if (now - (K.menuAt || 0) < 200) return; K.menuAt = now;
    const p = S.profile || {}, pk = JSON.stringify(p);
    if (pk !== K.prof) { K.prof = pk; prof = { name: typeof p.name === 'string' ? p.name : '', col: p.col | 0, cls: PLAYABLE.includes(p.cls) ? p.cls : PLAYABLE[0] }; if (document.activeElement !== MN.name) MN.name.value = prof.name; paintProfile(); }
    const note = S.note || (S.online === false ? 'Playing with friends is not available here. You can still play alone.' : ''); for (const n of MN.notes) { if (n.textContent !== note) n.textContent = note; n.hidden = !note; }
    MN.invite.hidden = S.online === false || !!S.byCode;
    if (ch !== K.codeHint) { K.codeHint = ch; if (ch && document.activeElement !== MN.code) MN.code.value = ch; MN.invited.hidden = !ch; MN.invited.textContent = ''; if (ch) { const c = h('b', '', ch); MN.invited.append('A friend is waiting in the world ', c); } }
    const press = ch ? (S.touch ? 'Tap to join them' : 'Click or press a key to join them') : S.touch ? 'Tap to begin' : 'Click or press any key'; if (MN.press.textContent !== press) MN.press.textContent = press;
    const ow = next === 'code' && ch ? 'Join world ' + ch : 'Onward'; if (MN.onward.textContent !== ow) MN.onward.textContent = ow;
    const C = CLASSES[prof.cls], who = `You go as ${prof.name ? prof.name + ' the ' : 'the '}${C ? C.name : 'hero'}.`; if (MN.who.textContent !== who) MN.who.textContent = who;
    MN.codeS.hidden = !S.byCode;
    const files = typeof Game.backup === 'function' && typeof Game.restore === 'function', any = !!(S.worlds && S.worlds.length), fk = files ? [any, S.backupAt || 0, Math.floor(now / 30000)].join() : '';
    if (fk !== K.files) { K.files = fk; MN.fileS.hidden = !files; MN.save.hidden = !any; const t = any ? 'Last saved to a file: ' + (S.backupAt ? ago(S.backupAt) || 'just now' : 'never') + '.' : ''; MN.fileAt.textContent = t; MN.fileAt.hidden = !t; }
    const sk = swKey(); if (sk !== K.sw) { K.sw = sk; refocus(MN.sw, () => switches(MN.sw)); }
    const upd = !!S.update && typeof Game.update === 'function', wk = JSON.stringify([S.rooms, S.worlds, !!S.byCode, files, S.online, upd, !!S.server, !!S.serverKey, srvAsk, srvBusy, savesOf(), prof.cls]); if (wk === K.worlds) return; K.worlds = wk;
    const rooms = S.rooms || [], worlds = S.worlds || [], saves = savesOf();
    if (scr === 'saves' && !saves.length) go('main'); // nothing left to list
    refocus(MN.el, () => {
      // the main menu
      MN.nav.textContent = '';
      const item = (f, big, small, fn, cls) => { const b = btn('u-item' + (cls ? ' ' + cls : ''), '', fn); b.dataset.f = f; b.append(h('b', '', big), h('small', '', small)); MN.nav.append(b); return b; };
      // a newer version of the game is out: the player chooses when to load it. Nothing reloads by itself.
      if (upd) item('update', 'Update ready', 'Load the newest version. Your worlds are kept.', () => Game.update(), 'new');
      const last = worlds[0], s0 = saves[0];
      if (saves.length > 1) item('cont', 'Continue', `${saves.length} saved games · last played ${ago(s0.at)}`, () => go('saves'), 'first'); // several: choose one
      else if (s0) item('cont', 'Continue', s0.hero && CLASSES[s0.hero.cls] ? s0.name + ' · ' + heroText(s0.hero, true) : `${s0.name} · last played ${ago(s0.at)}`, () => Game.resume(s0.code), 'first');
      else if (last) item('cont', 'Continue', `${last.name} · last played ${ago(last.at)}`, () => Game.host(last.code), 'first');
      item('play', last || s0 ? 'Play' : 'Begin', s0 ? 'Your worlds, their codes, and a new one' : last ? 'Choose your hero, then a world' : 'Choose your hero and wake a new world', () => { next = 'worlds'; go(savesOf().length ? 'saves' : 'hero'); }, last || s0 ? '' : 'first');
      item('join', 'Join a friend', rooms.length ? (rooms.length === 1 ? `${rooms[0].host || 'A friend'} is playing in ${rooms[0].name}` : `${rooms.length} worlds are open now`) : S.byCode ? 'With a four-letter world code' : 'See who is playing now', () => { next = 'join'; go('hero'); }, rooms.length ? 'live' : '');
      if (files) item('load', 'Load from a file', 'Bring back worlds you saved to a file', () => Game.restore());
      // joining
      MN.rooms.textContent = ''; MN.roomsS.hidden = !rooms.length;
      for (const r of rooms) { const d = h('div', 'u-world live'), b = btn('u-btn main', '', () => { Game.join(r.code); }); b.dataset.f = 'j' + r.code; b.append(h('b', '', r.name), h('small', '', `Join ${r.host ? r.host + ' · ' : ''}${r.n} playing`)); d.append(b); MN.rooms.append(d); }
      MN.nobody.hidden = !!rooms.length; MN.nobody.textContent = S.byCode ? 'The friend who opened the world finds its code in their menu while they play.' : 'Nobody you know is playing right now. When a friend opens a world it shows here.';
      // saved games
      MN.saves.textContent = '';
      for (const g of saves) {
        const d = h('div', 'u-world'), b = btn('u-btn main', '', () => { Game.resume(g.code); }); b.dataset.f = 'r' + g.code;
        const top = h('span', 'u-wtop'), code = h('span', 'u-wtag', g.code); code.setAttribute('aria-label', 'Code ' + g.code); top.append(h('b', '', g.name), code); const lp = h('small', '', 'Last played ' + ago(g.at)); if (when(g.at)) lp.append(' · ', h('span', 'u-when', when(g.at)));
        b.append(top, h('small', '', heroText(g.hero) || 'No hero yet'), lp); d.append(b);
        const x = btn('u-btn', 'Delete', () => { if (x.textContent === 'Delete') { x.textContent = 'Sure?'; setTimeout(() => { x.textContent = 'Delete'; }, 3000); } else Game.forget(g.code); }); x.dataset.f = 'rx' + g.code; x.setAttribute('aria-label', 'Delete ' + g.name); d.append(x);
        MN.saves.append(d);
        const srv = g.srv || g.on === 'server', m = h('div', 'u-wsrv' + (srv ? ' on' : '')); m.append(h('span', srv ? 'u-wmark' : '', whereOf(g))); MN.saves.append(m);
      }
      // worlds
      MN.mine.textContent = '';
      for (const w of worlds) {
        const del = w.away ? 'Forget' : 'Delete'; // a world that is only on the server is not deleted from here, this device just stops listing it
        const d = h('div', 'u-world'), b = btn('u-btn main', '', () => { Game.host(w.code); }), x = btn('u-btn', del, () => { if (x.textContent === del) { x.textContent = 'Sure?'; setTimeout(() => { x.textContent = del; }, 3000); } else Game.forget(w.code); });
        b.dataset.f = 'w' + w.code; x.dataset.f = 'x' + w.code; x.setAttribute('aria-label', del + ' ' + w.name); b.append(h('b', '', w.name), h('small', '', (w.away ? 'Enter · last seen ' : 'Enter · last played ') + ago(w.at))); d.append(b, x); MN.mine.append(d);
        if (Array.isArray(w.heroes) && w.heroes.length) { // the heroes saved in this world, and a warning when the class chosen now would begin a new one
          const hl = h('p', 'u-whero', (w.heroes.length === 1 ? 'Your hero here: ' : 'Your heroes here: ') + w.heroes.map(x => heroText(x, true)).filter(Boolean).join(' · ') + '.');
          if (!w.heroes.some(x => x.cls === prof.cls) && CLASSES[prof.cls]) hl.append(' ', h('b', '', 'Entering as the ' + CLASSES[prof.cls].name + ' begins a new hero.'));
          MN.mine.append(hl);
        }
        if (w.srv || (S.server && typeof Game.toServer === 'function')) MN.mine.append(serverLine(w));
      }
      if (!worlds.length) MN.mine.append(h('p', 'u-mute', 'None yet. Name one below and begin.'));
    });
  }
  // Worlds on the server: one that runs there is open to friends at any hour. A world of this device can be moved there by whoever
  // holds the server's key; main.js remembers the key once it has worked (S.serverKey), so it is asked for only the first time.
  let srvAsk = '', srvBusy = '', srvTyped = '';
  function serverLine(w) {
    const line = h('div', 'u-wsrv'), busy = srvBusy === w.code, say = p => { srvBusy = w.code; Promise.resolve(p).then(t => t, () => 'That did not work. Try again in a moment.').then(t => { srvBusy = ''; toast(t); }); };
    const run = (fn, key) => { srvAsk = ''; srvTyped = ''; say(key ? Game[fn](w.code, key) : Game[fn](w.code)); };
    const start = fn => { if (S.serverKey) run(fn, ''); else { srvAsk = w.code; srvTyped = ''; } }; // no key kept on this device (or it stopped working): ask for it
    const keyForm = (fn, word) => { // the key, asked for in the page itself
      const f = h('form', 'u-wkey'), inp = h('input'), go = h('button', 'u-btn sm go', word), no = btn('u-btn sm', 'Cancel', () => { srvAsk = ''; srvTyped = ''; });
      Object.assign(inp, { type: 'password', autocomplete: 'off', spellcheck: false, placeholder: 'Server key', value: srvTyped, maxLength: 80 }); inp.setAttribute('aria-label', 'Server key'); inp.setAttribute('autocapitalize', 'off'); inp.dataset.f = 'sk' + w.code;
      go.type = 'submit'; go.dataset.f = 'sg' + w.code; no.dataset.f = 'sn' + w.code; on(inp, 'input', () => { srvTyped = inp.value; }); on(f, 'submit', e => { e.preventDefault(); const k = inp.value.trim(); if (k) run(fn, k); else inp.focus(); });
      f.append(inp, go, no); line.append(f, h('small', '', 'The key is the one the server was set up with. This device keeps it once it has worked.'));
    };
    const asking = srvAsk === w.code && !busy;
    if (w.srv) {
      line.classList.add('on'); line.append(h('span', 'u-wmark', 'On the server · open at any hour'), h('span', 'u-wc', 'Code ' + w.code));
      if (w.away || typeof Game.fromServer !== 'function') return line;
      if (asking) { keyForm('fromServer', 'Save'); return line; }
      const cp = btn('u-btn sm', busy ? 'Saving…' : 'Save a copy to this device', () => start('fromServer')); cp.dataset.f = 'sc' + w.code; cp.disabled = busy; line.append(cp); return line;
    }
    if (asking) { keyForm('toServer', 'Move'); return line; }
    const mv = btn('u-btn sm', busy ? 'Moving…' : 'Move to the server', () => start('toServer')); mv.dataset.f = 'sm' + w.code; mv.disabled = busy;
    line.append(mv, h('small', '', 'Friends can then join at any hour with the code.')); return line;
  }
  function portrait(a, now) {
    const A = art();
    if (A && A.portrait && !a.bad) { try { A.portrait(a.cv, a.cls, prof.col, now); return; } catch (e) { a.bad = 1; } }
    const key = a.cls + ':' + prof.col; if (a.key === key) return; a.key = key; // no art yet: a plain emblem
    const g = a.cv.getContext('2d'); g.clearRect(0, 0, 192, 240); g.fillStyle = pcol(prof.col); g.globalAlpha = .9; g.beginPath(); g.moveTo(96, 40); g.lineTo(160, 130); g.lineTo(96, 220); g.lineTo(32, 130); g.closePath(); g.fill(); g.globalAlpha = 1;
    g.fillStyle = '#0b090d'; g.font = '700 84px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(CLASSES[a.cls].name[0], 96, 134);
  }

  // ================= HUD =================
  let useMulti = false;
  const stick = { id: null, ox: 0, oy: 0, mx: 0, my: 0 };
  let atkHeld = false, atkTap = false, heldSkill = 0, lastCast = 0, toastT = 0;
  const seenChat = new Map();
  function lancet(kind) {
    const wrap = h('span', 'u-lan ' + kind), s = svg('svg', { viewBox: '0 0 40 60', 'aria-hidden': 'true' }), path = 'M3 58V25C3 13 12 6 20 1c8 5 17 12 17 24v33z';
    const defs = svg('defs'), cp = svg('clipPath', { id: 'u-clip-' + kind }), gr = svg('linearGradient', { id: 'u-grad-' + kind, x1: 0, y1: 0, x2: 0, y2: 1 });
    cp.append(svg('path', { d: path })); gr.append(svg('stop', { offset: 0, 'stop-color': kind === 'life' ? '#e2483f' : '#6c9cf2' }), svg('stop', { offset: 1, 'stop-color': kind === 'life' ? '#7a1418' : '#1f3d8c' })); defs.append(cp, gr);
    const g = svg('g', { 'clip-path': `url(#u-clip-${kind})` }), fill = svg('rect', { class: 'fill', x: 0, y: 58, width: 40, height: 2, fill: `url(#u-grad-${kind})` });
    g.append(svg('rect', { x: 0, y: 0, width: 40, height: 60, fill: '#120d14' }), fill,
      svg('path', { d: 'M20 1V58M3 27H37', stroke: '#000', 'stroke-opacity': .5, 'stroke-width': 1.5, fill: 'none' }),
      svg('path', { d: 'M8 55V27c0-8 5-14 9-17', stroke: '#fff', 'stroke-opacity': .16, 'stroke-width': 2, fill: 'none' }));
    s.append(defs, g, svg('path', { d: path, fill: 'none', stroke: '#bd9750', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    const num = h('b'); wrap.append(s, num); return { wrap, fill, num };
  }
  const setLan = (l, f, n) => { const y = 58 - 57 * Math.max(0, Math.min(1, f)); l.fill.setAttribute('y', y.toFixed(1)); l.fill.setAttribute('height', (60 - y).toFixed(1)); l.num.textContent = n; };
  function buildHud() {
    const hud = HD.el = h('div', 'u-hud'); hud.hidden = true;
    HD.edge = h('div', 'u-edge');
    HD.vit = btn('u-vitals', '', () => open('hero')); HD.life = lancet('life'); HD.mana = lancet('mana');
    const me = h('span', 'u-me'), lr = h('span', 'u-lvrow'); HD.lv = h('span', 'u-lv'); HD.cn = h('span', 'u-lv u-cn'); HD.pip = h('span', 'u-pip'); HD.pip.hidden = true; lr.append(HD.lv, HD.cn, HD.pip);
    HD.xp = h('span', 'u-xp'); HD.xpI = h('i'); HD.xp.append(HD.xpI); HD.clock = h('span', 'u-clock'); me.append(lr, HD.xp, HD.clock); HD.vit.append(HD.life.wrap, HD.mana.wrap, me);
    const nav = h('nav', 'u-nav'), nb = (label, key, fn) => { const b = btn('u-btn', label, fn); if (key) b.append(h('kbd', '', key)); nav.append(b); return b; };
    nb('Chat', '↵', () => chat(HD.chat.hidden)); nb('Bag', 'B', () => open('bag')).classList.add('u-bagb'); nb('Menu', 'Esc', () => open('pause'));
    HD.wcode = btn('u-wcode', '', () => copyLink()); HD.wcode.hidden = true; HD.wcodeB = h('b'); HD.wcodeS = h('small'); HD.wcodeS.hidden = true; HD.wcode.append(h('span', '', 'World code'), HD.wcodeB, HD.wcodeS);
    HD.hint = h('div', 'u-hint'); HD.hint.hidden = true;
    HD.boss = h('div', 'u-boss'); HD.boss.hidden = true; HD.bossN = h('b'); const bb = h('span'); HD.bossI = h('i'); bb.append(HD.bossI); HD.boss.append(HD.bossN, bb);
    HD.toast = h('div', 'u-toast'); HD.toast.hidden = true; HD.toast.setAttribute('role', 'status');
    HD.log = h('div', 'u-log'); HD.log.setAttribute('aria-live', 'polite'); HD.side = h('div', 'u-side'); HD.fight = h('div', 'u-fight'); HD.fight.hidden = true; HD.fightN = h('span'); HD.yield = btn('u-btn sm', 'Yield', () => { const k = S.duel && S.duel.with; if (!k) return; if (HD.yield.textContent === 'Yield') { HD.yield.textContent = 'Sure?'; setTimeout(() => { HD.yield.textContent = 'Yield'; }, 3000); } else { HD.yield.textContent = 'Yield'; Game.duel(k, false); } }); HD.fight.append(HD.fightN, HD.yield); HD.quests = btn('u-track', '', () => open('quests')); HD.quests.hidden = true; HD.quests.setAttribute('aria-label', 'Quests'); HD.side.append(HD.fight, HD.hint, HD.quests, HD.log);
    HD.chat = h('form', 'u-chat'); HD.chat.hidden = true; HD.chatIn = h('input'); Object.assign(HD.chatIn, { type: 'text', id: 'u-chat', maxLength: 80, autocomplete: 'off', placeholder: 'Say something' }); HD.chatIn.setAttribute('aria-label', 'Chat message');
    HD.chat.append(HD.chatIn, h('button', 'u-btn go', 'Send')); on(HD.chat, 'submit', e => { e.preventDefault(); const m = HD.chatIn.value.trim(); if (m) Game.op({ t: 'say', m }); chat(false); });

    // belt: the first slots of the bag
    HD.belt = h('div', 'u-belt'); HD.slots = [];
    for (let i = 0; i < HOT; i++) { const b = btn('u-slot', '', () => Game.hold(i)); b._key = String(i + 1); HD.slots.push(b); HD.belt.append(b); }

    // skills, attack and use
    HD.acts = h('div', 'u-acts'); HD.sk = [];
    for (let s = 1; s <= 4; s++) { // the fourth shows once the hero has a skill tree
      const wrap = h('div', 'u-sk s' + s), gem = btn('u-gem'), ic = h('i'), cd = h('b'), lab = h('span'); gem.append(ic, cd, lab); wrap.append(gem, h('kbd', '', SKEYS[s - 1])); HD.acts.append(wrap); HD.sk[s] = { gem, ic, lab, wrap }; if (s === 4) wrap.hidden = true;
      on(gem, 'pointerdown', e => { if (e.button) return; e.preventDefault(); try { gem.setPointerCapture(e.pointerId); } catch (x) {} if (press(s)) heldSkill = s; });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(gem, t, () => { if (heldSkill === s) heldSkill = 0; });
      on(gem, 'click', e => { if (e.detail === 0) press(s); });
    }
    const aw = h('div', 'u-sk u-atk'), ag = HD.atk = btn('u-gem'); HD.atkI = h('i'); HD.atkL = h('span'); ag.append(HD.atkI, HD.atkL); ag.setAttribute('aria-label', 'Attack'); aw.append(ag); HD.acts.append(aw);
    on(ag, 'pointerdown', e => { e.preventDefault(); try { ag.setPointerCapture(e.pointerId); } catch (x) {} atkHeld = atkTap = true; ag.classList.add('down'); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(ag, t, () => { atkHeld = false; ag.classList.remove('down'); });
    // one button for every action in reach (door, villager, chest...), up to three. The first sits nearest the thumb.
    HD.uses = h('div', 'u-uses'); HD.uses.hidden = true; HD.useB = [];
    for (let k = 0; k < 3; k++) {
      const b = btn('u-btn u-use' + (k ? ' alt' : '')), kb = h('kbd'), sp = h('span'), go = () => { if (useMulti) Game.use(k); else Game.use(); }; b.append(kb, sp); b.hidden = true; b._kb = kb; b._sp = sp;
      on(b, 'pointerdown', e => { e.preventDefault(); go(); }); on(b, 'click', e => { if (e.detail === 0) go(); }); HD.uses.append(b); HD.useB.push(b);
    }
    HD.acts.append(HD.uses);
    { // with a mouse and keys: what Space does to the chosen thing, as a button of its own that may be held like the big one
      const b = HD.selB = btn('u-btn u-use u-chosen'), kb = h('kbd', '', 'Space'), sp = h('span'); b.append(kb, sp); b.hidden = true; b._sp = sp;
      on(b, 'pointerdown', e => { if (e.button) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} atkHeld = atkTap = true; });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(b, t, () => { atkHeld = false; });
      HD.acts.append(b);
    }

    // the stick sits in one fixed place in the lower left; the rest of the ground stays free for taps
    HD.zone = h('div', 'u-zone'); HD.stick = h('div', 'u-stick'); HD.knob = h('i'); HD.stick.append(HD.knob); HD.zone.append(HD.stick);
    on(HD.zone, 'pointerdown', e => {
      if (stick.id !== null) return; e.preventDefault(); try { HD.zone.setPointerCapture(e.pointerId); } catch (x) {}
      // the stick never moves: every touch steers from its fixed centre
      const r = HD.stick.getBoundingClientRect();
      stick.id = e.pointerId; stick.ox = r.left + r.width / 2; stick.oy = r.top + r.height / 2; HD.zone.classList.add('on'); moveStick(e);
    });
    on(HD.zone, 'pointermove', e => { if (e.pointerId === stick.id) moveStick(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(HD.zone, t, e => { if (e.pointerId === stick.id) endStick(); });

    HD.fallen = h('div', 'u-fallen'); HD.fallen.hidden = true; HD.fallS = h('span'); HD.fallen.append(h('b', '', 'You have fallen'), HD.fallS);
    HD.duel = h('div', 'u-duel'); HD.duel.hidden = true;
    HD.place = h('div', 'u-place'); HD.place.hidden = true; HD.placeB = h('b'); HD.placeS = h('span'); HD.place.append(HD.placeB, HD.placeS);
    // the act: the list behind the horn, and the card that ends the act
    HD.horn = btn('u-btn u-horn', 'Horn', () => horn()); HD.horn.append(h('kbd', '', 'Z')); HD.horn.hidden = true; HD.horn.setAttribute('aria-label', 'Horn: call on your towns'); HD.horn.setAttribute('aria-expanded', 'false');
    HD.calls = h('div', 'u-calls'); HD.calls.hidden = true; HD.callsL = h('div'); HD.calls.append(h('h3', '', 'Call on your towns'), HD.callsL, h('p', 'u-mute', 'Help comes near a full town or a road joined to one.'));
    HD.end = h('div', 'u-end'); HD.end.hidden = true; const ec = h('div', 'u-plate'), eb = btn('u-btn go', 'Go on', () => { HD.end.hidden = true; }); eb.dataset.f = 'endgo';
    ec.append(h('small', '', 'The Hollow King has fallen'), h('h2', '', 'Act one is done'), h('p', '', 'The King is dead, and your fires still burn. But the dead have not gone back to their graves.'), h('p', 'u-mute', 'The way onward is still shut. Until it opens, the King can be called to his court again each day.'), eb); HD.end.append(ec);
    hud.append(HD.edge, HD.zone, HD.vit, nav, HD.wcode, HD.horn, HD.side, HD.boss, HD.place, HD.belt, HD.acts, HD.chat, HD.calls, HD.duel, HD.fallen, HD.end); root.append(hud);
  }
  function moveStick(e) {
    let dx = (e.clientX - stick.ox) / 44, dy = (e.clientY - stick.oy) / 44; const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; } if (l < .14) dx = dy = 0;
    stick.mx = dx; stick.my = dy; HD.knob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`;
  }
  function endStick() { stick.id = null; stick.mx = stick.my = 0; HD.knob.style.transform = ''; HD.zone.classList.remove('on'); }
  function releaseAll() { endStick(); atkHeld = atkTap = false; heldSkill = 0; HD.atk.classList.remove('down'); }
  // A new-start world has no town until someone sets down a campfire. Until then the hint line walks the player there, one step at a time,
  // counting what the bag holds against what the flint axe and the campfire take.
  function firstSteps() {
    if (!S.world || !S.world.wild || typeof I === 'undefined' || !I.hearth) return '';
    const T = town(); if (!T || !T.towns || (T.towns.get && T.towns.get(0)) || (typeof REG !== 'undefined' && REG && T.towns.size)) return ''; // lit: the game's own hints take over
    const inv = S.inv || [], has = id => countOf(inv, id), axe = inv.some(s => s && ITEMS[s[0]].tool === 'axe'), rc = out => RECIPES.find(R => R.out === out), fire = rc(I.hearth), ra = rc(I.flint_axe);
    if (has(I.hearth)) { const at = inv.findIndex(s => s && s[0] === I.hearth), where = 'set it down where ' + NAME + ' should stand.'; return at === (S.held | 0) ? 'Set the campfire down where ' + NAME + ' should stand.' : at < HOT ? 'Choose the campfire on your belt, then ' + where : 'Put the campfire on your belt, then ' + where; }
    if (!fire) return '';
    const need = {}, add = R => { if (R) for (const [id, k] of R.need) need[id] = (need[id] || 0) + k; }; add(fire); if (!axe) add(ra);
    const count = ids => ids.map(id => `${ITEMS[id].name} ${Math.min(has(id), need[id])}/${need[id]}`).join(' · '), short = id => has(id) < need[id];
    const loose = Object.keys(need).map(Number).filter(id => id !== I.log), lack = loose.filter(short);
    if (!axe && ra && ra.need.some(([id, k]) => has(id) < k)) return `Gather for an axe and a campfire. ${count(loose)}`;
    if (!axe) return 'Enough for an axe. Open your bag and make a flint axe under Craft.';
    if (need[I.log] && short(I.log)) return `Fell a tree with your axe. ${count([I.log])}` + (lack.length ? ` · ${count(lack)}` : '');
    if (lack.length) return `Gather a little more. ${count(lack)}`;
    return 'Enough for a campfire. Open your bag and make a Campfire under Craft.';
  }
  function press(s) {
    if (!S || S.phase !== 'play' || S.dead) return false;
    const sk = barSkill(s);
    if (!sk) { if (tree()) { heroTab = 'skills'; tapGuard = performance.now() + 500; open('hero'); } return false; } // an empty button opens the tree
    if (!sk.rank) { toast(S.lvl < sk.lvl ? `${sk.n} opens at level ${sk.lvl}.` : `Spend a skill point on ${sk.n}. Tap your life and mana to open the hero sheet.`); return false; }
    Game.cast(s); lastCast = performance.now(); return true;
  }
  function toast(text) { if (!HD.toast || !text) return; HD.toast.textContent = String(text).slice(0, 140); HD.toast.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { HD.toast.hidden = true; }, 2800); }
  function copyLink() { // the page address with the code after a #, which main.js reads back as S.codeHint
    const code = S && S.world && S.world.code; if (!code) return; const url = location.href.split('#')[0] + '#' + code;
    try { navigator.clipboard.writeText(url).then(() => toast('Link copied. Send it to your friends.'), () => toast('Could not copy. Tell your friends the code ' + code + '.')); } catch (e) { toast('Could not copy. Tell your friends the code ' + code + '.'); }
  }
  function chat(show) { if (HD.chat.hidden === !show) return; HD.chat.hidden = !show; HD.el.classList.toggle('chatting', show); K.log = ''; if (show) { HD.chatIn.value = ''; HD.chatIn.focus(); } else HD.chatIn.blur(); }

  // one item slot. Repaints only when what it holds has changed.
  function fill(b, s, sel, label) {
    const m = s && s[3], key = (s ? s[0] + ':' + s[1] + ':' + (s[2] || 0) + (m ? ':' + m[0] + '.' + m[2] + '.' + (m[3] ? m[3].length : 0) : '') : '') + (sel ? '!' : '');
    if (b._k === key) return; b._k = key;
    b.textContent = ''; b.style.backgroundImage = s ? icon(s[0]) : 'none'; b.classList.toggle('on', !!sel);
    const q = m ? m[0] : 0; b.classList.toggle('q', q > 0); b.style.setProperty('--q', q > 0 ? qcol(q) : 'transparent');
    b.setAttribute('aria-label', label + ': ' + (s ? itemName(s) + (s[1] > 1 ? ', ' + s[1] : '') : 'empty'));
    if (b._key) b.append(h('kbd', '', b._key));
    if (s && s[1] > 1) b.append(h('em', '', s[1]));
    const it = s && ITEMS[s[0]]; if (it && it.dur && s[2]) { const u = h('u'); u.style.setProperty('--w', Math.round(s[2] / it.dur * 100) + '%'); b.append(u); }
  }
  const cap = t => t ? t[0].toUpperCase() + t.slice(1) : '';
  // a place name crosses the screen once when you arrive somewhere new
  function place(name, sub) {
    HD.placeB.textContent = name; HD.placeS.textContent = sub || ''; HD.place.hidden = false; HD.place.classList.remove('show'); void HD.place.offsetWidth; HD.place.classList.add('show');
    clearTimeout(place.t); place.t = setTimeout(() => { HD.place.hidden = true; }, 3600);
  }
  // ---- dungeons: where everyone is, and what of a floor you have seen ----
  const placeOf = k => (S.where && S.where[k]) || null;
  const sameSpot = k => { const a = placeOf(k), b = placeOf(S.k); return !a || !b || (a[0] === b[0] && (a[0] < 0 || a[1] === b[1])); };
  const placeName = a => a[0] < 0 ? 'the open land' : typeof Dungeon === 'object' && Dungeon && Dungeon.floorName ? Dungeon.floorName(a[0], a[1]) : 'a dungeon, floor ' + a[1];
  const seen = new Map();
  const seenOf = make => {
    const f = S.realm && S.w && S.w.floor; if (!f) return null; const key = [S.realm.d, S.realm.k, f.epoch | 0, f.attempt | 0].join('/'); let m = seen.get(key);
    if (!m && make) { if (seen.size > 12) seen.clear(); seen.set(key, m = new Uint8Array(N)); } return m || null;
  };
  function explore() {
    const m = seenOf(true); if (!m || typeof S.x !== 'number') return; const cx = Math.floor(S.x), cy = Math.floor(S.y);
    const mark = (x0, y0, x1, y1, r) => { for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) if (!r || (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) m[y * W + x] = 1; };
    mark(cx - 5, cy - 5, cx + 5, cy + 5, 5);
    for (const n of S.w.floor.rooms || []) if (n && cx >= n.x && cx < n.x + n.w && cy >= n.y && cy < n.y + n.h) mark(n.x - 1, n.y - 1, n.x + n.w, n.y + n.h, 0); // the whole room you stand in
  }
  // ---- towns: everything comes ready-worded from the game's TownClient ----
  const COIN = () => (typeof I !== 'undefined' && I.coin) || 100;
  const town = () => S.town || null;
  // A kill quest under way always says what to kill, whatever its own line says: "Kill 10 Rotwalkers. 7 more." with "3 of 10 Rotwalkers".
  // Done here and not in the town files, which are rules: a change there tells friends that their host is out of date.
  const hunt = (row, k, st, need, kind) => {
    if (st !== 1 || !TOWN.QUESTS[k] || TOWN.QUESTS[k].kind !== 'kill') return row;
    const m = MOBS[kind], prey = (m ? m.n : 'monster') + 's', f = row.text === undefined ? 'line' : 'text';
    return { ...row, [f]: `Kill ${need} ${prey}${m ? '' : ' of any kind'}. ${row[f]}`, count: row.count && `${row.count} ${prey}` };
  };
  const journal = () => { try { const t = town(); if (!t) return []; const all = t.journal(), goals = all.filter(r => r && r.act); return goals.concat(all.filter(r => !(r && r.act)).map((r, i) => { const q = t.quests[i]; return hunt(r, q.k, q.st, q.need, q.a0); })); } catch (e) { return []; } };
  // ---- the act (worlds of the larger game). Older worlds have no S.town.act, and then none of this shows. ----
  const act = () => { const t = town(); return t && t.act && typeof REG !== 'undefined' && REG && typeof Act !== 'undefined' && Act ? t.act : null; };
  const calls = () => { try { return act() && !S.realm && typeof town().calls === 'function' ? town().calls() || [] : []; } catch (e) { return []; } };
  const callWord = (c, busy) => c.out ? 'In the field' : c.wait > 0 ? `Ready in ${c.wait} s` : c.w ? (c.left ? 'Ready' : 'Being readied') : !c.left ? 'None left. The store makes more' : c.left === 1 && !busy ? 'The last one is kept for an attack or the King' : `${c.left} ready`;
  function horn(show) { // opens or shuts the list of calls. It is no page: the fight goes on behind it.
    if (show === undefined) show = HD.calls.hidden; if (show && (!calls().length || S.dead || page)) show = false;
    if (HD.calls.hidden === !show) return; HD.calls.hidden = !show; HD.horn.setAttribute('aria-expanded', show); K.callsAt = 0;
  }
  function sendCall(c) { // main.js aims a call and sends it; without that the host puts a strike four steps ahead
    if (typeof Game.call === 'function') Game.call(c.id, c.w); else Game.op({ t: 'acall', id: c.id, w: c.w }); horn(false);
  }
  function drawAct(now) {
    const a = act();
    // the horn and its list: rows are built once and only their words change, so a finger already down still lands
    if (now - (K.callsAt || 0) > 250) {
      K.callsAt = now; const l = a && !S.dead ? calls() : [], any = l.some(c => c.ready), busy = !!(a && (a.king || (a.sg && a.sg.on)));
      const hk = l.length + '/' + any; if (hk !== K.horn) { K.horn = hk; HD.horn.hidden = !l.length; HD.horn.classList.toggle('ready', any); HD.el.classList.toggle('horned', !!l.length); }
      if ((!l.length || page) && !HD.calls.hidden) horn(false);
      if (!HD.calls.hidden) {
        const sk = l.map(c => c.id + '.' + c.w + c.name + c.town).join();
        if (sk !== K.callsK) {
          K.callsK = sk; HD.callsL.textContent = ''; HD.callB = l.map((c, i) => {
            const b = btn('u-call'), top = h('span'), st = h('em'); top.append(h('b', '', c.name), h('small', '', c.town)); b.append(top, h('small', '', c.note), st); b._st = st; b.dataset.f = 'call' + i;
            on(b, 'click', () => { const now = calls()[i]; if (now && now.ready) sendCall(now); }); HD.callsL.append(b); return b;
          });
        }
        l.forEach((c, i) => { const b = HD.callB[i], ok = c.ready && (c.w || c.left > 1 || busy), w = callWord(c, busy); if (b._st.textContent !== w) b._st.textContent = w; if (b.disabled === ok) b.disabled = !ok; b.classList.toggle('ready', ok); });
      }
    }
    if (!a) return;
    // the end of the act: shown once, when the King falls while you are here
    const dn = !!a.done; if (K.done === false && dn) actWon(); K.done = dn;
  }
  function actWon() { if (!S || S.phase !== 'play' || !HD.end.hidden) return; shut(false); horn(false); releaseAll(); chat(false); HD.end.hidden = false; const b = HD.end.querySelector('button'); if (b && !S.touch) b.focus({ preventScroll: true }); }
  function regionBanner() { // the land's name when the hero has plainly walked into another region (the borders wander, so a step back and forth says nothing)
    if (!act() || S.realm || typeof S.x !== 'number') return; const k = REG.at(S.x, S.y);
    if (K.reg === undefined || k === K.reg) { if (K.reg === undefined) K.reg = k; K.regN = k; K.regC = 0; return; }
    if (k !== K.regN) { K.regN = k; K.regC = 1; return; }
    if (++K.regC < 3) return; K.reg = k; const R = REGIONS[k] || {}, lv = k ? (REG.lvl && REG.lvl[k]) || R.lvl : 0; place(cap(R.name || 'The open land'), lv ? `Monsters of level ${lv} and stronger` : '');
  }
  const talkView = () => { try { const t = town(), v = t && t.talking ? t.talkView() : null; if (v) v.quests = v.quests.map((r, i) => { const [k, st, , , need, a0] = t.talking.q[i], w = hunt(r, k, st, need, a0), xp = Game.questXP ? Game.questXP(TOWN.QUESTS[k], S.lvl || 1) : 0; return xp ? { ...w, reward: w.reward.replace(/^\d+ silver/, `$& and ${xp} XP`) } : w; }); return v; } catch (e) { return null; } };
  const sheetView = () => { try { return town() && town().sheet ? town().sheetView() : null; } catch (e) { return null; } };
  const sure = (cls, label, fn) => { const b = btn(cls, label, () => { if (b.textContent === label) { b.textContent = 'Sure?'; setTimeout(() => { if (b.textContent === 'Sure?') b.textContent = label; }, 3000); } else { b.textContent = label; fn(); } }); return b; };
  const clockWord = t => isNight(t) ? 'Night' : t >= .96 || t < .06 ? 'Dawn' : t > .54 ? 'Dusk' : 'Day';
  function drawHud(now) {
    const c = S.c || {}, maxL = c.life || 1, maxM = c.mana || 1, inv = S.inv || [], eq = S.eq || [], C = CLASSES[S.cls] || CLASSES[PLAYABLE[0]], ranks = S.sk || [];
    const hp = Math.max(0, Math.ceil(S.hp || 0)), mp = Math.max(0, Math.floor(S.mp || 0)), vk = hp + '/' + maxL + '/' + mp + '/' + maxM;
    if (vk !== K.vit) {
      K.vit = vk; setLan(HD.life, hp / maxL, hp); setLan(HD.mana, mp / maxM, mp); const low = hp > 0 && hp / maxL < .3;
      HD.life.wrap.classList.toggle('low', low); HD.edge.classList.toggle('low', low); HD.vit.setAttribute('aria-label', `Life ${hp} of ${maxL}, mana ${mp} of ${maxM}. Open the hero sheet`);
    }
    const T = tree(), ck = [S.cls, S.lvl, Math.round(S.xp || 0), S.pts, S.spts, ranks, T ? S.tr : '', T ? S.bar : ''].join();
    if (ck !== K.char) {
      K.char = ck; HD.lv.textContent = 'Level ' + (S.lvl || 1); HD.cn.textContent = C.name; HD.xpI.style.setProperty('--w', (S.lvl >= MAXLVL ? 100 : Math.min(100, (S.xp || 0) / need(S.lvl || 1) * 100)).toFixed(1) + '%');
      const pts = (S.pts | 0) + (S.spts | 0); HD.pip.hidden = !pts; HD.pip.textContent = '+' + pts;
      HD.sk[4].wrap.hidden = !T; HD.acts.classList.toggle('four', !!T);
      for (let s = 1; s <= 4; s++) { const g = HD.sk[s], sk = barSkill(s); g.ic.style.backgroundImage = sk ? (T ? treeIcon(S.cls, sk.i) : skillIcon(S.cls, sk.i)) : 'none'; g.gem.setAttribute('aria-label', sk ? sk.n : 'Empty skill button'); g.lab.textContent = !sk ? (T ? '+' : '') : sk.rank ? '' : S.lvl < sk.lvl ? 'Lv ' + sk.lvl : 'Learn'; }
    }
    if (now - (K.slowAt || 0) > 500) {
      K.slowAt = now;
      const rl = S.realm || null, rn = rl ? String(rl.name || 'Below') : '', cut = rn.lastIndexOf(', '), w = rl ? cap(cut > 0 ? rn.slice(cut + 2) : rn) : clockWord(S.t || 0);
      if (HD.clock.textContent !== w) HD.clock.textContent = w;
      if (rn !== K.realm) { if (K.realm !== undefined) place(rl ? (cut > 0 ? rn.slice(0, cut) : rn) : 'The open land', rl && cut > 0 ? cap(rn.slice(cut + 2)) : ''); K.realm = rn; K.mapAt = 0; K.pause = null; }
      explore(); regionBanner();
      // the two quests at the top of the list, in the corner
      const tw = town(), tk = tw ? (S.rev && S.rev.town !== undefined ? 'r' + S.rev.town : 'n' + Math.floor(now / 1500)) : '';
      if (tk !== K.trackR) {
        K.trackR = tk; const j = tw ? journal() : [], top = j.length && j[0].act ? [j[0]].concat(j.filter(q => !q.act).slice(0, 2)) : j.slice(0, 2), sig = JSON.stringify(top.map(q => [q.title, q.count, q.done, q.act])) + j.length; // in an act world: its goal, then two quests
        if (sig !== K.track) {
          K.track = sig; HD.quests.textContent = ''; HD.quests.hidden = !j.length;
          for (const q of top) { const r = h('span', (q.done ? 'done' : '') + (q.act ? ' goal' : '')); r.append(h('i'), h('b', '', q.title), h('small', '', q.done ? 'Done' : q.count || '')); HD.quests.append(r); }
          if (j.length > top.length) HD.quests.append(h('small', 'more', `and ${j.length - top.length} more`));
        }
      }
      const hint = firstSteps() || S.hint || ''; if (hint !== K.hint) { K.hint = hint; HD.hint.textContent = hint; HD.hint.hidden = !hint; }
    }
    const wc = S.byCode && S.world && S.world.code ? String(S.world.code) : ''; if (wc !== K.wcode) { K.wcode = wc; HD.wcode.hidden = !wc; HD.el.classList.toggle('coded', !!wc); HD.wcodeB.textContent = wc; HD.wcode.setAttribute('aria-label', `World code ${wc.split('').join(' ')}. Copy a link for friends`); }
    const onSrv = !!(S.world && S.world.srv); if (onSrv !== K.wsrv) { K.wsrv = onSrv; HD.wcodeS.hidden = !onSrv; HD.wcodeS.textContent = onSrv ? 'on the server' : ''; }
    const boss = S.boss, bk = boss ? boss.name + boss.hp : '';
    if (bk !== K.boss) { K.boss = bk; HD.boss.hidden = !boss; HD.el.classList.toggle('boss', !!boss); HD.boss.classList.toggle('fire', !!(boss && boss.fire)); HD.el.classList.toggle('fire', !!(boss && boss.fire)); HD.boss.classList.toggle('low', !!(boss && boss.fire && boss.hp <= 3)); if (boss) { HD.bossN.textContent = boss.name; HD.bossI.style.setProperty('--w', Math.max(0, Math.min(10, boss.hp)) * 10 + '%'); } }

    drawAct(now);
    // belt
    for (let i = 0; i < HOT; i++) fill(HD.slots[i], inv[i], i === S.held, 'Belt ' + (i + 1));
    // skills: cooldown sweep, mana, locked
    for (let s = 1; s <= 4; s++) {
      const g = HD.sk[s], sk = barSkill(s), rem = ((S.cd && S.cd[s]) || 0) - now, f = rem > 0 ? Math.min(1, rem / ((S.cdLen && S.cdLen[s]) || 1000)) : 0, fk = Math.round(f * 60);
      if (fk !== g.f) { g.f = fk; g.gem.style.setProperty('--cd', f.toFixed(3)); }
      const have = !!(sk && sk.rank), dry = have && mp < sk.mp, st = 'u-gem' + (have ? '' : sk ? ' locked' : ' empty') + (dry ? ' dry' : '') + (have && !dry && !f ? ' ready' : '');
      if (st !== g.st) { g.st = st; g.gem.className = st; }
    }
    const hk = heldSkill ? barSkill(heldSkill) : null; if (hk && hk.rank && now - lastCast > 200 && now >= ((S.cd && S.cd[heldSkill]) || 0) && mp >= hk.mp && !page) { Game.cast(heldSkill); lastCast = now; }
    const wk = eq[0] ? eq[0][0] : 0, sw = S.sel || ''; if (wk !== K.wpn || sw !== K.sw) { K.wpn = wk; K.sw = sw; HD.atkI.style.backgroundImage = wk && !sw ? icon(wk) : 'none'; HD.atkL.textContent = sw || (wk ? '' : 'Strike'); HD.atk.setAttribute('aria-label', sw || 'Attack'); HD.atk.classList.toggle('sel', !!sw); HD.selB._sp.textContent = sw; HD.selB.hidden = !sw; HD.selB.setAttribute('aria-label', sw); }
    const multi = Array.isArray(S.acts), ul = multi ? S.acts.slice(0, 3).filter(a => a && a.w) : S.usable ? [{ w: S.usable, to: S.talkTo && S.talkTo.name }] : [], uk = JSON.stringify(ul.map(a => [a.w, a.to, a.key])) + multi;
    if (uk !== K.use) {
      K.use = uk; useMulti = multi; HD.uses.hidden = !ul.length; HD.uses.classList.toggle('multi', multi);
      HD.useB.forEach((b, k) => { const a = ul[k]; b.hidden = !a; if (!a) return; const t = a.w === 'Talk' && a.to ? 'Talk to ' + a.to : String(a.w); b._sp.textContent = t; b._kb.textContent = a.key || ''; b._kb.hidden = !a.key; b.setAttribute('aria-label', t); });
    }

    // chat and game messages: a few fresh lines, or the last dozen while the chat box is open
    if (now - (K.logAt || 0) > 250) {
      K.logAt = now; const list = S.chat || [], lines = [];
      for (const e of list) { const id = e.at + '|' + e.k + '|' + e.m; if (!seenChat.has(id)) seenChat.set(id, K.fresh ? -1e9 : now); e._at = seenChat.get(id); }
      K.fresh = false; if (seenChat.size > 200) for (const id of seenChat.keys()) { if (seenChat.size <= 80) break; seenChat.delete(id); }
      const open = !HD.chat.hidden; for (const e of list.slice(open ? -12 : -5)) if (open || now - e._at < 9000) lines.push(e);
      const lk = (open ? 'o' : '') + lines.map(e => e.at + e.m).join('|');
      if (lk !== K.log) { K.log = lk; HD.log.textContent = ''; for (const e of lines) { const sp = h('span'); if (e.k) { const b = h('b', '', (e.name || 'Someone') + ': '); b.style.setProperty('--c', pcol(e.col)); sp.append(b); } sp.append(String(e.m)); HD.log.append(sp); } }
    }
    // fallen
    const dead = !!S.dead; if (dead !== K.dead) { K.dead = dead; HD.fallen.hidden = !dead; if (dead) { shut(false); releaseAll(); chat(false); } }
    if (dead) { const n = Math.ceil(((S.riseAt || 0) - now) / 1000), t = S.realm ? (n > 0 ? `You will wake at the stair in ${n}` : 'You will wake at the stair in a moment') : n > 0 ? `You will rise in ${n}` : 'You will rise in a moment'; if (HD.fallS.textContent !== t) HD.fallS.textContent = t; }
    // duels: an invitation both players must agree to, then a line with Yield while it lasts
    const can = typeof Game.duel === 'function', du = can && S.duel ? S.duel.from | 0 : 0, dw = can && S.duel ? S.duel.with | 0 : 0, name = k => { const w = (S.who || []).find(p => p[0] === k); return w ? w[1] : 'a player'; };
    const dk = du + '/' + dw + '/' + (du || dw ? name(du || dw) : '');
    if (dk !== K.duel) {
      K.duel = dk; HD.duel.hidden = !du || !!dw; HD.duel.textContent = ''; HD.fight.hidden = !dw; HD.yield.textContent = 'Yield';
      if (dw) HD.fightN.textContent = 'Duelling ' + name(dw);
      else if (du) { const r = h('div', 'u-row'); r.append(btn('u-btn go', 'Accept', () => Game.duel(du, true)), btn('u-btn', 'Decline', () => Game.duel(du, false))); HD.duel.append(h('span', '', `${name(du)} challenges you to a duel. Nobody dies: the loser is left on 1 life.`), r); }
    }
  }

  // ================= the tome =================
  const PAGES = ['bag', 'chest', 'craft', 'hero', 'quests', 'map', 'pause', 'talk', 'town'], TABS = [['bag', 'Bag', 'B'], ['craft', 'Craft', 'C'], ['hero', 'Hero', 'H'], ['quests', 'Quests', 'J'], ['map', 'Map', 'M']], LOOSE = ['craft', 'hero', 'quests', 'map', 'pause', 'talk', 'town'];
  const tsettle = () => { if (!tmany || !tAuto || tmany.size > 1) return; tsel = tmany.size ? [...tmany][0] : -1; tmany = null; };
  const TK = {}; let told = -1, tsel = -1, tmany = null, tAuto = false; // tmany: bag slots chosen to sell together, or null when not choosing several
  let page = '', sel = null, peek = null, half = false, drag = null, lastTap = null, many = null, manyAuto = false, tidyDue = false, tidyAt = 0, ptrType = '', noClick = 0, only = false, craftJump = false;
  const unshift = () => { if (typing()) return; if (window.scrollX || window.scrollY) window.scrollTo(0, 0); const e = document.scrollingElement; if (e && (e.scrollTop || e.scrollLeft)) e.scrollTop = e.scrollLeft = 0; if (document.body && document.body.scrollTop) document.body.scrollTop = 0; };
  const turned = () => { releaseAll(); unshift(); for (const ms of [80, 300, 700, 1500]) setTimeout(unshift, ms); for (const ms of [350, 900]) setTimeout(() => dispatchEvent(new Event('resize')), ms); }; // (the late resize: iOS can report the old screen size at the moment of the turn)
  addEventListener('orientationchange', turned); addEventListener('resize', () => { unshift(); setTimeout(unshift, 300); });
  if (window.visualViewport) { window.visualViewport.addEventListener('resize', () => setTimeout(unshift, 50)); window.visualViewport.addEventListener('scroll', () => setTimeout(unshift, 50)); }
  function buildTome() {
    const veil = TM.veil = h('div', 'u-veil'); veil.hidden = true; const tome = TM.el = h('section', 'u-tome u-plate'); tome.setAttribute('role', 'dialog'); tome.setAttribute('aria-modal', 'true');
    const tabs = h('div', 'u-tabs'); TM.tabs = [];
    for (const [id, label, key] of TABS) { const b = btn('u-tab', label, () => open(id)); b.append(h('kbd', '', key)); b.setAttribute('role', 'tab'); TM.tabs.push({ b, id }); tabs.append(b); }
    TM.title = h('h2'); TM.x = btn('u-x', 'Close', () => shut(true)); tabs.append(TM.title, TM.x);
    const pg = TM.page = h('div', 'u-page');

    // bag, worn gear and chest keep their slots for the whole visit
    const bag = PG.bag = h('div', 'u-bag'), left = h('div', 'u-left');
    BG.wornS = h('div', 'u-sect'); const worn = h('div', 'u-worn'); BG.eq = [];
    SLOTS.forEach((n, j) => { const d = h('div'), b = h('button', 'u-slot'); b.type = 'button'; wireSlot(b, 2, j); d.append(b, h('small', '', n)); worn.append(d); BG.eq.push(b); });
    BG.wornS.append(h('h3', '', 'Worn'), worn);
    BG.chestS = h('div', 'u-sect'); const cg = h('div', 'u-grid'); BG.chest = [];
    for (let i = 0; i < CHN; i++) { const b = h('button', 'u-slot'); b.type = 'button'; wireSlot(b, 1, i); cg.append(b); BG.chest.push(b); }
    BG.chestS.append(cg);
    const bagS = h('div', 'u-sect'), bg = h('div', 'u-grid'), bh = h('h3', '', 'Bag'); bh.append(h('small', '', `The first ${HOT} slots are your belt.`)); BG.bag = [];
    BG.selB = btn('u-btn sm u-selb', 'Select', () => { many = many ? null : new Set(); manyAuto = false; sel = peek = lastTap = null; half = false; drawBag(); }); BG.selB.dataset.f = 'select'; const bhr = h('div', 'u-hrow'); bhr.append(bh, BG.selB); BG.grids = left;
    for (let i = 0; i < INV; i++) { const b = h('button', 'u-slot' + (i < HOT ? ' belt' : '')); b.type = 'button'; wireSlot(b, 0, i); bg.append(b); BG.bag.push(b); }
    bagS.append(bhr, bg); left.append(BG.wornS, BG.chestS, bagS);
    BG.detail = h('div', 'u-detail'); bag.append(left, BG.detail);

    PG.craft = h('div', 'u-craft'); PG.hero = h('div', 'u-hero'); PG.pause = h('div', 'u-pause');
    PG.map = h('div', 'u-map'); PG.mapC = h('canvas'); PG.mapC.setAttribute('aria-label', 'Map of the world'); const dia = PG.dia = h('div', 'u-dia'), mzl = h('div', 'u-mapz'); PG.mapL = h('div', 'u-maplab'); PG.mapQ = h('div', 'u-mapq'); mzl.append(PG.mapC, PG.mapL); dia.append(mzl, PG.mapQ); PG.mapP = h('p', 'u-mute'); PG.map.append(dia, mapZoomSetup(dia), PG.mapP);
    PG.quests = h('div', 'u-quests'); PG.town = h('div', 'u-town');
    // talking to a villager: what they say, their work, their shelf, and your bag to sell from
    PG.talk = h('div', 'u-talk'); TK.head = h('div', 'u-say'); TK.quests = h('div', 'u-sect'); TK.lore = h('div', 'u-sect'); TK.shop = h('div', 'u-sect'); TK.bagS = h('div', 'u-sect'); TK.bagH = h('h3'); TK.offer = h('div', 'u-offer');
    const tg = h('div', 'u-grid'); TK.bag = [];
    for (let i = 0; i < INV; i++) { const b = h('button', 'u-slot'); b.type = 'button'; on(b, 'click', () => { const s = (S.inv || [])[i]; if (tmany) { if (s) tmany.has(i) ? tmany.delete(i) : tmany.add(i); tsettle(); } else if (s && tsel >= 0 && tsel !== i && !TK.selB.hidden) { tmany = new Set([tsel, i]); tAuto = true; tsel = -1; } else tsel = tsel === i || !s ? -1 : i; }); tg.append(b); TK.bag.push(b); }
    TK.selB = btn('u-btn sm u-selb', 'Select', () => { tmany = tmany ? null : new Set(); tAuto = false; tsel = -1; }); TK.selB.dataset.f = 'tselect'; const thr = h('div', 'u-hrow'); thr.append(TK.bagH, TK.selB); TK.grid = tg;
    TK.bagS.append(thr, tg, TK.offer); PG.talk.append(TK.head, TK.quests, TK.lore, TK.shop, TK.bagS);
    TM.more = h('div', 'u-more'); TM.more.hidden = true; pg.append(PG.bag, PG.craft, PG.hero, PG.quests, PG.map, PG.pause, PG.talk, PG.town); TM.low = h('div', 'u-low'); TM.base = h('div', 'u-base'); TM.base.append(TM.low, tabs); tome.append(TM.base, pg, TM.more); veil.append(tome); root.append(veil);
    on(veil, 'pointerdown', e => { if (e.target === veil) shut(true); });
  }
  const upright = () => !!S.touch && innerHeight >= innerWidth; // a phone held upright: what is done with the chosen item stands above the page buttons
  function open(name) {
    if (!S || S.phase !== 'play' || !PAGES.includes(name) || (S.dead && name !== 'pause')) return;
    if ((name === 'quests' && !town()) || (name === 'talk' && !talkView()) || (name === 'town' && !sheetView())) return;
    if (name === 'town' && town().sheet.re) { if (page !== 'town') town().sheet = null; return; } // the act's fresh numbers: an open panel redraws itself, a closed one stays shut
    if (!HD.end.hidden && name !== 'pause') return; horn(false);
    if (page === 'chest' && name !== 'chest') Game.op({ t: 'close' });
    if (page !== name) { leaveTalk(page); many = tmany = null; tidyDue = name === 'bag' || name === 'chest'; tidyAt = name === 'chest' ? performance.now() + 150 : 0; }
    if (name === 'hero' && page !== 'hero' && S.spts > 0 && !(S.pts > 0)) heroTab = 'skills';
    page = name; sel = peek = lastTap = null; half = false; tsel = -1; endDrag(); releaseAll(); chat(false);
    TM.veil.hidden = false; root.classList.add('paged'); TM.el.dataset.page = name; TM.low.textContent = ''; const tabbed = !['chest', 'pause', 'talk', 'town'].includes(name);
    for (const t of TM.tabs) { t.b.hidden = !tabbed || (t.id === 'quests' && !town()); t.b.setAttribute('aria-selected', t.id === name); }
    TM.title.hidden = tabbed; TM.title.textContent = name === 'chest' ? 'Chest' : name === 'talk' || name === 'town' ? '' : (S.world && S.world.name) || NAME;
    PG.bag.hidden = name !== 'bag' && name !== 'chest'; for (const p of LOOSE) PG[p].hidden = p !== name;
    K.detail = K.hero = K.craft = K.pause = K.talk = K.offer = K.sheet = K.jour = null; K.mapAt = 0; craftJump = name === 'craft'; TM.page.scrollTop = 0; drawTome(performance.now());
  }
  function shut(byPerson) { // byPerson: tell the host a chest was closed. main.js closing it for us needs no telling.
    if (!page) return; const was = page; page = ''; TM.veil.hidden = true; root.classList.remove('paged'); endDrag(); sel = peek = null; many = tmany = null;
    if (was === 'chest' && byPerson) Game.op({ t: 'close' });
    leaveTalk(was);
  }
  function leaveTalk(was) { told = -1; const t = town(); if (!t) return; if (was === 'talk') t.talking = null; else if (was === 'town') t.sheet = null; }
  function drawTome(now) {
    if (!page) return;
    if (page === 'bag' || page === 'chest') drawBag(); else if (page === 'craft') drawCraft(); else if (page === 'hero') drawHero(); else if (page === 'pause') drawPause(); else if (page === 'talk') drawTalk(); else if (page === 'town') drawTown(); else if (page === 'quests') drawQuests();
    else if (now - (K.mapAt || 0) > 700) { K.mapAt = now; drawMap(); }
    const bh = TM.base.offsetHeight; if (bh !== K.base) { K.base = bh; TM.el.style.setProperty('--base', bh + 'px'); }
    const more = TM.page.scrollHeight - TM.page.clientHeight - TM.page.scrollTop > 6; if (more !== K.more) { K.more = more; TM.more.hidden = !more; }
  }

  // ---- bag, worn gear, chest ----
  const boxOf = b => b === 0 ? S.inv || [] : b === 1 ? (S.chest ? S.chest.s : []) : S.eq || [];
  const slotAt = r => r ? boxOf(r.box)[r.i] : 0;
  const same = (r, box, i) => !!r && r.box === box && r.i === i;
  const endDrag = () => { if (drag) { clearTimeout(drag.hold); clearInterval(drag.roll); if (drag.g) drag.g.remove(); if (drag.over) drag.over.classList.remove('drop'); if (drag.b) drag.b.classList.remove('lift'); } drag = null; };
  const canScroll = b => { const p = b.closest('.u-page'); return !!p && p.scrollHeight > p.clientHeight + 1; };
  function lift(d, x, y) { // the item leaves its slot and follows the pointer. Items chosen by plain taps are let go; the Select mode keeps its taps
    const s = boxOf(d.box)[d.i]; if (!s || (many && !manyAuto)) return false;
    if (many) many = null;
    d.g = h('div', 'u-ghost' + (d.touch ? ' touch' : '')); d.g.style.backgroundImage = icon(s[0]); d.g.style.left = x + 'px'; d.g.style.top = y + 'px'; root.append(d.g); d.b.classList.add('lift');
    if (d.touch) try { navigator.vibrate && navigator.vibrate(8); } catch (x) {}
    d.ex = x; d.ey = y; d.roll = setInterval(() => { // held near the top or bottom edge of a long page, the page rolls on under the item
      const p = d.b.closest('.u-page'); if (drag !== d || !p) return; const r = p.getBoundingClientRect(), t = p.scrollTop;
      const up = r.top + 30 - d.ey, down = d.ey - (Math.min(r.bottom, innerHeight) - 30); // the deeper into the edge, the faster
      if (up > 0) p.scrollTop -= Math.min(9, 2 + up / 4); else if (down > 0) p.scrollTop += Math.min(9, 2 + down / 4);
      if (p.scrollTop !== t) hover(d, d.ex, d.ey);
    }, 16);
    drawBag(); return true;
  }
  function hover(d, x, y) { const o = slotUnder({ clientX: x, clientY: y }); if (o !== d.over) { if (d.over) d.over.classList.remove('drop'); if (o) o.classList.add('drop'); d.over = o; } }
  const slotUnder = e => { const t = document.elementFromPoint(e.clientX, e.clientY), b = t && t.closest ? t.closest('.u-slot[data-box]') : null; return b && root.contains(b) ? b : null; };
  // The same material keeps to one stack. Both helpers only send the host's own mv, which pours like onto like.
  const partOf = (s, id) => !!s && s[0] === id && ITEMS[id].stack > 1 && s[1] < ITEMS[id].stack;
  function moveTo(a, i, b, j, half) { // to an empty slot: across to the bag or a chest it first tops up the stacks already there, and only the rest takes the slot
    const s = boxOf(a)[i]; if (!s) return; const B = boxOf(b), across = a !== b && b < 2 && !B[j];
    if (half) { const k = across ? B.findIndex(d => partOf(d, s[0])) : -1; return Game.op({ t: 'mv', a, i, b, j: k < 0 ? j : k, half: true }); } // half: onto the stack over there if there is one; within one box it is a split and stays one
    if (across) B.forEach((d, k) => { if (partOf(d, s[0])) Game.op({ t: 'mv', a, i, b, j: k, half: false }); });
    Game.op({ t: 'mv', a, i, b, j, half: false }); // the host lets this one pass if nothing is left to move
  }
  function tidy(box) { // part stacks of one thing that lie apart in the bag or the chest are poured together when it is opened
    const B = boxOf(box).map(s => s && [s[0], s[1]]), first = {};
    B.forEach((s, i) => {
      if (!s || !partOf(s, s[0])) return; const f = first[s[0]], max = ITEMS[s[0]].stack;
      if (f === undefined) { first[s[0]] = i; return; }
      Game.op({ t: 'mv', a: box, i, b: box, j: f, half: false }); const k = Math.min(s[1], max - B[f][1]); B[f][1] += k; s[1] -= k;
      if (B[f][1] >= max) first[s[0]] = s[1] ? i : undefined;
    });
  }
  function wireSlot(b, box, i) {
    b.dataset.box = box; b.dataset.i = i;
    // A mouse drags at once. A finger drags at once too when the page cannot scroll; when it can, a swipe scrolls and the item is picked up after a short hold.
    on(b, 'pointerdown', e => {
      ptrType = e.pointerType; if (e.button) return; const touch = e.pointerType === 'touch', id = e.pointerId; endDrag();
      if (!touch) { e.preventDefault(); try { b.setPointerCapture(id); } catch (x) {} }
      drag = { box, i, b, x: e.clientX, y: e.clientY, id, g: null, over: null, touch, moved: false, hold: 0 };
      if (touch) drag.hold = setTimeout(() => { if (drag && drag.id === id && !drag.g) lift(drag, drag.x, drag.y); }, 220);
    });
    on(b, 'touchmove', e => { if (drag && drag.touch && (drag.g || !canScroll(b)) && e.cancelable) e.preventDefault(); }, { passive: false }); // the page stays still under a dragged item
    on(b, 'contextmenu', e => e.preventDefault());
    on(b, 'pointermove', e => {
      if (!drag || drag.id !== e.pointerId) return; const far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8;
      if (!drag.g) {
        if (!far) return;
        if (drag.touch && canScroll(b)) return endDrag(); // a swipe before the hold is over scrolls the page
        if (!lift(drag, e.clientX, e.clientY)) return;
      }
      if (far) drag.moved = true;
      drag.g.style.left = e.clientX + 'px'; drag.g.style.top = e.clientY + 'px';
      drag.ex = e.clientX; drag.ey = e.clientY; hover(drag, e.clientX, e.clientY);
    });
    on(b, 'pointerup', e => {
      const d = drag; if (!d || d.id !== e.pointerId) return; const to = d.g ? slotUnder(e) : null; endDrag();
      if (!d.g) { if (!d.touch) tapSlot(box, i, e.shiftKey, e.ctrlKey || e.metaKey); return; } // a finger's plain tap arrives as a click
      if (d.touch) noClick = performance.now();
      if (!to) return;
      const tb = +to.dataset.box, tj = +to.dataset.i;
      if (tb === d.box && tj === d.i) { if (d.touch && !d.moved) tapSlot(box, i); return; } // held and let go without moving: a tap
      if (boxOf(tb)[tj]) Game.op({ t: 'mv', a: d.box, i: d.i, b: tb, j: tj, half: half }); else moveTo(d.box, d.i, tb, tj, half);
      sel = null; lastTap = null;
    });
    on(b, 'pointercancel', endDrag);
    on(b, 'pointerenter', e => { if (e.pointerType === 'mouse' && !drag) peek = { box, i }; });
    on(b, 'pointerleave', () => { if (same(peek, box, i)) peek = null; });
    on(b, 'click', e => { if (performance.now() - noClick < 600) { ptrType = ''; return; } if (ptrType === 'touch' || e.detail === 0) tapSlot(box, i, e.shiftKey, e.ctrlKey || e.metaKey); ptrType = ''; });
  }
  function quick(box, i, id) { // the obvious thing to do with an item: across to the chest, on, off, or down the hatch. id: the item that will be there once the host has caught up
    const s = id ? [id, 1] : boxOf(box)[i]; if (!s) return; const it = ITEMS[s[0]];
    if (page === 'chest' && box < 2) Game.op({ t: 'quick', a: box, i, half });
    else if (box === 2) Game.op({ t: 'unequip', j: i });
    else if (it.gear) Game.op({ t: 'equip', i });
    else if (it.pot || it.food || it.scroll) Game.op({ t: 'eat', s: i });
  }
  function tapSlot(box, i, shift, ctrl) {
    const s = boxOf(box)[i], now = performance.now(), again = !!s && !!lastTap && same(lastTap, box, i) && now - lastTap.at < 400, k = box * 100 + i;
    // Plain taps choose: the first item is looked at, each further item joins it, and a tap on a chosen item takes it out again.
    // The Select button (or Ctrl with a mouse) starts the same thing with nothing chosen, and stays until Done.
    if (ctrl && !many && box < 2) { many = new Set(); manyAuto = false; if (sel && sel.box < 2 && slotAt(sel)) many.add(sel.box * 100 + sel.i); sel = null; }
    if (many) {
      if (manyAuto && again && box < 2) { many = null; sel = null; lastTap = null; quick(box, i); return; } // a quick second tap still means "use this one"
      if (box < 2 && s) many.has(k) ? many.delete(k) : many.add(k);
      else if (manyAuto && box === 2 && s) { many = null; sel = { box, i }; } // something worn is looked at by itself
      lastTap = many && many.has(k) ? { box, i, at: now } : null;
      settle(); half = false; drawBag(); return;
    }
    if (s && (shift || again)) { lastTap = null; sel = null; quick(box, i); return; }
    lastTap = { box, i, at: now };
    if (sel && !same(sel, box, i) && !s) { moveTo(sel.box, sel.i, box, i, half); sel = null; } // an empty slot: move it there
    else if (sel && s && !same(sel, box, i) && sel.box < 2 && box < 2 && slotAt(sel) && slotAt(sel)[0] === s[0] && ITEMS[s[0]].stack > 1 && s[1] < ITEMS[s[0]].stack) { Game.op({ t: 'mv', a: sel.box, i: sel.i, b: box, j: i, half }); sel = null; lastTap = null; } // a stack of the same material with room in it: pour onto it
    else if (sel && s && !same(sel, box, i) && sel.box < 2 && box < 2 && slotAt(sel)) { many = new Set([sel.box * 100 + sel.i, k]); manyAuto = true; sel = null; } // a second item: both are chosen now
    else sel = s && !same(sel, box, i) ? { box, i } : null;
    half = false; drawBag();
  }
  // Choosing by plain taps ends by itself: with one item left it is simply the chosen item again, with none nothing is chosen.
  function settle() { if (!many || !manyAuto || many.size > 1) return; const k = [...many][0]; sel = k === undefined ? null : { box: k / 100 | 0, i: k % 100 }; many = null; }
  function drawBag() {
    const chest = page === 'chest'; BG.wornS.hidden = chest; BG.chestS.hidden = !chest;
    if (tidyDue && S.inv) { tidyDue = false; tidy(0); }
    if (tidyAt && chest && S.chest && performance.now() >= tidyAt) { tidyAt = 0; tidy(1); } // a chest arrives in two halves, one straight after the other: give both a moment to land
    if (sel && !slotAt(sel)) sel = null; if (peek && !slotAt(peek)) peek = null;
    if (many) { for (const k of [...many]) if (!boxOf(k / 100 | 0)[k % 100] || (k >= 100 && !chest)) many.delete(k); settle(); }
    const pick = !!many; if (pick !== K.pick) { K.pick = pick; BG.grids.classList.toggle('picking', pick); BG.selB.textContent = pick ? 'Done' : 'Select'; BG.selB.setAttribute('aria-pressed', pick); }
    const chosen = (box, i) => many ? many.has(box * 100 + i) : same(sel, box, i);
    const inv = S.inv || [], eq = S.eq || [];
    for (let i = 0; i < INV; i++) fill(BG.bag[i], inv[i], chosen(0, i), (i < HOT ? 'Belt ' : 'Bag slot ') + (i + 1));
    for (let j = 0; j < EQN; j++) fill(BG.eq[j], eq[j], !many && same(sel, 2, j), SLOTS[j]);
    if (chest) { const cs = S.chest ? S.chest.s : []; for (let i = 0; i < CHN; i++) fill(BG.chest[i], cs[i], chosen(1, i), 'Chest slot ' + (i + 1)); }
    drawDetail();
  }
  const namesOf = list => { const n = list.map(s => itemName(s) + (s[1] > 1 ? ' × ' + s[1] : '')); return n.length > 3 ? n.slice(0, 3).join(', ') + ` and ${n.length - 3} more` : n.join(', '); };
  function drawMany() { // several items chosen: what can be done with all of them at once
    const chest = page === 'chest', keys = [...many].sort((a, b) => a - b), bag = keys.filter(k => k < 100), ch = keys.filter(k => k >= 100).map(k => k - 100);
    const key = JSON.stringify(['many', page, keys, keys.map(k => boxOf(k / 100 | 0)[k % 100]), upright()]); if (key === K.detail) return; K.detail = key; TM.low.textContent = '';
    const d = BG.detail; d.textContent = ''; const done = () => { many = null; drawBag(); };
    const row = h('div', 'u-do'), act = (f, label, fn, go) => { const b = btn('u-btn sm' + (go ? ' go' : ''), label, fn); b.dataset.f = f; row.append(b); return b; };
    if (!keys.length) d.append(h('p', 'u-mute', chest ? 'Tap every item you want to store or take. Tap one again to leave it out.' : 'Tap every item you want. Tap one again to leave it out.'));
    else { const head = h('div', 'u-mhead'); head.append(h('b', '', keys.length + ' chosen'), h('small', '', namesOf(keys.map(k => boxOf(k / 100 | 0)[k % 100])))); d.append(head); }
    if (keys.length === 2) { const [a, b] = keys.map(k => [k / 100 | 0, k % 100]), x = boxOf(a[0])[a[1]], y = boxOf(b[0])[b[1]]; // two chosen: they can change places (the same material would only pour together)
      if (x && y && !(x[0] === y[0] && ITEMS[x[0]].stack > 1)) act('m-swap', 'Swap places', () => { Game.op({ t: 'mv', a: a[0], i: a[1], b: b[0], j: b[1], half: false }); done(); }); }
    if (chest && bag.length) act('m-store', 'Store ' + bag.length, () => { for (const i of bag) Game.op({ t: 'quick', a: 0, i, half: false }); done(); }, 1);
    if (ch.length) act('m-take', 'Take ' + ch.length, () => { for (const i of ch) Game.op({ t: 'quick', a: 1, i, half: false }); done(); }, 1);
    if (bag.length) { const b = sure('u-btn sm', 'Drop ' + bag.length, () => { for (const i of bag) Game.op({ t: 'drop', i, half: false }); done(); }); b.dataset.f = 'm-drop'; row.append(b); } // asks "Sure?" first
    const all = (box, from) => () => { boxOf(box).forEach((s, i) => { if (s && i >= from) many.add(box * 100 + i); }); drawBag(); };
    act('m-all', chest ? 'All of the bag' : 'All', all(0, HOT)); if (chest) act('m-allc', 'All of the chest', all(1, 0));
    if (keys.length) act('m-none', 'None', () => { if (manyAuto) many = null; else many.clear(); drawBag(); });
    (upright() ? TM.low : d).append(row); if (!keys.length) d.append(h('p', 'u-why', 'All leaves your belt out. Done goes back to moving one item at a time.'));
  }
  function drawDetail() {
    if (many) return drawMany();
    const ref = peek && slotAt(peek) && !(sel && same(sel, peek.box, peek.i)) ? peek : sel, s = slotAt(ref), it = s ? ITEMS[s[0]] : null, mine = !!sel && ref === sel;
    const forge = !!(it && it.gear) && nearStation(S.w, S.x, S.y, 2), shards = it && it.gear ? countOf(S.inv, I.glim) : 0;
    const key = JSON.stringify([page, ref, mine, half, s, it && it.gear ? S.eq[it.slot] : 0, forge, shards, S.cls, upright()]);
    if (key === K.detail) return; K.detail = key; TM.low.textContent = '';
    const d = BG.detail; d.textContent = '';
    if (!s) { d.append(h('p', 'u-mute', page === 'chest' ? 'Tap an item to look at it, or several to choose them. Tap one again to leave it out. Tap twice to move it across, or an empty slot to put it there. Drag an item to move it, or onto another to swap them.' : 'Tap an item to look at it, or several to choose them. Tap one again to leave it out. Tap twice to wear or drink it, or an empty slot to move it. Drag an item to move it, or onto another to swap them.')); return; }
    const q = s[3] ? s[3][0] : 0, lines = itemLines(s), head = h('div', 'u-dhead'), ic = h('i'), tx = h('div'), nm = h('b', '', itemName(s) + (s[1] > 1 ? ' × ' + s[1] : ''));
    ic.style.backgroundImage = icon(s[0]); if (q) nm.style.setProperty('--q', qcol(q)); tx.append(nm, h('small', '', lines[0][0].toUpperCase() + lines[0].slice(1))); head.append(ic, tx); d.append(head);
    if (lines.length > 1) { const l = h('div', 'u-lines'); lines.slice(1).forEach(t => l.append(h('span', it.gear && !/^(Damage|Armour) \d/.test(t) ? 'pow' : '', t))); d.append(l); }
    const worn = it.gear && ref.box !== 2 ? S.eq[it.slot] : 0;
    if (worn) { const w = h('div', 'u-worn-now'), wn = h('b', '', itemName(worn)), wq = worn[3] ? worn[3][0] : 0; if (wq) wn.style.setProperty('--q', qcol(wq)); const top = h('span', '', 'You wear: '); top.append(wn); w.append(top); itemLines(worn).slice(1).forEach(t => w.append(h('span', '', t))); d.append(w); }
    if (!mine) return;
    const acts = h('div', 'u-do'), why = [], act = (label, fn, go, off) => { const b = btn('u-btn sm' + (go ? ' go' : ''), label, fn); b.disabled = !!off; acts.append(b); return b; }, i = ref.box === 2 ? -1 : ref.i;
    if (ref.box === 2) act('Take off', () => Game.op({ t: 'unequip', j: ref.i }), 1);
    else if (ref.box === 1) act(half ? 'Take half' : 'Take', () => Game.op({ t: 'quick', a: 1, i, half }), 1);
    else {
      if (page === 'chest') act(half ? 'Store half' : 'Store', () => Game.op({ t: 'quick', a: 0, i, half }), 1);
      if (it.gear) {
        const wrong = it.wpn && it.wpn !== CLASSES[S.cls].wpn; act('Wear', () => Game.op({ t: 'equip', i }), page !== 'chest', wrong);
        if (wrong) why.push(`Only a ${CLASSES.find(c => c.wpn === it.wpn).name} can wield this.`);
        if (q < 2) { const cost = q ? 8 : 3, ok = forge && shards >= cost; act(q ? 'Empower' : 'Awaken', () => Game.op({ t: 'ench', i }), 0, !ok); why.push(`${q ? 'Empowering' : 'Awakening'} it gives it new powers. It takes ${cost} rune shards (you have ${shards})${forge ? '' : ', beside a forge'}.`); }
      }
      if (it.pot || it.food || it.scroll) act(it.pot ? 'Drink' : it.scroll ? 'Read' : 'Eat', () => Game.op({ t: 'eat', s: i }), page !== 'chest');
      if (i >= HOT && !it.gear && (it.tool || it.place || it.floor !== undefined || it.pot || it.food)) act('Put on belt', () => { Game.op({ t: 'mv', a: 0, i, b: 0, j: S.held | 0, half: false }); sel = null; });
      act(half ? 'Drop half' : 'Drop', () => Game.op({ t: 'drop', i, half }));
    }
    if (ref.box !== 2 && s[1] > 1) { const hb = act('Half', () => { half = !half; drawBag(); }); hb.setAttribute('aria-pressed', half); }
    (upright() ? TM.low : d).append(acts); for (const t of why) d.append(h('p', 'u-why', t));
  }

  // ---- hero sheet ----
  function drawHero() {
    const c = S.c || {}, C = CLASSES[S.cls], st = S.st || [], sk = S.sk || [], hp = Math.ceil(S.hp || 0), mp = Math.floor(S.mp || 0);
    const T = tree(); if (T && tsk >= 0 && !T.skills[tsk]) tsk = -1;
    // life and mana change all the time: they are written into the page as it stands, so that a button is never rebuilt under a finger
    const vit = `${hp} of ${c.life}|${mp} of ${c.mana}`, live = () => { if (vit !== K.heroVit && PG.heroLife) { K.heroVit = vit; PG.heroLife.textContent = `${hp} of ${c.life}`; PG.heroMana.textContent = `${mp} of ${c.mana}`; } if (T) drawTree(T); };
    const key = JSON.stringify([S.cls, S.lvl, Math.round(S.xp || 0), S.pts, S.spts, st, sk, c, T ? heroTab : 0, !!S.touch]); if (key === K.hero) return live(); K.hero = key; K.heroVit = vit;
    refocus(PG.hero, () => {
      const box = PG.hero; box.textContent = '';
      const me = (S.who || []).find(p => p[0] === S.k), top = h('div', 'top'), xp = h('span', 'u-xp'), xi = h('i'), max = S.lvl >= MAXLVL, nd = need(S.lvl || 1);
      xi.style.setProperty('--w', (max ? 100 : Math.min(100, (S.xp || 0) / nd * 100)) + '%'); xp.append(xi);
      top.append(h('b', '', me ? me[1] : (S.profile && S.profile.name) || 'Hero'), h('span', 'u-mute', `Level ${S.lvl} ${C.name} · ${C.role}`), xp, h('span', 'u-mute u-num', max ? 'The highest level.' : `${Math.round(S.xp || 0)} of ${nd} experience to level ${S.lvl + 1}`));
      const a = h('div', 'u-sect'), ah = h('h3', '', 'Attributes'); if (S.pts > 0) ah.append(h('span', 'u-badge', S.pts + ' to spend')); a.append(ah);
      STATN.forEach((n, i) => {
        const r = h('div', 'u-stat'), v = h('span', 'v u-num', (c.st ? c.st[i] : st[i])), bonus = c.st ? c.st[i] - st[i] : 0, p = btn('u-plus', '+', () => Game.op({ t: 'stat', i }));
        if (bonus) v.append(h('small', '', `+${bonus} from gear`)); p.disabled = !(S.pts > 0); p.dataset.f = 'st' + i; p.setAttribute('aria-label', 'Raise ' + n);
        r.append(h('b', '', n), v, p, h('p', '', STATD[i].replace(/^[^:]+: /, '').replace(/^./, x => x.toUpperCase()))); a.append(r);
      });
      const nums = h('div', 'u-nums u-num'), num = (k, v) => { const e = h('span', '', v); nums.append(h('span', '', k), e); return e; };
      PG.heroLife = num('Life', `${hp} of ${c.life}`); PG.heroMana = num('Mana', `${mp} of ${c.mana}`); num('Damage', `${Math.round(c.min)} to ${Math.round(c.max)}`); num('Armour', c.armor);
      num('Critical strike', Math.round(c.crit) + '%'); num('Time between attacks', (+c.atk).toFixed(2) + ' s'); num('Movement speed', Math.round(c.speed / 4.1 * 100) + '%');
      if (c.leech) num('Life per hit', c.leech); if (c.thorns) num('Attackers take', c.thorns); if (c.mf) num('Better loot', '+' + c.mf + '%');
      const ns = h('div', 'u-sect'); ns.append(h('h3', '', 'In battle'), nums); const colA = h('div', 'u-sect'); colA.style.gap = '16px'; colA.append(a, ns);
      const s = h('div', 'u-sect'), sh = h('h3', '', 'Skills'); if (S.spts > 0) sh.append(h('span', 'u-badge', S.spts + ' to spend')); s.append(sh); s.style.gap = '10px';
      C.skills.forEach((k, i) => {
        const r = sk[i] | 0, row = h('div', 'u-sk-row' + (r ? '' : ' locked')), ic = h('i'), mid = h('div'), nm = h('b', '', k.n), pips = h('div', 'u-pips'), p = btn('u-plus', '+', () => Game.op({ t: 'skill', i }));
        ic.style.backgroundImage = skillIcon(S.cls, i); for (let n = 0; n < 10; n++) pips.append(h('i', n < r ? 'f' : ''));
        pips.setAttribute('aria-label', `Rank ${r} of 10`); nm.append(h('small', '', k.passive ? 'always on' : `${k.mp} mana · ready every ${k.cd} s${S.touch ? '' : ' · key ' + 'QER'[i]}`));
        const open = S.lvl >= k.lvl; mid.append(nm, pips, h('p', '', k.d(Math.max(1, r))));
        if (!open) mid.append(h('p', 'u-why', `Opens at level ${k.lvl}.`)); else if (!r) mid.append(h('p', 'u-why', 'Not learned yet. Spend a skill point.')); else if (r < 10) mid.append(h('p', 'u-why', 'Next rank: ' + k.d(r + 1)));
        p.disabled = !(S.spts > 0 && open && r < 10); p.dataset.f = 'sk' + i; p.setAttribute('aria-label', 'Raise ' + k.n); row.append(ic, mid, p); s.append(row);
      });
      if (!T) { delete box.dataset.tab; box.append(top, colA, s); return; }
      // with skill trees: on a narrow screen Attributes and Skills are two leaves of the page, on a wide one they stand side by side
      const seg = h('div', 'u-seg'), leaf = (id, label, n) => { const b = btn('', label, () => { heroTab = id; }); b.dataset.f = 'leaf-' + id; b.setAttribute('aria-pressed', heroTab === id); if (n > 0) b.append(h('span', 'u-badge', '+' + n)); seg.append(b); };
      leaf('attr', 'Attributes', S.pts); leaf('skills', 'Skills', S.spts); colA.classList.add('u-leaf-attr'); box.dataset.tab = heroTab; if (!PG.treeBox) { PG.treeBox = h('div', 'u-sect u-treeS'); PG.hero.addEventListener('click', e => { if (performance.now() < tapGuard) { e.stopPropagation(); e.preventDefault(); } }, true); } if (S.touch) { TM.low.textContent = ''; TM.low.append(seg); box.append(top, colA, PG.treeBox); } else box.append(top, seg, colA, PG.treeBox); // (the listener: the press that opened the page must not also land on what appears under the finger)
    });
    if (T) drawTree(T);
  }
  let heroTab = 'attr', tsk = -1, tapGuard = 0; // which leaf of the hero page shows on a narrow screen, the skill being read, and until when a tap on the page is ignored
  function drawTree(T) { // kept apart from the rest of the page, and only rebuilt when the tree itself changes
    const key = JSON.stringify([S.cls, S.lvl, S.spts, S.tr, S.bar, S.rs, tsk, countOf(S.inv || [], COIN()), !!S.touch]); if (key === K.tree && PG.treeBox.firstChild) return; K.tree = key;
    refocus(PG.treeBox, () => fillTree(T));
  }
  function fillTree(T) {
    const s = PG.treeBox, sh = h('h3', '', 'Skills'), tr = S.tr, lvl = S.lvl || 1, grid = h('div', 'u-tree'), onBar = i => S.bar.indexOf(i); s.textContent = '';
    sh.append(S.spts > 0 ? h('span', 'u-badge', S.spts + ' to spend') : h('small', '', 'A point comes with every level.')); s.append(sh);
    T.branches.forEach((b, k) => {
      const col = h('div', 'u-branch'); col.append(h('h4', '', b.n));
      T.skills.filter(x => x.br === k).sort((x, y) => x.row - y.row).forEach(x => {
        const r = tr[x.i] | 0, can = !Skills.why(S, x.i), n = btn('u-node' + (r ? ' has' : '') + (can ? ' can' : '') + (!r && !can ? ' shut' : '') + (x.passive ? ' pas' : '') + (tsk === x.i ? ' on' : ''), '', () => { tsk = tsk === x.i ? -1 : x.i; }), ic = h('i');
        ic.style.backgroundImage = treeIcon(S.cls, x.i); n.dataset.f = 'tn' + x.i; n.append(ic, h('span', '', x.n));
        if (r) n.append(h('em', '', r)); else if (lvl < x.lvl) n.append(h('em', 'lv', 'Lv ' + x.lvl));
        const bs = onBar(x.i); if (bs >= 0) { n.classList.add('onbar'); n.append(h('kbd', '', SKEYS[bs])); }
        n.setAttribute('aria-label', `${x.n}, rank ${r} of ${Skills.MAX}${x.passive ? ', always on' : ''}${lvl < x.lvl ? ', opens at level ' + x.lvl : ''}`); col.append(n);
      });
      grid.append(col);
    });
    s.append(grid);
    const d = h('div', 'u-tsk'), x = tsk >= 0 ? T.skills[tsk] : null;
    if (!x) d.append(h('p', 'u-mute', 'Tap a skill to read it. Round ones are always on. The others go on a skill button.'));
    else {
      const r = tr[x.i] | 0, why = Skills.why(S, x.i), head = h('div', 'u-dhead'), ic = h('i'), tx = h('div'), b = T.branches[x.br];
      ic.style.backgroundImage = treeIcon(S.cls, x.i); tx.append(h('b', '', x.n), h('small', '', `Rank ${r} of ${Skills.MAX} · ` + (x.passive ? 'always on' : `${x.mp} mana · ready every ${x.cd} s`))); head.append(ic, tx); d.append(head);
      const lines = h('div', 'u-lines'); if (r) lines.append(h('span', '', x.d(r, lvl))); if (r < Skills.MAX) lines.append(h('span', r ? 'pow' : '', (r ? 'Next rank: ' : '') + x.d(r + 1, lvl))); d.append(lines);
      if (why && r < Skills.MAX) d.append(h('p', 'u-why', why));
      const row = h('div', 'u-do'), lb = btn('u-btn sm go', r ? 'Raise' : 'Learn', () => Game.op({ t: 'learn', i: x.i })); lb.dataset.f = 'learn'; lb.disabled = !!why; if (r < Skills.MAX) row.append(lb); d.append(row);
      if (r && !x.passive) { // which skill button it sits on: the four buttons as they are now, tap one to put it there
        const pick = h('div', 'u-barpick'), at = onBar(x.i); pick.append(h('span', 'u-mute', at >= 0 ? 'On a skill button. Tap another to move it.' : 'Tap a skill button to put it there.'));
        const bar = h('div'); for (let k = 0; k < Skills.BAR; k++) { const cur = S.bar[k], bb = btn('u-bslot' + (k === at ? ' on' : ''), '', () => Game.op({ t: 'bar', s: k, i: x.i })), bi = h('i'); bi.style.backgroundImage = cur >= 0 ? treeIcon(S.cls, cur) : 'none'; bb.append(bi, h('kbd', '', SKEYS[k])); bb.dataset.f = 'bar' + k; bb.setAttribute('aria-label', `Skill button ${k + 1}: ${cur >= 0 ? T.skills[cur].n : 'empty'}`); bb.setAttribute('aria-pressed', k === at); bar.append(bb); }
        pick.append(bar); if (at >= 0) { const off = btn('u-btn sm', 'Take off', () => Game.op({ t: 'bar', s: at, i: -1 })); off.dataset.f = 'baroff'; pick.append(off); } d.append(pick);
      }
      d.append(h('p', 'u-why br', `${b.n}: ${b.d}`));
    }
    if (tr.some(v => v > 0)) { // start over: every point back. Free the first time, then paid in silver.
      const cost = Skills.cost(S) | 0, have = countOf(S.inv || [], COIN()), so = h('div', 'u-startover'), sb = sure('u-btn sm', 'Start over', () => Game.op({ t: 'unlearn' })); sb.dataset.f = 'unlearn'; sb.disabled = cost > have;
      so.append(sb, h('p', 'u-why', 'Hands back every skill point so you can spend them again. ' + (cost ? `It costs ${cost} silver${cost > have ? ` (you carry ${have})` : ''}.` : 'The first time is free.'))); s.append(so);
    }
    s.append(d); // last, so that it can stay in view at the foot of the page
  }

  // ---- crafting ----
  function drawCraft() {
    const inv = S.inv || [], near = [true, nearStation(S.w, S.x, S.y, 1), nearStation(S.w, S.x, S.y, 2)];
    const st0 = S.town && !S.realm && S.town.stock && S.town.stock.id ? S.town.stock : null, stock = id => st0 ? st0.g.get(id) || 0 : 0; // in a town of an act world its store counts as well as the bag
    const key = near.join() + '|' + only + '|' + inv.map(s => s ? s[0] + '.' + s[1] : 0).join() + (st0 ? '|' + st0.id + [...st0.g].join() : ''); if (key === K.craft) return; K.craft = key;
    const top = TM.page.scrollTop; let jump = null;
    refocus(PG.craft, () => {
      const box = PG.craft; box.textContent = '';
      const tg = btn('u-btn sm', 'Only what I can make now', () => { only = !only; drawCraft(); }); tg.setAttribute('aria-pressed', only); tg.dataset.f = 'only'; tg.style.justifySelf = 'start'; box.append(tg);
      if (st0) { const tn = S.town.towns.get(st0.id); box.append(h('p', 'u-mute', `You are in ${tn ? tn.name : 'town'}: what its store holds counts with your bag.`)); }
      let shown = 0;
      for (const st of [0, 1, 2]) {
        const head = h('h3', '', st ? 'At a ' + STATION[st].toLowerCase() : 'By hand'); if (st) head.append(h('small', '', near[st] ? 'One is close by.' : 'None close by. Stand next to one.')); const rows = [];
        RECIPES.forEach((R, n) => {
          if (R.station !== st || (typeof R.when === 'function' && !R.when())) return; const it = ITEMS[R.out], row = h('div', 'u-rc'), ic = h('i'), mid = h('div'), p = h('p', 'u-num'); let ok = near[st];
          for (const [id, k] of R.need) { const have = countOf(inv, id) + stock(id); if (have < k) ok = false; p.append(h('span', have >= k ? 'ok' : '', `${ITEMS[id].name} ${have}/${k}`)); }
          if (only && !ok) return;
          const what = itemLines(it.gear ? [R.out, 1, 0, [0, 1, 0, []]] : [R.out, 1, it.dur || 0]).filter(t => !/^Wear left/.test(t)).slice(0, 2).join(' · ');
          ic.style.backgroundImage = icon(R.out); mid.append(h('b', '', it.name + (R.n > 1 ? ' × ' + R.n : '')), h('small', '', what[0].toUpperCase() + what.slice(1)), p);
          const b = btn('u-btn sm' + (ok ? ' go' : ''), 'Make', () => Game.op({ t: 'craft', r: n })); b.disabled = !ok; b.dataset.f = 'r' + n; b.setAttribute('aria-label', 'Make ' + it.name); if (!ok) row.classList.add('no');
          row.append(ic, mid, b); rows.push(row);
        });
        if (!rows.length) continue; shown += rows.length; box.append(head, ...rows); if (st && near[st]) jump = head;
      }
      if (!shown) box.append(h('p', 'u-mute', 'Nothing yet. Gather sticks, flint and fibre, or stand next to a workbench or a forge.'));
    });
    if (craftJump) { craftJump = false; TM.page.scrollTop = jump ? Math.max(0, jump.offsetTop - TM.page.offsetTop - 6) : 0; } else TM.page.scrollTop = top;
  }

  // ---- map ----
  const MAPG = [[58, 74, 48], [70, 86, 52], [96, 90, 80], [80, 62, 46], [40, 66, 92], [26, 44, 70], [110, 74, 60], [100, 78, 52], [112, 106, 100], [52, 48, 60]];
  const MAPXG = { 10: [74, 70, 80], 11: [10, 9, 12], 12: [104, 44, 48] }, MAPXO = { 34: [16, 10, 20], 40: [40, 37, 46], 41: [236, 196, 96], 42: [128, 190, 232], 43: [200, 64, 52], 44: [170, 226, 232] };
  // zooming the map: mouse wheel, two-finger pinch, double tap, or the buttons under it; drag to move around once zoomed in.
  // The picture and the names sit in a layer that grows; the gold quest rings stay in the map box itself, so one that is out of view waits at the edge.
  const MZ = { z: 1, x: 0, y: 0, max: 8 };
  function mapZoom(nz, cx, cy) { // cx, cy: the spot that stays still, as parts of the map box (the middle when left out)
    nz = Math.max(1, Math.min(MZ.max, nz)); if (cx === undefined) { cx = .5; cy = .5; }
    const u = (cx - MZ.x) / MZ.z, v = (cy - MZ.y) / MZ.z; MZ.z = nz; MZ.x = cx - u * nz; MZ.y = cy - v * nz; mapPan(0, 0);
  }
  function mapPan(dx, dy) {
    MZ.x = Math.min(0, Math.max(1 - MZ.z, MZ.x + dx)); MZ.y = Math.min(0, Math.max(1 - MZ.z, MZ.y + dy)); const d = PG.dia; if (!d) return;
    d.style.setProperty('--z', MZ.z.toFixed(4)); d.style.setProperty('--fx', (MZ.x * 100).toFixed(3) + '%'); d.style.setProperty('--fy', (MZ.y * 100).toFixed(3) + '%'); d.classList.toggle('zoomed', MZ.z > 1.001);
    if (PG.mzOut) { PG.mzOut.disabled = MZ.z <= 1.001; PG.mzIn.disabled = MZ.z >= MZ.max - .001; PG.mzN.textContent = Math.round(MZ.z * 100) + '%'; }
  }
  function mapZoomSetup(dia) {
    const pts = new Map(), at = e => { const r = dia.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    let last = null, tap = 0;
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot((a[0] - b[0]) * 25, (a[1] - b[1]) * 14) || .001, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
    on(dia, 'wheel', e => { if (e.deltaY > 0 && MZ.z <= 1.001) return; e.preventDefault(); const p = at(e), dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; mapZoom(MZ.z * Math.exp(-Math.max(-150, Math.min(150, dy)) * (e.ctrlKey ? .012 : .0022)), p[0], p[1]); }, { passive: false });
    on(dia, 'pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button) return; try { dia.setPointerCapture(e.pointerId); } catch (x) {} const p = at(e); pts.set(e.pointerId, p); last = pts.size === 2 ? two() : null;
      if (pts.size === 1) { const now = performance.now(); if (now - tap < 320) { tap = 0; mapZoom(MZ.z > 1.001 ? 1 : 3, p[0], p[1]); } else tap = now; } else tap = 0;
    });
    on(dia, 'pointermove', e => {
      const was = pts.get(e.pointerId); if (!was) return; const p = at(e); pts.set(e.pointerId, p);
      if (pts.size === 1) { if (Math.abs(p[0] - was[0]) + Math.abs(p[1] - was[1]) > .004) tap = 0; if (MZ.z > 1.001) mapPan(p[0] - was[0], p[1] - was[1]); }
      else if (pts.size === 2) { const t = two(); if (last) { mapZoom(MZ.z * t.d / last.d, t.x, t.y); mapPan(t.x - last.x, t.y - last.y); } last = t; }
    });
    const up = e => { pts.delete(e.pointerId); last = null; }; on(dia, 'pointerup', up); on(dia, 'pointercancel', up);
    const row = h('div', 'u-mapzb'); PG.mzOut = btn('u-btn sm', '−', () => mapZoom(MZ.z / 1.6)); PG.mzIn = btn('u-btn sm', '+', () => mapZoom(MZ.z * 1.6)); PG.mzN = h('span', 'u-mute', '100%');
    PG.mzOut.setAttribute('aria-label', 'Zoom out'); PG.mzIn.setAttribute('aria-label', 'Zoom in'); PG.mzOut.dataset.f = 'mzout'; PG.mzIn.dataset.f = 'mzin'; PG.mzOut.disabled = true; row.append(PG.mzOut, PG.mzN, PG.mzIn); return row;
  }
  function drawMap() {
    const w = S.w; if (!w || !w.g) return; const cv = PG.mapC, f = S.realm && w.floor ? w.floor : null, sn = f ? seenOf(false) : null;
    // above: the whole land. Below: only the floor, and only what you have walked near.
    const side = f ? Math.max(f.w, f.h) : W, ox = f ? f.x0 - ((side - f.w) >> 1) : 0, oy = f ? f.y0 - ((side - f.h) >> 1) : 0;
    if (cv.width !== side || cv.height !== side) { cv.width = side; cv.height = side; mapZoom(1); }
    const g = cv.getContext('2d'), im = g.createImageData(side, side), d = im.data, A = art(), mg = (A && A.MAP) || MAPG, mo = (A && A.MAPO) || [];
    for (let py = 0; py < side; py++) for (let px = 0; px < side; px++) {
      const x = ox + px, y = oy + py, i = y * W + x, j = (py * side + px) * 4; let c = [6, 5, 8];
      if (x >= 0 && y >= 0 && x < W && y < H && (!f || (sn && sn[i]))) {
        const o = w.o[i];
        c = (o && (mo[o] || MAPXO[o] || (A && A.MAPO ? null : o === 14 ? [8, 8, 12] : o >= 20 ? [150, 120, 80] : o <= 2 ? [34, 50, 34] : o >= 8 && o <= 11 ? [84, 80, 92] : null))) || mg[w.g[i]] || MAPXG[w.g[i]] || [20, 20, 24];
      }
      d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const dot = (x, y, col, r) => { x = Math.floor(x) - ox; y = Math.floor(y) - oy; g.fillStyle = '#000'; g.fillRect(x - r - 1, y - r - 1, r * 2 + 3, r * 2 + 3); g.fillStyle = col; g.fillRect(x - r, y - r, r * 2 + 1, r * 2 + 1); };
    const tw = f ? null : town(), a = f ? null : act(), qs = []; let marks = 0;
    // the act's larger land: names and marks lie over the picture as words, where the tilted map would smear them
    const lk = a ? JSON.stringify([side, a.towns.map(t => [t.id, t.size, t.over, (tw.towns.get(t.id) || {}).name]), a.seals, a.done, a.king]) : '';
    if (lk !== K.mapL) {
      K.mapL = lk; PG.mapL.textContent = ''; PG.map.classList.toggle('act', !!a);
      if (a) {
        const pin = (x, y, cls, text, sub) => { const e = h('span', cls), px = (x + .5) / side - .5, py = (y + .5) / side - .5; e.style.left = (50 + 50 * (px - py)).toFixed(2) + '%'; e.style.top = (50 + 50 * (px + py)).toFixed(2) + '%'; if (!/^reg\b/.test(cls)) e.append(h('i')); e.append(h('b', '', text)); if (sub) e.append(h('small', '', sub)); PG.mapL.append(e); return e; };
        REGIONS.forEach((R, k) => { const d = k && REG.dir && REG.dir[k], c = d ? [side / 2 + d[0] * 86, side / 2 + d[1] * 86] : REG.town[k]; if (c) pin(c[0], c[1], 'reg' + (k ? '' : ' mid'), cap(R.name)); }); // the outer names sit a little beyond their town grounds
        if (REG.court) pin(REG.court[0], REG.court[1], 'court' + (a.king ? ' on' : ''), 'King’s court');
        for (const t of a.towns) { const at = tw.towns.get(t.id); if (at) pin(at.x, at.y, 'town s' + t.size + (t.over ? ' over' : ''), at.name, t.over ? 'Overrun' : Act.SIZE[t.size]); }
      }
    }
    if (a) for (const i of a.beacons || []) { const x = i % W - ox, y = Math.floor(i / W) - oy; g.fillStyle = '#000'; g.fillRect(x - 1, y - 1, 3, 3); g.fillStyle = '#ffd98a'; g.fillRect(x, y, 1, 1); }
    if (tw) {
      try { if (!a) for (const t of tw.towns.values()) { dot(t.x, t.y, '#bd9750', 1); marks++; } } catch (e) {}
      for (const q of journal()) if (q.where) { qs.push([Math.floor(q.where.x), Math.floor(q.where.y)]); marks++; }
    }
    for (const p of S.who || []) { const at = S.pos && S.pos[p[0]]; if (at && p[0] !== S.k && sameSpot(p[0])) dot(at[0], at[1], pcol(p[2]), 1); }
    if (typeof S.x === 'number') dot(S.x, S.y, '#fff', f ? 1 : a ? 3 : 2);
    // quest places: gold rings laid over the picture, above the names, the towns, friends and your own mark, so nothing hides them
    const qk = side + '|' + qs.join(';');
    if (qk !== K.mapQ) {
      K.mapQ = qk; PG.mapQ.textContent = '';
      for (const q of qs) { const e = h('i'), px = (q[0] - ox + .5) / side - .5, py = (q[1] - oy + .5) / side - .5, cl = (v, f) => 'clamp(13px, calc(' + v.toFixed(2) + '% * var(--z) + var(--f' + f + ')), calc(100% - 13px))'; e.style.left = cl(50 + 50 * (px - py), 'x'); e.style.top = cl(50 + 50 * (px + py), 'y'); PG.mapQ.append(e); }
    }
    const say = a ? 'You are the white mark. Friends show in their colours. Towns carry their names, road beacons are small lights, and quest places are ringed in gold.' : f ? `${S.realm.name}. The map fills in as you walk. Stairs down are gold, stairs up are blue.` : 'You are the white mark. Friends show in their colours.' + (marks ? ' Towns are brass squares, and quest places are ringed in gold.' : '');
    if (PG.mapP.textContent !== say) PG.mapP.textContent = say;
  }

  // ---- talking to townsfolk: speech, work, shop ----
  function questRow(q, i, where) {
    const r = h('div', 'u-quest' + (q.state === 'done' || q.done ? ' done' : '')), top = h('div', 'u-qtop');
    top.append(h('b', '', q.title), h('small', '', q.state === 'offered' ? 'New' : q.state === 'done' || q.done ? 'Ready to hand in' : q.count || 'Under way'));
    r.append(top, h('p', '', q.text || q.line || '')); if (q.reward) r.append(h('p', 'u-mute', 'Reward: ' + q.reward + '.'));
    if (where) r.append(h('p', 'u-mute', where));
    const row = h('div', 'u-do');
    if (q.button) { const b = btn('u-btn sm go', q.button.label, () => { if (q.button.op) Game.op(q.button.op); }); b.disabled = !q.button.op; b.dataset.f = 'qb' + i; row.append(b); }
    const drop = q.drop && (q.drop.op || (q.drop.t ? q.drop : null)); if (drop) { const b = sure('u-btn sm', 'Give up', () => Game.op(drop)); b.dataset.f = 'qd' + i; row.append(b); }
    if (row.childNodes.length) r.append(row);
    return r;
  }
  function drawTalk() {
    const v = talkView(); if (!v) { shut(false); return; }
    const inv = S.inv || [], silver = countOf(inv, COIN()), needy = (v.services || []).filter(x => x.needsItem), key = JSON.stringify([town().talking, silver, S.lvl, told, town().quests.map(q => q.k), (v.services || []).map(x => x.can ? x.can(inv) : 0)]);
    if (key !== K.talk) {
      K.talk = key; K.offer = null; TM.title.textContent = v.name || 'Stranger';
      refocus(PG.talk, () => {
        TK.head.textContent = ''; TK.head.append(h('small', '', [v.title, v.town].filter(Boolean).join(' of ')), h('p', '', v.line || '')); if (v.does) TK.head.append(h('p', 'u-mute u-does', v.does));
        TK.quests.textContent = ''; TK.quests.hidden = !v.quests.length;
        if (v.quests.length) { TK.quests.append(h('h3', '', 'Work')); v.quests.forEach((q, i) => TK.quests.append(questRow(q, i))); }
        // the old stories: tap a title to hear it, one at a time
        const lore = v.lore || []; TK.lore.textContent = ''; TK.lore.hidden = !lore.length;
        if (lore.length) { TK.lore.append(h('h3', '', v.loreTitle || 'Old stories')); lore.forEach((l, i) => { const b = btn('u-btn sm u-tale', l.title, () => { told = told === i ? -1 : i; }); b.dataset.f = 'lore' + i; b.setAttribute('aria-expanded', told === i); TK.lore.append(b); if (told === i) { const p = h('p', 'u-told', l.text); TK.lore.append(p); if (K.told !== i) setTimeout(() => { if (p.isConnected) p.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 0); } }); K.told = told; }
        const loose = (v.services || []).filter(x => !x.needsItem); TK.shop.textContent = ''; TK.shop.hidden = !v.sells && !loose.length;
        if (!TK.shop.hidden) {
          const hd = h('h3', '', v.sells ? 'For sale' : 'Services'); hd.append(h('small', '', `You carry ${silver} silver.`)); TK.shop.append(hd);
          const ware = (ic, name, note, price, can, fn, f, fn5) => {
            const r = h('div', 'u-ware'), i = h('i'), mid = h('div'), pr = h('span', 'u-price' + (can ? '' : ' poor'), price), b = btn('u-btn sm go', 'Buy', fn); i.style.backgroundImage = ic; mid.append(h('b', '', name), h('small', '', note)); b.disabled = !can; b.dataset.f = f; r.append(i, mid, pr);
            if (fn5) { const b5 = btn('u-btn sm', '× 5', fn5); b5.dataset.f = f + 'x'; b5.setAttribute('aria-label', 'Buy five'); r.append(b5); } r.append(b); TK.shop.append(r); return r;
          };
          const services = () => loose.forEach((x, i) => { const c = x.cost(null, S.lvl || 1), r = ware(x.ic ? icon(x.ic) : 'none', x.label, x.note || 'You will not know what is inside until you break the seal.', c, x.can ? x.can(inv) : silver >= parseInt(c, 10), () => Game.op(x.op(-1)), 'x' + i); if (x.verb) r.lastChild.textContent = x.verb; });
          if (v.svcFirst) services();
          v.shop.forEach((w, i) => {
            const r = ware(icon(w.id), w.name, w.left > 0 ? w.left + ' left' : 'Sold out until dawn', w.price + ' silver', !!w.op && silver >= w.price, () => Game.op(w.op), 'w' + i, w.op && w.left >= 5 && silver >= w.price * 5 ? () => Game.op(Object.assign({}, w.op, { c: 5 })) : null);
            // arms with magic or rare powers: the name in its colour and what it does underneath, as the bag shows it
            const lines = Array.isArray(w.lines) ? w.lines.slice(1) : []; if (w.quality > 0) { r.classList.add('q'); r.style.setProperty('--q', qcol(w.quality)); }
            if (lines.length) { const l = h('div', 'u-lines'); lines.forEach(t => l.append(h('span', /^(Damage|Armour) \d/.test(t) ? '' : 'pow', t))); r.children[1].append(l); }
          });
          if (v.sells && !v.shop.length) TK.shop.append(h('p', 'u-mute', 'The shelves are bare today.'));
          if (!v.svcFirst) services();
        }
        TK.bagS.hidden = !v.sells && !needy.length; TK.bagH.textContent = 'Your bag'; TK.bagH.append(h('small', '', v.sells ? 'Tap what you want to sell.' : 'Tap what you want worked on.')); TK.selB.hidden = !v.sells; if (!v.sells) tmany = null;
      });
    }
    if (TK.bagS.hidden) return;
    if (tsel >= 0 && !inv[tsel]) tsel = -1;
    if (tmany) { for (const i of [...tmany]) if (!inv[i]) tmany.delete(i); tsettle(); }
    const tp = !!tmany; if (tp !== K.tpick) { K.tpick = tp; TK.grid.classList.toggle('picking', tp); TK.selB.textContent = tp ? 'Done' : 'Select'; TK.selB.setAttribute('aria-pressed', tp); }
    for (let i = 0; i < INV; i++) fill(TK.bag[i], inv[i], tmany ? tmany.has(i) : i === tsel, 'Bag slot ' + (i + 1));
    const picks = tmany ? [...tmany].sort((a, b) => a - b) : null;
    const s = tsel >= 0 ? inv[tsel] : 0, ok = JSON.stringify([tsel, s, silver, K.talk.length, picks, picks && picks.map(i => inv[i])]); if (ok === K.offer) return; K.offer = ok;
    refocus(TK.offer, () => {
      const d = TK.offer; d.textContent = '';
      if (picks) { // several chosen: one price for the lot, and "Sure?" before it goes
        if (!picks.length) { d.append(h('p', 'u-mute', 'Tap every item you want to sell. Tap one again to leave it out.')); return; }
        const good = picks.filter(i => inv[i][0] !== COIN() && (v.offer(inv[i]) | 0) > 0), total = good.reduce((n, i) => n + (v.offer(inv[i]) | 0), 0), no = picks.length - good.length;
        d.append(h('b', '', picks.length + ' chosen'), h('small', 'u-mute', namesOf(picks.map(i => inv[i])))); if (no) d.append(h('p', 'u-mute', no === picks.length ? 'They have no use for any of this.' : `They have no use for ${no} of them. ${no > 1 ? 'Those stay' : 'That one stays'} with you.`));
        const row = h('div', 'u-do');
        if (good.length) { const b = sure('u-btn sm go', `Sell ${good.length} for ${total} silver`, () => { for (const i of good) Game.op(v.sell(i, false)); tmany = null; }); b.dataset.f = 'm-sell'; row.append(b); }
        const nb = btn('u-btn sm', 'None', () => { if (tAuto) tmany = null; else tmany.clear(); }); nb.dataset.f = 'm-none'; row.append(nb); d.append(row); return;
      }
      if (!s) { d.append(h('p', 'u-mute', v.sells ? 'Nothing chosen. Tap an item above to see what it would fetch, or several to sell them together. Tap one again to leave it out.' : 'Nothing chosen.')); return; }
      const q = s[3] ? s[3][0] : 0, nm = h('b', '', itemName(s) + (s[1] > 1 ? ' × ' + s[1] : '')); if (q) nm.style.setProperty('--q', qcol(q)); d.append(nm);
      const row = h('div', 'u-do'), i = tsel; let any = false;
      if (v.sells && s[0] !== COIN()) {
        const all = v.offer(s) | 0, part = s[1] > 1 ? v.offer([s[0], Math.ceil(s[1] / 2), s[2], s[3]]) | 0 : 0;
        if (all > 0) { const b = btn('u-btn sm go', `Sell for ${all} silver`, () => Game.op(v.sell(i, false))); b.dataset.f = 'sell'; row.append(b); any = true; if (part > 0) { const hb = btn('u-btn sm', `Sell half for ${part}`, () => Game.op(v.sell(i, true))); hb.dataset.f = 'half'; row.append(hb); } }
      }
      for (const x of needy) { const c = x.cost(s, S.lvl || 1); if (c) { const b = btn('u-btn sm', `${x.label}: ${c}`, () => Game.op(x.op(i))); b.dataset.f = 'svc' + x.key; row.append(b); any = true; } }
      if (any) d.append(row); else d.append(h('p', 'u-mute', s[0] === COIN() ? 'That is your silver.' : v.sells ? 'They have no use for this.' : 'There is nothing to be done with this here.'));
    });
  }
  // ---- the vigil fire: how the homestead is doing ----
  function drawTown() {
    const v = sheetView(); if (!v) { shut(false); return; }
    const key = JSON.stringify(town().sheet) + (v.act && Act.MATS ? Act.MATS.map(id => countOf(S.inv || [], id)).join() : ''); if (key === K.sheet) return; K.sheet = key; TM.title.textContent = town().sheet.name || 'Homestead';
    const old = PG.town.querySelector('input'), typed = old ? old.value : null;
    if (v.act) { refocus(PG.town, () => { PG.town.textContent = ''; actTown(v, typed); }); return; }
    refocus(PG.town, () => {
      const box = PG.town; box.textContent = '';
      const top = h('div', 'u-sect'), rn = h('div', 'u-renown'), counted = v.count !== undefined && v.count !== null; rn.append(h('b', '', counted ? v.count : v.renown), h('span', '', counted ? v.countLabel || '' : 'Renown')); top.append(h('h3', '', v.title), rn);
      if (v.next) top.append(h('p', '', v.next)); if (v.want) top.append(h('p', 'u-mute', v.want)); box.append(top);
      const cs = h('div', 'u-sect'); cs.append(h('h3', '', v.heading || 'What makes it a home'));
      for (const c of v.comfort || []) { const r = h('div', 'u-comfort' + (c.full ? ' full' : '')), bar = h('span', 'u-bar'), fl = h('i'); fl.style.setProperty('--w', Math.min(100, c.most ? c.have / c.most * 100 : 0) + '%'); bar.append(fl); r.append(h('span', '', c.label), h('small', '', c.full ? 'Enough' : `${c.have} of ${c.most}`), bar); cs.append(r); }
      box.append(cs); if (typeof v.rename !== 'function') return; // a town that cannot be renamed has no naming form
      const ns = h('form', 'u-sect'), lab = h('label', '', 'Name this place'), row = h('div', 'u-row'), inp = h('input'), go = btn('u-btn sm', 'Rename'); lab.htmlFor = 'u-tname';
      inp.type = 'text'; inp.id = 'u-tname'; inp.dataset.f = 'tname'; inp.maxLength = 18; inp.autocomplete = 'off'; inp.enterKeyHint = 'done'; inp.value = typed !== null ? typed : town().sheet.name || ''; go.type = 'submit'; go.dataset.f = 'tgo';
      on(ns, 'submit', e => { e.preventDefault(); const n = inp.value.trim(); if (n && n !== town().sheet.name) { Game.op(v.rename(n)); inp.blur(); toast('The name is carried to the fire.'); } });
      row.append(inp, go); ns.append(lab, row); box.append(ns);
    });
  }
  // a town of the act: its size, what the next growth takes, the bell, the store, the roads, and what it sends when the horn calls
  function actTown(v, typed) {
    const s = v.act, v2 = s.v === 2, box = PG.town, inv = S.inv || [], SZ = v2 ? ['Camp', 'Town'] : Act.SIZE || [], si = v2 ? (s.size > 2 ? 1 : 0) : s.size, A = Act.A || {}, nm = id => (ITEMS[id] ? ITEMS[id].name : 'Something'), mine = id => countOf(inv, id);
    const sec = (title, note) => { const d = h('div', 'u-sect'), t = h('h3', '', title); if (note) t.append(h('small', '', note)); d.append(t); box.append(d); return d; };
    const need = (d, id, have, most, f) => { const r = h('div', 'u-need' + (have >= most ? ' full' : '')), ic = h('i'), bar = h('span', 'u-bar'), fl = h('i'); ic.style.backgroundImage = icon(id); fl.style.setProperty('--w', Math.min(100, most ? have / most * 100 : 0) + '%'); bar.append(fl); r.dataset.f = f; r.append(ic, h('span', '', nm(id)), h('small', '', have >= most ? `${most} of ${most}` : `${have} of ${most}`), bar); d.append(r); };
    const cost = l => l.map(([id, n]) => `${n} ${nm(id).toLowerCase()}`).join(', '), stock = id => { const r = (s.st || []).find(x => x[0] === id); return r ? r[1] : 0; }, afford = l => l.every(([id, n]) => stock(id) >= n);
    const send = (b, m, f) => { on(b, 'click', () => Game.op(m)); b.dataset.f = f; return b; };
    // what it is
    const top = sec(v.title), sz = h('div', 'u-sizes'); SZ.forEach((n, i) => sz.append(h('span', i === si ? 'on' : i < si ? 'was' : '', n))); sz.setAttribute('aria-label', `Size ${si + 1} of ${SZ.length}: ${SZ[si]}`);
    top.append(sz, h('p', 'u-mute', v2 ? (s.pop >= 2 ? 'Its quest giver and its specialist live here.' : s.pop === 1 ? (s.size > 2 ? 'Its quest giver lives here. A specialist is on the way.' : 'Its quest giver lives here. A specialist comes when the town has held its night.') : 'Someone will see the smoke and come before long.') + (s.size > 2 ? ' Nothing will come for this town again.' : '') : `${s.pop} of ${s.most} settlers live here.` + (s.size > 2 ? ' A full town guards itself.' : '')));
    const alert = s.over ? `Overrun. ${s.over} still hold${s.over === 1 ? 's' : ''} it. Kill every one, and the town is yours again ${v2 ? 'as if it had held' : 'and grows as if it had won'}.` : s.pend === 2 ? 'Under attack. Keep them from the fire.' : s.pend === 1 ? 'The bell is rung. They come at nightfall.' : s.pend === 3 ? 'Another town is fighting. One fight at a time.' : '';
    if (alert) { const p = h('p', 'u-alert', alert); p.dataset.f = 'alert'; top.append(p); }
    // the next growth: goods, defences, the bell
    if (s.size < 3) {
      const g = sec(v2 ? 'The bell' : `To grow into a ${(SZ[s.size + 1] || 'town').toLowerCase()}`), cost = s.cost || [], goods = cost.every(([, have, n]) => have >= n), defs = (s.def || []).every(([, have, n]) => have >= n), carry = cost.some(([id, have, n]) => have < n && mine(id) > 0);
      if (cost.length) { g.append(h('p', 'u-lab', 'Goods in the store')); cost.forEach(([id, have, n], i) => need(g, id, have, n, 'cost' + i)); }
      if ((s.def || []).length) { g.append(h('p', 'u-lab', 'Defences standing by the fire')); s.def.forEach(([id, have, n], i) => need(g, id, have, n, 'def' + i)); if (!defs) g.append(h('p', 'u-mute', 'Make them under Craft and set them down near the fire.')); }
      if (s.has) g.append(h('p', '', s.has.length ? 'Standing by the fire: ' + s.has.map(([id, n]) => n + ' ' + ITEMS[id].name.toLowerCase() + (n > 1 && !/s$/.test(ITEMS[id].name) ? 's' : '')).join(', ') + '.' : 'No defences stand by the fire yet. Make them under Craft and set them down near it.'));
      if (s.lvl) g.append(h('p', '', `They will come in ${s.waves} waves, at about level ${s.lvl}.` + (v2 && s.dl ? ` Your defences are at level ${s.dl} of 5.` : '')));
      const row = h('div', 'u-do'), give = send(btn('u-btn sm', 'Give what I carry'), { t: 'agive', id: s.id }, 'agive'), bell = send(btn('u-btn sm go', s.pend === 1 ? 'Call them now' : 'Ring the bell'), s.pend === 1 ? { t: 'abell', id: s.id, now: 1 } : { t: 'abell', id: s.id }, 'abell');
      const noBell = v2 && !s.pend && !s.over && (s.ch === 1 ? 'This town has no bell yet. Build a church under Craft, by hand, and set it down 3 to 5 steps from the fire, on clear ground three steps wide.' : s.ch === 2 && (s.rb || !s.atc) ? 'The bell hangs in the church. Go to the church to ring it.' : ''); // rb: this host rings at the church's own prompt
      give.disabled = !carry; bell.disabled = s.pend === 1 ? false : !goods || !defs || !!s.pend || !!s.over; if (cost.length) row.append(give); if (!noBell) row.append(bell); if (row.children.length) g.append(row);
      if (noBell) { const p = h('p', '', noBell); p.dataset.f = 'nobell'; g.append(p); }
      g.append(h('p', 'u-mute', s.over || s.pend > 1 ? '' : s.pend === 1 ? 'Or wait for the dark. Calling them now starts the attack at once.' : goods && defs ? (v2 ? 'This town has one bell and one night. The bell brings the attack at nightfall. Hold the fire and the camp becomes a town, a specialist comes to live here, and nothing attacks it again. Whether you are ready is yours to judge.' : 'The bell brings an attack at nightfall. Hold the fire and the town grows. Whether you are ready is yours to judge.') : goods ? 'The bell can be rung once the defences stand.' : carry ? 'You carry some of what is missing.' : 'The settlers gather a little each minute. Bring the rest yourself.'));
    }
    // what the horn calls from here
    if (s.war) {
      const w = sec('When the horn calls', 'A full town sends help'), [shots, squad, c0, c1] = s.war, most = A.SHOTS || 3, K0 = (Act.STRIKE || [])[s.k] || { n: 'Strike', d: '' }, Q0 = (Act.SQUADS || [])[s.k] || { n: 'Squad', d: '' };
      const line = (name, note, state, full, label, c, op, f) => { const r = h('div', 'u-war' + (full ? ' full' : '')), mid = h('div'), b = send(btn('u-btn sm', label), op, f); mid.append(h('b', '', name), h('small', '', note), h('small', 'u-cost', full ? '' : `Now: ${cost(c)} from the store.`)); b.disabled = full || !afford(c); r.append(mid, h('em', '', state), b); w.append(r); };
      line(K0.n, K0.d, `${shots} of ${most}`, shots >= most, 'Make one now', c0 || [], { t: 'aarm', id: s.id, w: 0 }, 'arm0');
      line(Q0.n, Q0.d, squad ? 'Ready' : 'Not ready', !!squad, 'Ready them now', c1 || [], { t: 'aarm', id: s.id, w: 1 }, 'arm1');
      w.append(h('p', 'u-mute', 'The town makes both by itself in time. One strike and the squad are always kept for an attack or the King.'));
    }
    // the store, shared along finished roads
    const rows = (s.st || []).slice(), known = new Set(rows.map(r => r[0])); for (const id of Act.MATS || []) if (!known.has(id) && mine(id) > 0) rows.push([id, 0, 0]);
    const st = sec('Store', (s.to || []).length ? 'Shared along the road' : v2 ? 'What you put in, for everyone' : 'Gathered by the settlers');
    if (!rows.length) st.append(h('p', 'u-mute', v2 ? 'Empty. What you put in here, anyone can take out or craft with while in town.' : 'Nothing gathered yet.'));
    rows.forEach(([id, have, most], i) => {
      const r = h('div', 'u-ware u-stock'), ic = h('i'), mid = h('div'), lot = id === COIN() ? 100 : 10, take = send(btn('u-btn sm', 'Take ' + lot), { t: 'atake', id: s.id, i: id, n: lot }, 'take' + id), put = send(btn('u-btn sm', 'Put all'), { t: 'aput', id: s.id, i: id }, 'put' + id);
      ic.style.backgroundImage = icon(id); mid.append(h('b', '', nm(id)), h('small', '', (most ? `${have} of ${most}` : `${have}`) + (mine(id) ? `. You carry ${mine(id)}` : ''))); take.disabled = have < 1; put.disabled = !mine(id) || (most > 0 && have >= most); take.setAttribute('aria-label', `Take ${lot} ${nm(id)}`); put.setAttribute('aria-label', `Put in all your ${nm(id)}`);
      r.append(ic, mid, take, put); st.append(r);
    });
    // roads
    const rd = sec('Roads');
    if ((s.to || []).length) { const row = h('div', 'u-do'); s.to.forEach(([id, name, size]) => { const b = send(btn('u-btn sm u-ride'), { t: 'aride', id: s.id, to: id }, 'ride' + id); b.append(h('span', '', `Ride to ${name}`), h('small', '', v2 ? '' : SZ[size] || '')); row.append(b); }); rd.append(row); }
    else rd.append(h('p', 'u-mute', v2 ? (s.size < 3 ? 'Roads join towns that have held their night.' : 'No road yet. Set road beacons from here toward another town, each within 15 steps of the last light, and the road lays itself between them. A road lets you ride from fire to fire and shares the stores.') : s.size < 1 ? 'Roads need a hamlet at both ends.' : 'No road yet. Set road beacons from here toward another hamlet, each within 15 steps of the last light, and settlers pave between them. A road shares the stores and lets you ride.'));
    if (typeof v.rename !== 'function') return;
    const ns = h('form', 'u-sect'), lab = h('label', '', 'Name this place'), row = h('div', 'u-row'), inp = h('input'), go = btn('u-btn sm', 'Rename'); lab.htmlFor = 'u-tname';
    inp.type = 'text'; inp.id = 'u-tname'; inp.dataset.f = 'tname'; inp.maxLength = 18; inp.autocomplete = 'off'; inp.enterKeyHint = 'done'; inp.value = typed !== null ? typed : s.name || ''; go.type = 'submit'; go.dataset.f = 'tgo';
    on(ns, 'submit', e => { e.preventDefault(); const n = inp.value.trim(); if (n && n !== s.name) { Game.op(v.rename(n)); inp.blur(); toast('The name is carried to the fire.'); } });
    row.append(inp, go); ns.append(lab, row); box.append(ns);
  }
  function goalRow(q, i) { // one of the act's goals: no reward and nothing to hand in
    const r = h('div', 'u-quest goal' + (q.done ? ' done' : '')), top = h('div', 'u-qtop'); r.dataset.f = 'goal' + i;
    top.append(h('b', '', q.title), h('small', '', q.done ? 'Done' : q.count || '')); r.append(top, h('p', '', q.line || ''));
    if (q.where && !S.realm) r.append(h('p', 'u-mute', 'Marked on the map.')); return r;
  }
  // ---- the quest list ----
  function drawQuests() {
    const j = journal(), key = JSON.stringify(j.map(q => [q.id, q.title, q.line, q.count, q.done, q.where])) + !!S.realm; if (key === K.jour) return; K.jour = key;
    refocus(PG.quests, () => {
      const box = PG.quests; box.textContent = '';
      const goals = j.filter(q => q.act), work = j.filter(q => !q.act);
      if (goals.length) { const g = h('div', 'u-sect u-goals'); g.append(h('h3', '', 'Act one'), h('p', 'u-mute', 'What the land asks of you next.')); goals.forEach((q, i) => g.append(goalRow(q, i))); box.append(g); if (work.length || act()) box.append(h('h3', '', 'Work for the townsfolk')); }
      if (!work.length) { box.append(h('p', 'u-mute', 'No work taken yet. Townsfolk with a mark over their heads have something to ask of you.')); return; }
      box.append(h('p', 'u-mute', 'Quests are shared: everyone in the world works on them together, and everyone is paid.'));
      work.forEach((q, i) => box.append(questRow(q, i, q.where && !S.realm ? 'Marked on the map.' : '')));
    });
  }

  // ---- pause: the world, who is here, leaving ----
  function drawPause() {
    const wd = S.world || {}, who = S.who || [], key = JSON.stringify([wd, who, S.online, !!S.byCode, typeof Game.duel === 'function' && S.duel, S.where || 0, swKey()]); if (key === K.pause) return; K.pause = key;
    refocus(PG.pause, () => {
      const box = PG.pause; box.textContent = '';
      if (wd.code) { const c = h('div', 'u-sect'); c.append(h('h3', '', 'World code'), h('span', 'u-code', wd.code)); if (wd.srv) c.append(h('p', 'u-mute', 'This world runs on the server. Friends can join at any hour.')); if (S.byCode) { const cp = btn('u-btn sm', 'Copy link', copyLink); cp.dataset.f = 'copy'; cp.style.justifySelf = 'start'; c.append(h('p', '', 'Friends open this page, choose Join with a code, and type these four letters. Or send them the link.'), cp); }
        c.append(h('p', 'u-mute', wd.host ? 'This world lives on this device. It closes for everyone when you leave.' : 'You are a guest in this world.')); box.append(c); }
      const l = h('div', 'u-sect'); l.append(h('h3', '', who.length === 1 ? 'Here now: only you' : `Here now: ${who.length}`));
      const below = Object.values(S.where || {}).some(a => a && a[0] >= 0);
      for (const [k, name, col, cls, lvl] of who) {
        const r = h('div', 'u-who'), dot = h('i'), mid = h('div'); dot.style.setProperty('--c', pcol(col)); mid.append(h('b', '', name + (k === S.k ? ' (you)' : '')), h('small', '', ` Level ${lvl} ${CLASSES[cls] ? CLASSES[cls].name : ''}`)); if (below && placeOf(k)) mid.append(h('small', 'u-at', 'In ' + placeName(placeOf(k)))); r.append(dot, mid);
        const dw = S.duel ? S.duel.with | 0 : 0;
        if (k !== S.k && typeof Game.duel === 'function' && !dw && sameSpot(k)) { const b = btn('u-btn sm', S.duel && S.duel.from === k ? 'Accept duel' : 'Challenge', () => { Game.duel(k, true); shut(true); }); b.dataset.f = 'du' + k; r.append(b); } else r.append(h('span', 'u-mute', k === dw ? 'Duelling' : ''));
        l.append(r);
      }
      const acts = h('div', 'u-do'), inv = btn('u-btn', 'Invite friends', () => Game.invite(inv)), lv = btn('u-btn', 'Leave world', () => { if (lv.textContent === 'Leave world') { lv.textContent = 'Tap again to leave'; setTimeout(() => { lv.textContent = 'Leave world'; }, 3000); } else { shut(false); Game.leave(); } });
      inv.dataset.f = 'inv'; lv.dataset.f = 'lv'; inv.hidden = S.online === false || !!S.byCode; const back = btn('u-btn go', 'Back to the game', () => shut(true)); back.dataset.f = 'back'; acts.append(back, inv);
      if (typeof Game.backup === 'function') { const sv = btn('u-btn', 'Save to a file', () => Game.backup()); sv.dataset.f = 'sv'; acts.append(sv); }
      acts.append(lv);
      box.append(l, acts); const sw = h('div', 'u-switches'); switches(sw); box.append(sw);
      if (!S.touch) box.append(h('p', 'u-mute', 'Move with W A S D, attack with Space or the mouse, skills on Q E R, use things with F, pick a belt slot with 1 to 8.'));
    });
  }

  // ================= keys, frame, and what main.js calls =================
  function onKey(e) {
    if (!S) return;
    const box = page ? TM.page : S.phase !== 'play' ? MN.el : null, by = { ArrowUp: -70, ArrowDown: 70, PageUp: -.85, PageDown: .85, Home: -1e6, End: 1e6 }[e.key];
    if (box && by && !typing() && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); box.scrollTop += Math.abs(by) < 1 ? by * box.clientHeight : by; return; }
    if (S.phase !== 'play') { // the opening screens: any key leaves the title, Escape steps back
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (S.phase === 'joining') { if (e.key === 'Escape') { e.preventDefault(); Game.leave(); } return; }
      if (scr === 'title') { if (!/^(Tab|Shift|Control|Alt|Meta|CapsLock|F\d+)$/.test(e.key)) { e.preventDefault(); MN.scr.title.click(); } return; }
      if (e.key === 'Escape') { e.preventDefault(); if (typing()) document.activeElement.blur(); else if (backOf(scr)) go(backOf(scr)); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); if (!HD.end.hidden) HD.end.hidden = true; else if (!HD.chat.hidden) chat(false); else if (!HD.calls.hidden) horn(false); else if (page) shut(true); else if (Game.unselect && Game.unselect()) {} else open('pause'); return; }
    if (typing() || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, to = { b: 'bag', i: 'bag', c: 'craft', h: 'hero', m: 'map', j: town() ? 'quests' : '' }[k];
    if (!HD.end.hidden) return;
    if (to) { e.preventDefault(); if (page === to) shut(true); else open(to); }
    else if (k === 'Enter' && !page && (document.activeElement || {}).tagName !== 'BUTTON') { e.preventDefault(); chat(true); }
  }
  function init() {
    S = Game.S; root = document.getElementById('ui'); if (!root) { root = h('div'); root.id = 'ui'; document.body.append(root); }
    root.textContent = ''; buildMenu(); buildHud(); buildTome(); root.append(HD.toast);
    on(window, 'keydown', onKey); on(window, 'blur', releaseAll);
    on(document, 'visibilitychange', () => { if (document.hidden) releaseAll(); });
    frame(performance.now());
  }
  function frame(now) {
    if (!S || !root) return;
    const touch = !!S.touch; if (touch !== K.touch) { K.touch = touch; root.classList.toggle('touch', touch); if (!touch) releaseAll(); }
    if (S.phase !== phase) {
      const from = phase; phase = S.phase; const play = phase === 'play'; MN.el.hidden = play; HD.el.hidden = !play; K.vis = null;
      if (play) MN.embers.hidden = true; else if (from === 'play') { scr = 'main'; MN.el.scrollTop = 0; } // back from a world: the main menu, not the title
      if (!play) { shut(false); releaseAll(); chat(false); HD.end.hidden = true; HD.calls.hidden = true; HD.edge.classList.remove('low'); K.worlds = K.prof = K.files = K.sw = null; seen.clear(); HD.place.hidden = true; }
      else { for (const k of ['vit', 'char', 'pots', 'wpn', 'use', 'boss', 'wcode', 'wsrv', 'hint', 'log', 'dead', 'duel', 'realm', 'track', 'trackR', 'horn', 'callsK', 'callsAt', 'done', 'reg', 'regN', 'regC', 'mapL']) delete K[k]; HD.end.hidden = true; HD.calls.hidden = true; K.fresh = true; if (document.activeElement && root.contains(document.activeElement)) document.activeElement.blur(); }
    }
    if (phase === 'play') { drawHud(now); drawTome(now); } else drawMenu(now);
  }
  window.UI = {
    init, frame, toast, open, go, actWon, horn: () => { if (S && S.phase === 'play' && HD.end.hidden) horn(); }, // the act: main.js shows the end card when the act is won, and opens or shuts the horn's list on Z
    screen: () => (S && S.phase === 'play' ? 'play' : S && S.phase === 'joining' ? 'wait' : scr), // which opening screen shows: title, main, hero, worlds, join
    close(name) { if (!name || name === page) shut(false); },
    isOpen: () => !!page || !!(HD.end && !HD.end.hidden),
    input: () => { const atk = atkHeld || atkTap; atkTap = false; return { mx: stick.mx, my: stick.my, atk }; }
  };
})();
