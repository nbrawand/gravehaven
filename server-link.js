'use strict';
// ServerLink: the page's connection to a world that runs on the game's world server. It is used like a joiner's
// RoomLink or PeerLink (see mattbox-notes/net-api.md), so main.js treats the server as "the host":
//
//   const link = new ServerLink(base, code, on)   // base: 'https://<server address>'
//   link.send(peer, msg)   link.setState(obj)   link.close()
//   on.peer('server')        the server is there; say hello now (again after every reconnect)
//   on.msg('server', msg)    on.state('server', snapshot)
//   on.leave('server')       the connection was lost; the link redials every 3 s by itself
//   on.quiet('server', bool) nothing heard for 5 s / heard again
//   on.fail(type)            'peer-unavailable': the server has no world with that code
//                            'server-unreachable': no answer at all within 100 s
//                            'full', 'replaced', 'server-fault'
//   on.wait(bool)            optional: true while the first answer is slow in coming (a sleeping server takes
//                            about a minute to wake), false when it answers
//   link.rules               the mark of the rule files the server runs (compare with the page's own build)
//
//   ServerLink.find(base, code)        -> Promise of { code, name, players } or null
//   ServerLink.add(base, save, key)    -> Promise of { ok, status, error }   moves a saved world to the server; never replaces one
//   ServerLink.fetchSave(base, code, key) -> Promise of the save or null     for "Save to a file"
{
  const PEER = 'server';
  const ws = base => String(base).replace(/^http/, 'ws').replace(/\/+$/, '');
  const http = base => String(base).replace(/\/+$/, '');
  class ServerLink {
    constructor(base, code, on, o = {}) {
      this.base = base; this.code = String(code).toUpperCase(); this.on = on; this.o = { redial: 3000, quiet: 5000, giveUp: 100000, slow: 3000, ...o };
      this.sock = null; this.up = false; this.closed = false; this.rules = ''; this.heard = 0; this.isQuiet = false; this.waiting = false;
      this.began = Date.now(); this.everUp = false; this.timer = setInterval(() => this.watch(), 1000); this.dial();
    }
    call(name, ...a) { const f = this.on && this.on[name]; if (typeof f === 'function') { try { f(...a); } catch (e) { setTimeout(() => { throw e; }); } } }
    dial() {
      if (this.closed) return;
      let s; try { s = new WebSocket(ws(this.base) + '/play/' + this.code); } catch (e) { return this.retry(); }
      this.sock = s; this.dialed = Date.now();
      s.onmessage = ev => {
        if (s !== this.sock) return;
        let f; try { f = JSON.parse(ev.data); } catch { return; }
        if (!Array.isArray(f)) return;
        this.heard = Date.now(); if (this.isQuiet) { this.isQuiet = false; this.call('quiet', PEER, false); }
        if (f[0] === 's') { if (this.up) this.call('state', PEER, f[1]); return; }
        if (f[0] !== 'm' || !f[1]) return;
        if (f[1].t === 'server') { // the server's greeting: we are through
          this.rules = String(f[1].rules || ''); this.up = true; this.everUp = true;
          if (this.waiting) { this.waiting = false; this.call('wait', false); }
          this.call('peer', PEER); return;
        }
        if (this.up) this.call('msg', PEER, f[1]);
      };
      s.onclose = ev => {
        if (s !== this.sock) return; this.sock = null;
        const was = this.up; this.up = false;
        const fatal = ev.code === 4404 ? 'peer-unavailable' : ev.code === 4001 ? 'replaced' : ev.code === 4429 ? 'full' : '';
        if (fatal) { if (this.waiting) { this.waiting = false; this.call('wait', false); } if (was) this.call('leave', PEER); this.end(); this.call('fail', fatal); return; }
        if (ev.code === 4500) this.call('fail', 'server-fault');
        if (was) this.call('leave', PEER);
        this.retry();
      };
      s.onerror = () => {};
    }
    retry() { if (!this.closed) { clearTimeout(this.again); this.again = setTimeout(() => this.dial(), this.o.redial); } }
    watch() {
      if (this.closed) return; const now = Date.now();
      if (this.up && !this.isQuiet && now - this.heard > this.o.quiet) { this.isQuiet = true; this.call('quiet', PEER, true); }
      if (this.up && now - this.heard > 20000 && this.sock) { try { this.sock.close(); } catch {} } // a connection that died without saying so
      if (!this.up && !this.everUp) {
        if (!this.waiting && now - this.began > this.o.slow) { this.waiting = true; this.call('wait', true); }
        if (now - this.began > this.o.giveUp) { this.end(); this.call('fail', 'server-unreachable'); }
      }
      if (!this.up && this.sock && this.sock.readyState === 0 && now - this.dialed > 15000) { const s = this.sock; this.sock = null; try { s.close(); } catch {} this.retry(); } // a dial that hangs is tried again
    }
    send(peer, msg) { if (this.up && this.sock && this.sock.readyState === 1) this.sock.send(JSON.stringify(['m', msg])); }
    setState(obj) { if (this.up && this.sock && this.sock.readyState === 1 && this.sock.bufferedAmount < 65536) this.sock.send(JSON.stringify(['s', obj])); }
    end() { this.closed = true; clearInterval(this.timer); clearTimeout(this.again); const s = this.sock; this.sock = null; this.up = false; if (s) { try { s.close(1000); } catch {} } }
    close() { this.end(); }

    static async find(base, code, ms = 8000) {
      const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
      try { const r = await fetch(http(base) + '/worlds/' + String(code).toUpperCase(), { cache: 'no-store', signal: c.signal }); return r.ok ? await r.json() : null; }
      catch { return null; } finally { clearTimeout(t); }
    }
    static async add(base, save, key) {
      try {
        const r = await fetch(http(base) + '/worlds/' + save.code, { method: 'PUT', headers: { 'content-type': 'application/json', 'x-keeper-key': String(key || '') }, body: JSON.stringify(save) });
        let j = null; try { j = await r.json(); } catch {}
        return { ok: r.status === 201, status: r.status, error: r.ok ? '' : (j && j.error) || 'refused' };
      } catch { return { ok: false, status: 0, error: 'the server did not answer' }; }
    }
    static async fetchSave(base, code, key) {
      try { const r = await fetch(http(base) + '/worlds/' + String(code).toUpperCase() + '/save', { cache: 'no-store', headers: { 'x-keeper-key': String(key || '') } }); return r.ok ? await r.json() : null; } catch { return null; }
    }
  }
  if (typeof window !== 'undefined') window.ServerLink = ServerLink;
  if (typeof module !== 'undefined') module.exports = ServerLink;
}
