'use strict';
// Lists the worlds this server keeps, the last one played first: node worlds.js   (or ./worlds.sh)
const fs = require('fs'), path = require('path'), Store = require('./store-file');
const dir = process.env.DATA_DIR || path.join(__dirname, 'data');
(async () => {
  const rows = [];
  if (fs.existsSync(dir)) { const store = new Store(dir); for (const code of await store.list()) { const s = await store.get(code); if (s) rows.push({ code, name: s.name || 'World', at: Number(s.at) || 0, heroes: Object.keys(s.pl || {}).length }); } }
  if (!rows.length) return console.log('No worlds here yet. ./install.sh "Our world" makes one.');
  const when = r => r.heroes ? new Date(r.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'not played yet';
  console.log('CODE  ' + 'NAME'.padEnd(16) + 'LAST PLAYED');
  for (const r of rows.sort((a, b) => b.at - a.at)) console.log(r.code + '  ' + r.name.padEnd(16) + when(r));
})();
