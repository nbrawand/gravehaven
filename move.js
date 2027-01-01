'use strict';
// Website copy only: the move from the old address (nbrawand.github.io/mattbox) to gravehaven.com.
// Saved worlds and heroes live in the browser's storage for one address, so a new address starts empty.
// On the old address this shows "Gravehaven has moved" with a button that opens the new address in a new tab and
// hands it everything under "mattbox." by postMessage. On the new address, opened that way (#bring), it takes them in:
// a copy of every key when nothing is there yet (same player id, same device id), otherwise the game's own
// "Load from a file" rules (never replaces a world, keeps the old player id so heroes in friends' worlds come back).
// Both sides check the other's origin. Does nothing inside Claude, on localhost or on any other address.
// Tests set window.MATTBOX_MOVE = { home, old } before this script. Test: mattbox-tests/move.test.js.
(() => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return; // a test that loads every script without a page
  const G = window.Game; if (!G || !G._ || window.claude) return;
  const cfg = window.MATTBOX_MOVE || {}, HOME = cfg.home || 'https://gravehaven.com/', OLD = cfg.old || 'https://nbrawand.github.io';
  const SWITCHED = true; // true since 2027-01-01: the old address sends players and their saves to the new one
  const homeOrigin = new URL(HOME).origin, here = location.origin, PRE = 'mattbox.';
  if (here !== homeOrigin && here !== OLD) return;
  const el = (tag, css, text) => { const e = document.createElement(tag); e.style.cssText = css; if (text) e.textContent = text; return e; };
  const font = 'font-family:Alegreya,Georgia,serif;', gold = '#c9a24b';
  const panel = () => {
    const back = el('div', `position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:calc(16px + env(safe-area-inset-top)) calc(16px + env(safe-area-inset-right)) calc(16px + env(safe-area-inset-bottom)) calc(16px + env(safe-area-inset-left));background:#0c0a08f2;color:#e8dcc0;${font}font-size:18px;line-height:1.45;overflow:auto;pointer-events:auto;-webkit-user-select:text;user-select:text`);
    const box = el('div', `max-width:460px;width:100%;box-sizing:border-box;padding:22px;border:1px solid ${gold};border-radius:8px;background:#14110f;text-align:center`);
    back.id = 'move-panel'; back.append(box); document.body.append(back);
    return { back, box, clear() { box.textContent = ''; }, close() { back.remove(); },
      title(t) { box.append(el('div', `font-family:Cinzel,Georgia,serif;font-weight:700;font-size:24px;color:${gold};margin-bottom:10px`, t)); },
      say(t) { const p = el('p', 'margin:0 0 12px', t); box.append(p); return p; },
      button(t, fn, plain) { const b = el('button', plain ? `display:block;margin:8px auto 0;padding:10px 14px;border:0;background:none;color:#b9ad92;text-decoration:underline;${font}font-size:17px;cursor:pointer` : `display:block;width:100%;margin:10px 0 0;min-height:52px;padding:10px 14px;border:1px solid ${gold};border-radius:6px;background:#2a2116;color:#fff5e2;${font}font-size:19px;font-weight:700;cursor:pointer`, t); b.type = 'button'; b.addEventListener('click', fn); box.append(b); return b; } };
  };
  const keys = () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PRE)) o[k] = localStorage.getItem(k); } return o; };
  const parse = v => { try { return JSON.parse(v); } catch { return null; } };
  const homeName = HOME.replace(/^https?:\/\//, '').replace(/\/$/, '');

  // ---------- the new address: take the saves in ----------
  if (here === homeOrigin) {
    try { const n = sessionStorage.getItem('mattbox.moveNote'); if (n) { sessionStorage.removeItem('mattbox.moveNote'); const P = panel(); P.title('Welcome to ' + homeName); P.say(n); P.button('Play', () => P.close()); } } catch {}
    if (location.hash !== '#bring') return;
    const clean = () => { try { history.replaceState(null, '', location.pathname); } catch {} };
    if (!window.opener) { clean(); return; }
    const P = panel(); P.title('Moving your worlds'); const line = P.say('Bringing your worlds and heroes across…');
    let got = false;
    const ask = setInterval(() => { try { window.opener.postMessage({ mattboxMove: 'ready' }, OLD); } catch {} }, 400);
    const giveUp = setTimeout(() => { if (got) return; clearInterval(ask); clean(); line.textContent = 'Nothing arrived from the old page. Go back to it and try again.'; P.button('Close', () => P.close()); }, 20000);
    addEventListener('message', e => {
      const d = e.data; if (got || e.origin !== OLD || !d || d.mattboxMove !== 'data' || !d.keys || typeof d.keys !== 'object') return;
      got = true; clearInterval(ask); clearTimeout(giveUp);
      let ok = true, note = '';
      try {
        const mine = parse(localStorage.getItem(PRE + 'me')) || {}, list = parse(localStorage.getItem(PRE + 'list2')) || [], played = parse(localStorage.getItem(PRE + 'played')) || {};
        const fresh = !mine.name && !list.length && !Object.keys(played).length;
        const put = (k, v) => { if (typeof k === 'string' && k.startsWith(PRE) && typeof v === 'string') localStorage.setItem(k, v); };
        if (fresh) { for (const k of Object.keys(d.keys)) put(k, d.keys[k]); }
        else {
          if (typeof d.file === 'string') G._.restoreText(d.file); // worlds and the old player id, by the rules of "Load from a file"
          for (const k of Object.keys(d.keys)) { // settings and marks this address does not have yet
            if (/^mattbox\.(w2\.|list2$|me$|dev$|played$)/.test(k) || localStorage.getItem(k) !== null) continue; put(k, d.keys[k]);
          }
          const theirs = parse(d.keys[PRE + 'played']), now = parse(localStorage.getItem(PRE + 'played')) || {}; // worlds played on the old address and not here
          if (theirs && typeof theirs === 'object') { let add = 0; for (const c of Object.keys(theirs)) if (!(c in now)) { now[c] = theirs[c]; add++; } if (add) localStorage.setItem(PRE + 'played', JSON.stringify(now)); }
        }
        for (const k of Object.keys(d.keys)) if (k.startsWith(PRE + 'w2.') && fresh && localStorage.getItem(k) !== d.keys[k]) ok = false; // a world did not fit
        localStorage.setItem(PRE + 'movedIn', JSON.stringify(Date.now()));
        const n = (parse(localStorage.getItem(PRE + 'list2')) || []).length;
        note = n ? `Your ${n === 1 ? 'world is' : n + ' worlds are'} here now, with your heroes. Play at ${homeName} from now on.` : `Your heroes are here now. Play at ${homeName} from now on.`;
      } catch (err) { ok = false; }
      try { e.source.postMessage({ mattboxMove: 'done', ok }, OLD); } catch {}
      clean();
      if (!ok) { line.textContent = 'Not everything could be brought across. On the old page, use “Save to a file”, then “Load from a file” here.'; P.button('Close', () => P.close()); return; }
      try { sessionStorage.setItem('mattbox.moveNote', note); } catch {}
      setTimeout(() => location.reload(), 150); // start again with the heroes and worlds that just arrived
    });
    return;
  }

  // ---------- the old address: say it has moved, hand the saves over ----------
  if (!SWITCHED && !cfg.on) return; // until the switch the old address plays as ever
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const moved = parse(localStorage.getItem(PRE + 'movedOut'));
  const P = panel();
  const start = () => {
    P.clear(); P.title('Gravehaven has moved');
    if (standalone) {
      P.say(`The game now lives at ${homeName}. This Home Screen copy keeps its own saves, so they move in a file:`);
      const ol = el('ol', 'text-align:left;margin:0 0 12px;padding-left:1.3em'); for (const t of ['Tap “Save to a file” below and keep the file.', `Open ${homeName} in Safari and add it to your Home Screen.`, 'Open that new copy, tap Play, then “Load from a file”.']) ol.append(el('li', 'margin:0 0 6px', t)); P.box.append(ol);
      P.button('Save to a file', () => G.backup());
    } else if (moved) {
      P.say(`You moved your worlds and heroes to ${homeName}. Play there from now on. Anything you do here stays here.`);
      const a = el('a', `display:block;margin:10px 0 0;padding:14px;border:1px solid ${gold};border-radius:6px;background:#2a2116;color:#fff5e2;font-weight:700;text-decoration:none`, 'Open ' + homeName); a.href = HOME; P.box.append(a);
      P.button('Move my worlds again', go, true);
    } else {
      P.say(`The game now lives at ${homeName}. Take your worlds and heroes with you, then play there from now on.`);
      P.button(`Move my worlds to ${homeName}`, go);
    }
    P.button('Not now, play here', () => P.close(), true);
  };
  let sent = false, done = false, timer = 0;
  function go() {
    sent = false; done = false; clearTimeout(timer);
    const w = window.open(HOME + '#bring'); // straight from the tap, or the browser will not open it
    P.clear(); P.title('Moving your worlds'); P.say(w ? `Look at the new tab. This page stays open until ${homeName} has everything.` : 'This browser would not open the new address.');
    timer = setTimeout(() => { if (done) return; P.clear(); P.title('That did not work here');
      P.say(`Your worlds are still safe on this page. Tap “Save to a file”, then open ${homeName}, tap Play and “Load from a file”.`);
      P.button('Save to a file', () => G.backup()); P.button('Try again', go, true); P.button('Not now, play here', () => P.close(), true); }, w ? 25000 : 50);
  }
  addEventListener('message', e => {
    const d = e.data; if (e.origin !== homeOrigin || !d) return;
    if (d.mattboxMove === 'ready' && !sent) {
      sent = true; let file = ''; try { file = G._.backupText('').text; } catch {}
      try { e.source.postMessage({ mattboxMove: 'data', keys: keys(), file }, homeOrigin); } catch { sent = false; }
    }
    if (d.mattboxMove === 'done' && d.ok && !done) {
      done = true; clearTimeout(timer); try { localStorage.setItem(PRE + 'movedOut', JSON.stringify(Date.now())); } catch {}
      P.clear(); P.title('Moved'); P.say(`Your worlds and heroes are at ${homeName} now. Play there from now on, and change your bookmark or Home Screen icon to it.`);
      const a = el('a', `display:block;margin:10px 0 0;padding:14px;border:1px solid ${gold};border-radius:6px;background:#2a2116;color:#fff5e2;font-weight:700;text-decoration:none`, 'Open ' + homeName); a.href = HOME; P.box.append(a);
    }
  });
  start();
})();
