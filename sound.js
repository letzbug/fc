/* Everything you hear: two music loops that belong together, the wind of the flight, and Nova's voice.
   Nothing is loaded and nothing plays before the visitor turns the sound on. */
const LOOP = 24 * 4 * 60 / 84, PRE = 1; /* 24 bars at 84 beats per minute, one second of overlap on both sides */
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), near = (now, to, dt, s) => now + (to - now) * (1 - Math.exp(-dt / s));

export class Sound {
  constructor() { this.on = false; this.voices = new Map(); this.talk = null; this.drive = this.wind = this.duck = 0; this.changed = () => {}; }

  /* must be called from a click or a key, browsers allow sound only then */
  async set(on) {
    this.on = on; try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch { /* private window */ }
    if (on && !this.ctx) this.build(); if (this.ctx) {
      const g = this.out.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(on ? 1 : 0, t + (on ? 1.2 : .35));
      clearTimeout(this.off); loud(on, this.ctx); if (on) this.ctx.resume(); else { this.hush(.3); this.off = setTimeout(() => this.ctx.suspend(), 450); }
    }
    this.changed(on);
  }
  build() {
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)(), gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -9; limit.knee.value = 8; limit.ratio.value = 8; limit.attack.value = .004; limit.release.value = .2; limit.connect(c.destination);
    this.out = gain(0, limit); this.music = gain(1, this.out); this.voice = gain(1, this.out);
    this.beds = { bed: gain(0, this.music), drive: gain(0, this.music) }; this.playing = this.start();
    /* wind: filtered noise, only audible while the camera moves */
    const n = c.sampleRate * 3, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; for (let i = 0; i < 4000; i++) { const f = i / 4000; d[i] = d[i] * f + d[n - 4000 + i] * (1 - f); } }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = (n - 4000) / c.sampleRate; this.band = c.createBiquadFilter(); this.band.type = 'bandpass'; this.band.Q.value = .8; this.air = gain(0, this.out); s.connect(this.band); this.band.connect(this.air); s.start();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { c.suspend(); loud(false); } else if (this.on) { loud(true, c); c.resume(); } });
    /* phones interrupt the sound for calls and other apps; the next touch brings it back */
    for (const n of ['click', 'touchend', 'keydown']) addEventListener(n, () => { if (this.on && c.state !== 'running') { loud(true, c); c.resume(); } }, true);
  }
  async get(url) { const r = await fetch(url); if (!r.ok) throw Error(`${url}: ${r.status}`); const b = await r.arrayBuffer(); return new Promise((ok, no) => this.ctx.decodeAudioData(b, ok, no)); }
  async start() {
    try {
      const names = ['bed', 'drive'], all = await Promise.all(names.map(n => this.get(`assets/sound/${n}.mp3`))), at = this.ctx.currentTime + .08;
      all.forEach((b, i) => { const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = PRE * .5; s.loopEnd = PRE * .5 + LOOP; s.connect(this.beds[names[i]]); s.start(at, PRE * .5); }); this.ready = true;
    } catch (e) { console.warn('No music:', e.message); }
  }

  /* once per picture. speed: how fast the camera flies, 0 to 1; lift: extra energy for special moments */
  update(dt, speed, lift = 0) {
    if (!this.ctx || !this.on) return; const t = this.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, .05);
    this.duck = near(this.duck, this.talk ? 1 : 0, dt, this.talk ? .18 : .7); this.drive = near(this.drive, clamp(.30 + speed * .75 + lift), dt, speed > this.drive ? .9 : 2.6); this.wind = near(this.wind, speed, dt, .35);
    const low = 1 - .62 * this.duck; set(this.beds.bed.gain, (this.ready ? .62 : 0) * low); set(this.beds.drive.gain, .60 * this.drive * low); set(this.air.gain, .055 * this.wind * this.wind * (1 - .6 * this.duck)); set(this.band.frequency, 260 + 900 * this.wind);
  }

  /* ---------- voice ---------- */
  fetchVoice(url) { if (!this.ctx) return null; if (!this.voices.has(url)) this.voices.set(url, this.get(url).then(b => ({ b, lips: lips(b) })).catch(e => { console.warn('No voice:', e.message); return null; })); return this.voices.get(url); }
  async say(url, done) {
    this.hush(.15); const me = this.talk = { url, at: null }, v = await this.fetchVoice(url); if (this.talk !== me) return; if (!v || !this.on) { this.talk = null; done?.(); return; }
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = v.b; s.connect(g); g.connect(this.voice); me.s = s; me.g = g; me.lips = v.lips; me.at = this.ctx.currentTime + .05; s.start(me.at); s.onended = () => { if (this.talk === me) { this.talk = null; done?.(); } };
  }
  hush(fade = .25) { const m = this.talk; this.talk = null; if (!m?.s) return; const t = this.ctx.currentTime; m.s.onended = null; m.g.gain.setValueAtTime(m.g.gain.value, t); m.g.gain.linearRampToValueAtTime(0, t + fade); try { m.s.stop(t + fade + .02); } catch { /* already over */ } }
  /* seconds since she started, or null */
  get second() { return this.talk?.at == null ? null : Math.max(0, this.ctx.currentTime - this.talk.at); }
  /* six mouth shapes, 0 to 1 each; what is heard now left the loudspeaker a moment ago */
  mouth(out) {
    out.fill(0); const m = this.talk, s = this.second; if (s == null || !m.lips) return out; const f = (s - (this.ctx.outputLatency || .02) + .045) * RATE, i = Math.floor(f), k = f - i, L = m.lips, n = L.length / 6; if (i < 0 || i >= n - 1) return out;
    for (let j = 0; j < 6; j++) out[j] = L[i * 6 + j] * (1 - k) + L[i * 6 + 6 + j] * k; return out;
  }
}

