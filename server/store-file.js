'use strict';
// Saved worlds as files: <dir>/<CODE>.json, with the one before kept as <CODE>.prev.json and the first save of each of
// the last seven days of play kept as <CODE>.day-YYYYMMDD.json, so a world can be put back after a bad update.
// A save is written to a temporary file and renamed, so a crash or a full disk never leaves half a world.
// Any other store (a database, say) offers the same four calls: list, has, get, put.
const fs = require('fs'), fsp = fs.promises, path = require('path');
const queue = require('./queue');
const KEEP_DAYS = 7;

class FileStore {
  constructor(dir) { this.dir = dir; fs.mkdirSync(dir, { recursive: true }); this.queue = queue((c, t) => this.write(c, t)); }
  file(code, kind = '') { return path.join(this.dir, code + kind + '.json'); }
  async list() { return (await fsp.readdir(this.dir)).filter(f => /^[A-Z]{4}\.json$/.test(f)).map(f => f.slice(0, 4)); }
  async has(code) { try { await fsp.access(this.file(code)); return true; } catch { return false; } }
  async get(code) {
    for (const kind of ['', '.prev']) { // a save that cannot be read falls back to the one before it
      try { return JSON.parse(await fsp.readFile(this.file(code, kind), 'utf8')); } catch (e) { if (e.code !== 'ENOENT' && !kind) console.error('save unreadable', code, e.message); }
    }
    return null;
  }
  put(code, save) { return this.queue(code, JSON.stringify(save)); }
  async write(code, text) {
    const f = this.file(code), tmp = f + '.tmp';
    await fsp.writeFile(tmp, text);
    try { await fsp.copyFile(f, this.file(code, '.prev')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    await fsp.rename(tmp, f);
    const day = this.file(code, '.day-' + new Date().toISOString().slice(0, 10).replace(/-/g, ''));
    if (!fs.existsSync(day)) {
      await fsp.copyFile(f, day);
      const old = (await fsp.readdir(this.dir)).filter(n => n.startsWith(code + '.day-')).sort().slice(0, -KEEP_DAYS);
      for (const n of old) await fsp.unlink(path.join(this.dir, n)).catch(() => {});
    }
  }
}
module.exports = FileStore;
