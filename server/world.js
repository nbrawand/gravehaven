'use strict';
// Opens one world with the game's own rule files, exactly as the page does when a player hosts.
// Each world gets its own script context: the rule files keep some state in globals (Towns.live, patched methods),
// so two worlds must never share one. It also means a fault in one world cannot reach another.
const vm = require('vm'), fs = require('fs'), path = require('path');

const DIR = path.join(__dirname, 'game');
// Which files, and in which order, is written by sync-game.js from the page's own index.html (game/FILES.json).
let scripts = null, rules = '';
function load() {
  if (scripts) return;
  const list = JSON.parse(fs.readFileSync(path.join(DIR, 'FILES.json'), 'utf8'));
  scripts = list.files.map(f => new vm.Script(fs.readFileSync(path.join(DIR, f), 'utf8'), { filename: f }));
  rules = list.rules;
}

// KEEP IN STEP with startHost() in main.js: whatever the page does to make a host out of a save, do here.
const OPEN = '(save => { const host = new DungeonHost(save); Towns.attach(host, save); return host; })';

function openWorld(save) {
  load();
  const ctx = vm.createContext({ console, performance, setTimeout, clearTimeout, setInterval, clearInterval });
  for (const s of scripts) s.runInContext(ctx);
  // The save goes in as text, so the world never holds objects made outside its own context.
  const host = vm.runInContext(OPEN, ctx)(vm.runInContext('(' + JSON.stringify(save) + ')', ctx));
  // `wild` says which kind of map the world was made with. Rules older than the save read a kind they do not know as an
  // older one, which would put the wrong land under everything built: such a world is not opened, so it is never saved wrong.
  if ((save.wild || 0) !== (host.wild || 0)) throw new Error('it was made by a newer version of the game');
  return host;
}

// The reason a save cannot be taken, or ''. A save that passes has been opened once with the real rules.
const CODE = /^[A-Z]{4}$/;
function checkSave(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'not a saved world';
  if (s.v !== 2) return 'not a version 2 save';
  if (typeof s.code !== 'string' || !CODE.test(s.code)) return 'the world code must be four letters';
  if (!Number.isFinite(s.seed)) return 'the save has no map seed';
  try { const h = openWorld(s); h.tick(.1); h.snapshot(); h.save(); } catch (e) { return 'the world did not open: ' + (e && e.message || e); }
  return '';
}

module.exports = { openWorld, checkSave, CODE, rules: () => { load(); return rules; } };