/* An iPhone on silent mutes this kind of sound, although it plays videos and music. So the page says that it is a player.
   Where that is not accepted (older iPhones, or the page inside another page), a silent recording in a loop does the same. */
const APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
let still = null;
function loud(on, ctx) {
  const a = navigator.audioSession; if (a) try { a.type = on ? 'playback' : 'auto'; } catch { /* not allowed here */ }
  if (!on) return still?.pause(); if (!APPLE || a?.type === 'playback') return;
  if (!still) {
    const sr = ctx.sampleRate, d = new DataView(new ArrayBuffer(44 + sr * 2)), t = (o, x) => [...x].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))); t(0, 'RIFF'); d.setUint32(4, 36 + sr * 2, true); t(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); t(36, 'data'); d.setUint32(40, sr * 2, true);
    still = document.createElement('audio'); still.setAttribute('x-webkit-airplay', 'deny'); still.disableRemotePlayback = true; still.preload = 'auto'; still.loop = true; still.src = URL.createObjectURL(new Blob([d.buffer], { type: 'audio/wav' }));
  }
  still.play().catch(e => console.warn('Silent switch:', e.message));
}

/* ---------- from sound to lips ----------
   Listens to the whole recording once: how loud, how bright, how much hiss, and turns that into mouth shapes.
   Works with every recording, so a new project only needs a sound file. */
const RATE = 60, SIZE = 1024;
function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, h = len / 2; for (let k = 0; k < h; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += len) { const j = i + h, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } } }
}
function lips(buffer) {
  const d = buffer.getChannelData(0), sr = buffer.sampleRate, n = Math.ceil(buffer.duration * RATE), re = new Float32Array(SIZE), im = new Float32Array(SIZE), raw = [], loud = [];
  for (let i = 0; i < n; i++) {
    const a = Math.round(i / RATE * sr) - SIZE / 2; let e = 0; for (let k = 0; k < SIZE; k++) { const v = d[a + k] || 0; e += v * v; re[k] = v * (.5 - .5 * Math.cos(2 * Math.PI * k / SIZE)); im[k] = 0; } e = Math.sqrt(e / SIZE);
    let low = 0, mid = 0, high = 0, hiss = 0; if (e > .003) { fft(re, im); for (let k = 2; k < SIZE / 2; k++) { const f = k * sr / SIZE, m = Math.hypot(re[k], im[k]); if (f < 180) continue; if (f < 520) low += m; else if (f < 1150) mid += m; else if (f < 3000) high += m; else if (f < 9000) hiss += m; } }
    raw.push([e, low, mid, high, hiss]); loud.push(e);
  }
  const top = [...loud].sort((a, b) => a - b)[Math.floor(n * .93)] || 1, hard = new Float32Array(n * 6);
  let was = -1, held = 0;
  for (let i = 0; i < n; i++) {
    const [e, low, mid, high, hiss] = raw[i], open = clamp((Math.sqrt(e / top) - .22) / .74), all = low + mid + high + hiss + 1e-6; let shape = -1, w = 0;
    if (open > .05) {
      const s = hiss / all, front = high / (mid + high + 1e-6), round = low / (low + mid + high + 1e-6);
      if (s > .46) { shape = 3; w = .45; } else if (front > .56) { shape = open > .72 ? 2 : 3; w = .45 + .55 * open; } else if (round > .52 && front < .44) { shape = open > .55 ? 5 : 4; w = .5 + .5 * open; } else { shape = open > .60 ? 1 : 0; w = shape ? .55 + .45 * open : .4 + .75 * open; }
      /* a shape stays for at least four pictures, lips are not that quick */
      if (shape !== was && held < 4 && was >= 0) shape = was; else if (shape !== was) held = 0; held++; was = shape; hard[i * 6 + shape] = clamp(w);
    } else { was = -1; held = 0; }
  }
  const soft = new Float32Array(n * 6), K = [.12, .24, .28, .24, .12]; for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) { let v = 0; for (let k = -2; k <= 2; k++) v += (hard[(i + k) * 6 + j] || 0) * K[k + 2]; soft[i * 6 + j] = v; }
  return soft;
}
