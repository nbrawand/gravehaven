'use strict';
// The part of PeerJS that a hosting phone uses, for a computer without a browser. A phone that hosts a world signs in to
// PeerJS's free public matchmaking server under a name made from the world's code, and friends' phones ask for that name.
// This does the same: the page's own PeerLink (net.js) runs on top of it unchanged, so to a friend's phone this server is
// simply another phone that has the world open. Only hosting is here; it never dials anybody.
//   PEER_HOST  matchmaking server, default 0.peerjs.com (host:port, or http://host:port for one of your own without https)
//   PEER_ICE   JSON list of helpers for getting through home routers, default the ones PeerJS gives every phone
const { EventEmitter } = require('events'), WebSocket = require('ws'), crypto = require('crypto');

const ICE = ['stun:stun.l.google.com:19302', ...['eu-0', 'us-0'].map(n => ({ hostname: n + '.turn.peerjs.com', port: 3478, username: 'peerjs', password: 'peerjsp', relayType: 'TurnUdp' }))];
const ice = () => { try { return process.env.PEER_ICE ? JSON.parse(process.env.PEER_ICE) : ICE; } catch { throw new Error('PEER_ICE is not valid JSON'); } };
function signalUrl(id, token, at = process.env.PEER_HOST || '0.peerjs.com') {
  const u = new URL(/^https?:/.test(at) ? at : 'https://' + at); u.protocol = u.protocol.replace('http', 'ws'); u.pathname = '/peerjs';
  u.search = new URLSearchParams({ key: 'peerjs', id, token, version: '1.5.4' }); return u.href;
}
const MAX_CONNS = 24, MAX_IN = 64 * 1024, enc = new TextEncoder();

class Conn extends EventEmitter { // one friend
  constructor(peer, src, id) {
    super(); this.on('error', () => {}); this.owner = peer; this.peer = src; this.id = id; this.open = false; this.done = false; this.dataChannel = { bufferedAmount: 0 };
    this.route = ''; this.timer = setTimeout(() => { if (!this.open) this.close(); }, 45000);
    const pc = this.pc = new (require('node-datachannel').PeerConnection)(id, { iceServers: ice() }), dst = src;
    pc.onLocalDescription((sdp, type) => peer.signal({ type: type.toUpperCase(), dst, payload: { sdp: { type, sdp }, type: 'data', connectionId: id } }));
    pc.onLocalCandidate((candidate, mid) => peer.signal({ type: 'CANDIDATE', dst, payload: { candidate: { candidate, sdpMid: mid, sdpMLineIndex: 0 }, type: 'data', connectionId: id } }));
    pc.onStateChange(s => { if (s === 'failed') peer.emit('unreached', src); if (s === 'failed' || s === 'closed' || s === 'disconnected' && !this.open) this.close(); });
    pc.onDataChannel(dc => {
      this.dc = dc; const up = () => {
        if (this.open || this.done) return; this.open = true; clearTimeout(this.timer);
        Object.defineProperty(this.dataChannel, 'bufferedAmount', { get: () => { try { return dc.bufferedAmount(); } catch { return 0; } } });
        try { const p = pc.getSelectedCandidatePair(); if (p) this.route = p.local.type + '/' + p.remote.type; } catch {}
        this.emit('open');
      };
      dc.onMessage(d => {
        if (this.done || d.length > MAX_IN) return;
        let m; try { m = JSON.parse(typeof d === 'string' ? d : Buffer.from(d).toString('utf8')); } catch { return; }
        if (m && m.__peerData && m.__peerData.type === 'close') return this.close();
        up(); this.emit('data', m);
      });
      dc.onClosed(() => this.close()); dc.onError(() => this.close()); dc.onOpen(up); if (dc.isOpen()) up();
    });
  }
  send(m) { this.sendText(JSON.stringify(m)); }
  sendText(t) { if (!this.open) throw new Error('not open'); this.dc.sendMessageBinary(enc.encode(t)); }
  close() {
    if (this.done) return; this.done = true; clearTimeout(this.timer); const was = this.open; this.open = false; this.owner.conns.delete(this.id);
    // Never tear a connection down from inside one of its own callbacks: the library's threads do not like it.
    setImmediate(() => { try { if (this.dc) this.dc.close(); } catch {} try { this.pc.close(); } catch {} });
    if (was) this.emit('close');
  }
}

