// MattBox sound: the music and effects Nick has confirmed, and nothing else.
// One global, Sound. It never throws and never blocks: if a file is missing or the browser
// refuses, the game carries on and Sound.play() answers false so the caller can beep instead.
// Contract: /mnt/project-files/mattbox-notes/audio-api.md
const Sound = (() => {
  'use strict';
  // Each place has a list of pieces. With more than one, they take turns.
  const MUSIC = { town: ['audio/hearthlight.mp3'], wilds: ['audio/long-grass.mp3', 'audio/grey-road.mp3'], dungeon: ['audio/below.mp3'] };
  const SFX = { fall: 'audio/fall.mp3', levelup: 'audio/levelup.mp3' };
  const GAP = { town: 12, wilds: 15, dungeon: 3 };   // seconds of quiet before a piece comes round again
  const MUSIC_VOL = 0.8, SFX_VOL = 0.8;   // iPhones ignore MUSIC_VOL, so the music files are saved quiet

  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem('mattbox.' + k)); return v == null ? d : !!v; } catch { return d; } };
  let sfxOn = read('sound', true), musicOn = read('music', true);
  let ac = null, el = null, unlocked = false;
  let want = null, cur = null, live = false, fading = false, gen = 0, gapTimer = 0, fadeTimer = 0;
  const urls = {}, buffers = {}, failed = {}, turn = {}, said = {};
  Object.keys(MUSIC).forEach(k => { turn[k] = Math.random() * MUSIC[k].length | 0; });

  // The Claude page may only play media from blob: addresses, so every file is fetched and wrapped.
  // A file that fails to load is left alone for half a minute, so a missing file costs nothing.
  const url = file => {
    if (urls[file]) return urls[file];
    if (Date.now() - (failed[file] || 0) < 30000) return Promise.resolve(null);
    return urls[file] = fetch(file).then(r => { if (!r.ok) throw new Error(file); return r.blob(); })
      .then(b => URL.createObjectURL(b)).catch(() => { delete urls[file]; failed[file] = Date.now(); return null; });
  };

  function silentClip() {   // a tenth of a second of nothing, to open the music player inside the first tap
    const n = 4410, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), put = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    put(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }

  function loadSfx(name) {
    if (buffers[name] !== undefined || !ac) return;
    buffers[name] = null;
    fetch(SFX[name]).then(r => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); })
      .then(data => new Promise((ok, no) => ac.decodeAudioData(data, ok, no)))
      .then(buf => { buffers[name] = buf; }).catch(() => { delete buffers[name]; });
  }

  // Browsers allow sound only after the player has touched the page. The first touch opens everything.
  function unlock() {
    try {
      if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ac = new AC(); }
      if (ac && ac.state !== 'running') ac.resume().catch(() => {});
      if (!el) {
        el = new Audio(); el.preload = 'auto'; el.setAttribute('playsinline', '');
        el.addEventListener('ended', () => {
          if (!live) return;
          const mine = gen;
          gapTimer = setTimeout(() => {
            if (mine !== gen || !live) return;
            if (MUSIC[cur].length > 1) { turn[cur] = (turn[cur] + 1) % MUSIC[cur].length; load(cur, mine); }
            else if (!document.hidden) { el.currentTime = 0; el.play().catch(() => {}); }
          }, (GAP[cur] || 5) * 1000);
        });
        el.src = silentClip(); el.play().catch(() => {});
      }
      if (!unlocked) { unlocked = true; Object.keys(SFX).forEach(loadSfx); }
      refresh();
    } catch { /* sound is never worth breaking the game for */ }
  }

  function fadeOut(then) {
    const from = el.volume;
    let step = 0;
    clearInterval(fadeTimer);
    fadeTimer = setInterval(() => {
      step++;
      try { el.volume = Math.max(0, from * (1 - step / 10)); } catch {}
      if (step >= 10) { clearInterval(fadeTimer); el.pause(); then(); }
    }, 60);
  }

  // Bring what is playing into line with what is wanted.
  function refresh() {
    if (!el || fading) return;
    const target = musicOn && unlocked ? want : null;
    if (target === cur) return;
    gen++; clearTimeout(gapTimer);
    if (cur && !el.paused) { fading = true; fadeOut(() => { fading = false; cur = null; live = false; refresh(); }); return; }
    const mine = gen;
    cur = target; live = false;
    if (!target) { el.pause(); return; }
    load(target, mine);
  }

  function load(name, mine) {
    url(MUSIC[name][turn[name]]).then(u => {
      if (mine !== gen) return;
      if (!u) { cur = null; live = false; return; }
      el.src = u; live = true; try { el.volume = MUSIC_VOL; } catch {}
      if (!document.hidden) el.play().catch(() => { if (mine === gen) { cur = null; live = false; } });
    });
  }

  ['pointerdown', 'keydown', 'touchend'].forEach(ev => addEventListener(ev, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => {   // no music from a pocket or a hidden tab
    if (!el) return;
    if (document.hidden) el.pause();
    else if (live && musicOn && el.paused && !fading) { if (el.ended) el.currentTime = 0; el.play().catch(() => {}); }
  });

  return {
    // Play an effect by name ('fall', 'levelup'). True if it was played; false means beep instead.
    play(name) {
      try {
        const buf = buffers[name];
        if (!sfxOn || !ac || !buf) return false;
        if (ac.state !== 'running') { const from = Date.now(); ac.resume().then(() => { if (ac.state === 'running' && Date.now() - from < 1500) this.play(name); }).catch(() => {}); return true; } /* asleep: wake it, play if that is soon */
        const s = ac.createBufferSource(), g = ac.createGain();
        s.buffer = buf; g.gain.value = SFX_VOL; s.connect(g); g.connect(ac.destination); s.start();
        return true;
      } catch { return false; }
    },
    // Say which music belongs where the player is: 'town', 'wilds', 'dungeon', or null for none.
    // Safe to call every frame; it only acts when the answer changes. The file loads the first time it is wanted.
    music(name) { want = MUSIC[name] ? name : null; refresh(); },
    // A spoken line: any file under audio/. Answers null if it cannot be played now (sounds off, page not touched yet), else
    // { done, pause() }: done settles when the line has ended, was stopped or failed. One line at a time is the caller's business.
    say(file) {
      try {
        if (!sfxOn || !ac || ac.state !== 'running') return null;
        let src = null, off = false, end; const done = new Promise(r => { end = r; });
        (said[file] || (said[file] = fetch(file).then(r => { if (!r.ok) throw new Error(file); return r.arrayBuffer(); })
          .then(data => new Promise((ok, no) => ac.decodeAudioData(data, ok, no))).catch(() => { delete said[file]; return null; })))
          .then(buf => { if (off || !buf || !sfxOn) return end(); src = ac.createBufferSource(); const g = ac.createGain(); src.buffer = buf; g.gain.value = SFX_VOL; src.connect(g); g.connect(ac.destination); src.onended = end; src.start(); })
          .catch(() => end());
        return { done, pause() { off = true; try { if (src) src.stop(); } catch {} end(); } };
      } catch { return null; }
    },
    setSfx(on) { sfxOn = !!on; },                                   // the game already saves this as mattbox.sound
    setMusic(on) { musicOn = !!on; try { localStorage.setItem('mattbox.music', JSON.stringify(musicOn)); } catch {} refresh(); },
    get sfxOn() { return sfxOn; },
    get musicOn() { return musicOn; },
    get playing() { return el && live && !el.paused ? cur : null; },
    tracks: Object.keys(MUSIC), effects: Object.keys(SFX),
    get ctx() { return ac; },   // the unlocked sound context, for sounds the game makes itself
    get _el() { return el; },   // for tests only
  };
})();
