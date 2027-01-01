'use strict';
// Copies the game's rule files into game/, so this server runs the same rules as the page: node sync-game.js [game folder]
// Which files are rules is read from the page itself: every script index.html loads, in its order, except the ones that
// only draw, sound or connect. So a rule file added to the game later is picked up here.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SCREEN = new Set(['artdata.js', 'artdata2.js', 'art.js', 'ui.js', 'net.js', 'audio.js', 'main.js', 'peerjs.min.js', 'server-link.js', 'site.js']);
// The game folder: the one named, else the folder above this one when the game's page is there (nbrawand/mattbox),
// else its play/ folder (nbrawand/gravehaven, where a landing page sits at the root and the game is under play/).
const isGame = d => { try { return /<script\s+src="game\.js/.test(fs.readFileSync(path.join(d, 'index.html'), 'utf8')); } catch { return false; } };
const up = path.join(__dirname, '..');
const src = path.resolve(process.argv[2] || (isGame(up) ? up : path.join(up, 'play'))), out = path.join(__dirname, 'game');
const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script\s+src="([^"?]+)(?:\?[^"]*)?"/g)].map(m => m[1]).filter(f => !/^https?:/.test(f) && !SCREEN.has(f));
if (!files.includes('game.js')) throw new Error('index.html in ' + src + ' does not load game.js');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
const h = crypto.createHash('sha256');
for (const f of files) { const b = fs.readFileSync(path.join(src, f)); fs.writeFileSync(path.join(out, f), b); h.update(f + '\n'); h.update(b); }
fs.copyFileSync(path.join(src, 'net.js'), path.join(out, 'net.js')); // not a rule: how a host and its friends talk, used by by-code.js
const rules = h.digest('hex').slice(0, 10);
fs.writeFileSync(path.join(out, 'FILES.json'), JSON.stringify({ files, rules }) + '\n');
console.log('rules ' + rules + ': ' + files.join(' '));
