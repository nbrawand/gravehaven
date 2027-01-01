'use strict';
// MattBox: the story of act 1, told as text at the right moments (Nick, 2026-12-31: no sound, no movies, "just add text at the right
// times"). A screen file, loaded last and only in a page; the game plays on without it. The only global it makes is Story.
//
// In a world of kind 4, Ceckard Dain's words come up by themselves as a card, once for each world on this device:
//   dain    when he first stands by the new fire          his greeting there (TOWN.ACTSAY.reeve.camp)
//   church  when the first town's church is set down      what he says of the bell (the start of quest a1bell)
//   night   when the first town has held its night        that the fire is safe, and must be carried on (a1bell, a1next)
//   end     when the King has fallen                      his greeting from then on (TOWN.ACTSAY.reeve.end)
// A card waits until it is calm: no attack, no King, no open panel, nobody hurt or fallen, not in a dungeon. One tap or key closes it.
// Being hurt closes it too, and it comes again later. Everything it says can be read again by talking to Dain.
// The last three only come up when this page saw the moment happen, so a world that is already past them shows nothing old.
// What was shown is kept by world code in localStorage (mattbox.told); a world that saw the earlier movies (mattbox.movies) counts as told.
(() => {
  if (typeof document === 'undefined' || typeof window === 'undefined' || window.Story) return; // never on a server, never twice
  const BIT = { dain: 1, church: 2, night: 4, end: 8 }, OLD = { dain: 2, end: 4 }; // OLD: the same moment among the bits of the earlier movies
  const get = k => { try { const o = JSON.parse(localStorage.getItem(k)); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
  const seen = (code, name) => !!((get('mattbox.told')[code] | 0) & BIT[name]) || !!(OLD[name] && (get('mattbox.movies')[code] | 0) & OLD[name]);
  const mark = (code, name) => { if (!code) return; try { const o = get('mattbox.told'), v = (o[code] | 0) | BIT[name]; delete o[code]; o[code] = v; const k = Object.keys(o); while (k.length > 80) delete o[k.shift()]; localStorage.setItem('mattbox.told', JSON.stringify(o)); } catch {} };
  const S = () => (window.Game && Game.S) || null;
  const act = s => s && s.phase === 'play' && s.town && s.town.act && s.town.act.v2 ? s.town.act : null;
  const dain = s => { const r = TOWN.ROLES.findIndex(r => r.key === 'reeve'); for (const n of s.town.folk.values()) if (n.role === r) return n; return null; };
  const first = (text, n) => (text.match(/[^.?!]+[.?!]+/g) || [text]).slice(0, n).join('').trim(); // the first n sentences
  const quest = k => TOWN.QUESTS[TOWN.QUEST[k]] || { ask: '', done: '' };
  const WORDS = { // each moment's text, taken from the words the game already has
    dain: () => TOWN.ACTSAY.reeve.camp[0],
    church: () => first(quest('a1bell').ask, 3),
    night: v => TOWN.fill(first(quest('a1bell').done, 2), v) + '\n\n' + first(quest('a1next').ask, 2),
    end: () => TOWN.ACTSAY.reeve.end[0]
  };

  let world = '', was = null, enter = 0, hp = 0, hurtAt = -1e9, queue = [], open = null, box = null, auto = true;
  try { auto = localStorage.getItem('mattbox.nostory') !== '1'; } catch {}

  function build() {
    const root = document.getElementById('ui'); if (!root) return null;
    const css = document.createElement('style');
    css.textContent = '#ui .s-told { position: absolute; inset: 0; z-index: 7; pointer-events: auto; display: grid; place-items: end center; padding: calc(12px + var(--st, 0px)) calc(12px + var(--sr, 0px)) calc(96px + var(--sb, 0px)) calc(12px + var(--sl, 0px)); background: linear-gradient(#05030400, #050304c0 55%); overflow-y: auto; }'
      + '#ui .s-told[hidden] { display: none; }'
      + '#ui .s-told .u-plate { display: grid; gap: 8px; width: min(100%, 520px); padding: 16px 18px 12px; text-align: left; cursor: pointer; }'
      + '#ui .s-told small { font: 600 12px var(--display); letter-spacing: .14em; text-transform: uppercase; color: var(--brass); }'
      + '#ui .s-told p { white-space: pre-line; font-size: 18px; font-style: italic; line-height: 1.38; text-wrap: pretty; }'
      + '#ui .s-told .s-go { font-style: normal; font-size: 13px; color: var(--ash); text-align: right; }'
      + '@media (max-height: 420px) { #ui .s-told { place-items: center; padding-bottom: 12px; } #ui .s-told p { font-size: 16px; } }';
    document.head.append(css);
    box = document.createElement('div'); box.className = 's-told'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite');
    const plate = document.createElement('div'), who = document.createElement('small'), p = document.createElement('p'), go = document.createElement('p');
    plate.className = 'u-plate'; go.className = 's-go'; plate.append(who, p, go); box.append(plate); box._who = who; box._p = p; box._go = go;
    box.addEventListener('click', e => { e.stopPropagation(); close(true); });
    for (const t of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown']) box.addEventListener(t, e => e.stopPropagation());
    (root.querySelector('.u-hud') || root).append(box); return box;
  }
  function show(c, now) {
    if (!box && !build()) return false;
    const s = S(); box._who.textContent = c.who; box._p.textContent = c.text; box._go.textContent = s && s.touch ? 'Tap to go on' : 'Click or press Space to go on';
    box.hidden = false; open = { ...c, at: now }; Story.on = true; try { if (window.Game && Game._ && Game._.keys) Game._.keys.clear(); } catch {} return true;
  }
  function close(read) { // read: the player closed it, so it is told. Otherwise it was pushed aside and comes again.
    if (!open) return; const c = open; open = null; Story.on = false; if (box) box.hidden = true;
    if (read) { if (performance.now() - c.at < 350) { open = c; Story.on = true; box.hidden = false; return; } mark(c.code, c.name); } else queue.unshift({ name: c.name, code: c.code, who: c.who, text: c.text });
  }
  function ask(name, code, s, a) { // put a moment in line, once
    if (seen(code, name) || queue.some(c => c.name === name) || (open && open.name === name)) return;
    const t = a.towns[0] && s.town.towns.get(a.towns[0].id), d = dain(s); let text = ''; try { text = WORDS[name]({ town: t ? t.name : '' }); } catch {}
    if (text) queue.push({ name, code, who: d ? d.name : 'Ceckard Dain', text });
  }
  function watch(now) {
    const s = S(), a = act(s); if (!s || s.phase !== 'play' || !s.world) { world = ''; was = null; queue = []; if (open) close(false), queue = []; return; }
    const code = s.world.code || '?'; if (code !== world) { world = code; enter = now; was = null; queue = []; hp = s.hp; if (open) close(false), queue = []; }
    if (s.hp < hp - .5) hurtAt = now; hp = s.hp;
    if (!a || typeof TOWN === 'undefined' || !TOWN.ACTSAY || !auto) return;
    const t1 = a.towns[0], won = !!t1 && t1.size > 2, ch = t1 ? t1.ch | 0 : 0; // ch: 1 no church yet, 2 a church stands, 0 a host that does not say
    if (was && was.id === (t1 ? t1.id : -1)) { // only what this page saw happen
      if (was.ch === 1 && ch === 2 && !won) ask('church', code, s, a);
      if (!was.won && won) ask('night', code, s, a);
      if (!was.done && a.done) ask('end', code, s, a);
    }
    was = { id: t1 ? t1.id : -1, ch, won, done: a.done };
    if (t1 && !won && !a.done && !seen(code, 'dain') && now - enter > 1500) { const d = dain(s), n = d && d.town === t1.id && (s.town.near || []).find(f => f.id === d.id); if (n && Math.hypot(n.x - s.x, n.y - s.y) < 9 && !n.moving) ask('dain', code, s, a); }
    const calm = !s.realm && !s.dead && !(a.sg && a.sg.on) && !a.king && now - hurtAt > 4000;
    if (open) { if (!calm) close(false); return; }
    if (queue.length && calm && !(window.UI && UI.isOpen && UI.isOpen())) show(queue.shift(), now);
  }
  function hook() { // the game's screens: hold the hero still while a card is up, and look at the world each frame
    if (!window.UI || UI._story) return; UI._story = 1; const isOpen = UI.isOpen, input = UI.input, frame = UI.frame;
    UI.isOpen = function () { return !!open || isOpen.apply(this, arguments); };
    if (input) UI.input = function () { return open ? { mx: 0, my: 0, atk: false } : input.apply(this, arguments); };
    UI.frame = function () { const r = frame.apply(this, arguments); try { watch(performance.now()); } catch {} return r; };
  }
  addEventListener('keydown', e => { if (!open) return; if ([' ', 'Enter', 'Escape', 'ArrowRight'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); close(true); } }, true);
  window.Story = { on: false, get auto() { return auto; }, set auto(v) { auto = !!v; }, WORDS, _: { seen, mark, get open() { return open; }, get queue() { return queue; }, close, watch } };
  hook(); if (!window.UI) { const t = setInterval(() => { if (window.UI) { hook(); clearInterval(t); } }, 200); }
})();