class Peer extends EventEmitter {
  constructor(id) { super(); this.on('error', () => {}); this.id = id; this.token = crypto.randomBytes(8).toString('hex'); this.conns = new Map(); this.destroyed = false; this.open = false; this.disconnected = false; this.wait = 2000; this.queue = []; setImmediate(() => this.dial()); }
  dial() { // stays signed in for good: the matchmaking server going away never disturbs friends who are already playing
    if (this.destroyed) return;
    const ws = this.ws = new WebSocket(signalUrl(this.id, this.token), { handshakeTimeout: 15000 }); let heard = Date.now(), over = false;
    const beat = setInterval(() => { if (ws.readyState !== 1) return; if (Date.now() - heard > 60000) return ws.terminate(); ws.send('{"type":"HEARTBEAT"}'); ws.ping(); }, 5000);
    const end = () => { if (over) return; over = true; clearInterval(beat); this.open = false; if (this.destroyed) return; this.timer = setTimeout(() => this.dial(), this.wait); this.wait = Math.min(30000, this.wait * 1.5); };
    ws.on('pong', () => { heard = Date.now(); }); ws.on('close', end); ws.on('error', e => { this.emit('error', Object.assign(new Error(e.message), { type: 'network' })); end(); });
    ws.on('message', d => {
      heard = Date.now(); let m; try { m = JSON.parse(d.toString()); } catch { return; }
      if (m.type === 'OPEN') { this.open = true; this.wait = 2000; for (const q of this.queue.splice(0)) ws.send(q); this.emit('open', this.id); }
      else if (m.type === 'ID-TAKEN') { this.emit('error', Object.assign(new Error('taken'), { type: 'unavailable-id' })); ws.close(); }
      else if (m.type === 'ERROR' || m.type === 'INVALID-KEY') { this.emit('error', Object.assign(new Error(m.type), { type: 'server-error' })); ws.close(); }
      else try { this.take(m); } catch (e) { this.emit('error', Object.assign(e, { type: 'webrtc' })); }
    });
  }
  signal(m) { const t = JSON.stringify(m); if (this.ws && this.ws.readyState === 1 && this.open) this.ws.send(t); else if (this.queue.length < 200) this.queue.push(t); }
  take(m) {
    const p = m.payload, id = p && p.connectionId; if (typeof id !== 'string' || typeof m.src !== 'string') return;
    if (m.type === 'OFFER') {
      if (p.type !== 'data' || !p.sdp || typeof p.sdp.sdp !== 'string' || this.conns.has(id) || this.conns.size >= MAX_CONNS) return;
      const c = new Conn(this, m.src, id); this.conns.set(id, c); this.emit('connection', c);
      try { c.pc.setRemoteDescription(p.sdp.sdp, 'offer'); } catch (e) { c.close(); throw e; }
    } else if (m.type === 'CANDIDATE') {
      const c = this.conns.get(id), k = p.candidate; if (c && c.peer === m.src && k && k.candidate) try { c.pc.addRemoteCandidate(k.candidate, k.sdpMid || '0'); } catch {} // one the library cannot read is skipped; there are others
    }
  }
  destroy() { if (this.destroyed) return; this.destroyed = true; clearTimeout(this.timer); for (const c of [...this.conns.values()]) c.close(); try { this.ws.close(); } catch {} }
}
// Is this name free? Used before a new world takes its code, so it never takes one a phone somewhere is hosting under.
function free(id) {
  return new Promise((ok, no) => {
    const p = new Peer(id), end = (f, v) => { clearTimeout(t); p.destroy(); f(v); }, t = setTimeout(() => end(no, new Error('the matchmaking server did not answer')), 20000);
    p.on('open', () => end(ok, true)); p.on('error', e => { if (e.type === 'unavailable-id') end(ok, false); });
  });
}
module.exports = { Peer, free };
