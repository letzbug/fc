/* Everything that happens to a picture before it goes on stage. All of it runs in this browser, only the cut-out itself may ask the Worker. */
const make = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const ctx = c => c.getContext('2d', { willReadFrequently: true });
export const toBlob = (c, type = 'image/webp', q = .88) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('Das Bild ließ sich nicht speichern.')), type, q));
export function scaled(c, max) { const k = Math.min(1, max / Math.max(c.width, c.height)); if (k === 1) return c; const o = make(c.width * k, c.height * k), x = ctx(o); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); return o; }

export async function open(file) {
  let b; try { b = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw Error('Dieses Format kann der Browser nicht lesen. Nimm JPG, PNG oder WebP.'); }
  const k = Math.min(1, 1900 / Math.max(b.width, b.height)), c = make(b.width * k, b.height * k), x = ctx(c); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close?.(); return c;
}
/* share of see-through pixels: a picture that is already cut out needs no more help */
export function clear(c) { const s = scaled(c, 300), d = ctx(s).getImageData(0, 0, s.width, s.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) n++; return n / (d.length / 4); }
/* screenshots have large areas of exactly the same colour, photos never do */
export function looksLikeScreen(c, name = '') {
  if (/screen|bildschirm|capture|scr_/i.test(name)) return true; const d = ctx(c).getImageData(0, 0, c.width, c.height).data, w = c.width; let same = 0, n = 0;
  for (let y = 2; y < c.height; y += 7) for (let x = 2; x < w - 1; x += 5) { const i = (y * w + x) * 4; n++; if (d[i] === d[i + 4] && d[i + 1] === d[i + 5] && d[i + 2] === d[i + 6]) same++; } return same / n > .62;
}
export const maskOf = c => { const m = make(c.width, c.height), x = ctx(m), s = ctx(c).getImageData(0, 0, c.width, c.height), d = s.data; for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255; x.putImageData(s, 0, 0); return m; };
export const full = c => { const m = make(c.width, c.height), x = ctx(m); x.fillStyle = '#fff'; x.fillRect(0, 0, m.width, m.height); return m; };
export function maskFrom(cut, like) { const m = make(like.width, like.height), x = ctx(m); x.imageSmoothingQuality = 'high'; x.drawImage(maskOf(cut), 0, 0, m.width, m.height); return m; }
export const copy = c => { const o = make(c.width, c.height); ctx(o).drawImage(c, 0, 0); return o; };

/* without the Worker: remove an even background, starting from the edges */
export function plainMask(c, tol) {
  const s = scaled(c, 900), w = s.width, h = s.height, d = ctx(s).getImageData(0, 0, w, h).data, out = new Uint8Array(w * h), stack = [], lim = tol * tol * 3;
  const edge = []; for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);
  let R = 0, G = 0, B = 0; for (const i of edge) { R += d[i * 4]; G += d[i * 4 + 1]; B += d[i * 4 + 2]; } R /= edge.length; G /= edge.length; B /= edge.length;
  const far = i => (d[i * 4] - R) ** 2 + (d[i * 4 + 1] - G) ** 2 + (d[i * 4 + 2] - B) ** 2, step = (i, j) => (d[i * 4] - d[j * 4]) ** 2 + (d[i * 4 + 1] - d[j * 4 + 1]) ** 2 + (d[i * 4 + 2] - d[j * 4 + 2]) ** 2;
  for (const i of edge) if (!out[i] && far(i) < lim * 2.2) { out[i] = 1; stack.push(i); }
  while (stack.length) { const i = stack.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !out[j] && far(j) < lim * 2.2 && step(i, j) < lim) { out[j] = 1; stack.push(j); } }
  const m = make(w, h), x = ctx(m), g = x.createImageData(w, h); for (let i = 0; i < w * h; i++) { g.data[i * 4] = g.data[i * 4 + 1] = g.data[i * 4 + 2] = 255; let n = 0, k = 0; const a = i % w, b = i / w | 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = a + u, Y = b + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; k++; n += out[Y * w + X] ? 0 : 1; } g.data[i * 4 + 3] = n / k * 255; } x.putImageData(g, 0, 0); return maskFrom(m, c);
}

/* brightness, contrast and colour; "auto" stretches dull photos so they hold their own in the dark */
function tones(d, look) {
  const H = new Uint32Array(256); let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 200) { H[(d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19) >> 8]++; n++; }
  let lo = 0, hi = 255, a = 0; for (; lo < 255 && (a += H[lo]) < n * .01; lo++); a = 0; for (; hi > 0 && (a += H[hi]) < n * .006; hi--);
  const k = look.auto ? .65 : 0, L = lo * k, U = 255 - (255 - Math.max(hi, lo + 30)) * k, c = 1 + look.contrast / 100, b = look.light / 100, T = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) { let v = (i - L) / (U - L); v = Math.pow(Math.max(0, v), Math.pow(2, -b * 1.3)); v = (v - .5) * c + .5; T[i] = v * 255; } const s = 1 + look.color / 100 + (look.auto ? .06 : 0);
  for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const r = T[d[i]], g = T[d[i + 1]], q = T[d[i + 2]], y = r * .2126 + g * .7152 + q * .0722; d[i] = y + (r - y) * s; d[i + 1] = y + (g - y) * s; d[i + 2] = y + (q - y) * s; }
}
/* colour of the object spills over its soft edge, so no fringe of the old background remains */
function clean(g) {
  const { width: w, height: h, data: d } = g, src = new Uint8ClampedArray(d), R = 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, a = src[i + 3]; if (!a || a > 235) continue; let r = 0, q = 0, b = 0, n = 0; for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = (Y * w + X) * 4; if (src[j + 3] > 235) { r += src[j]; q += src[j + 1]; b += src[j + 2]; n++; } } if (n) { d[i] = r / n; d[i + 1] = q / n; d[i + 2] = b / n; } }
}
/* the finished picture. size: longest useful height in pixels */
export function finish({ base, mask, look, screen, framed }, size = 1290) {
  if (screen && !framed) {
    const s = scaled(base, Math.round(size * 1.16)), rim = Math.max(3, Math.round(s.width * .010)), o = make(s.width + rim * 2, s.height + rim * 2), x = ctx(o), rad = Math.max(6, Math.min(o.width, o.height) * .030), box = (i, r) => { x.beginPath(); x.roundRect(i, i, o.width - 2 * i, o.height - 2 * i, Math.max(2, r)); };
    const t = copy(s), tx = ctx(t), g = tx.getImageData(0, 0, t.width, t.height); tones(g.data, look); tx.putImageData(g, 0, 0);
    x.fillStyle = '#0b1530'; box(0, rad); x.fill(); x.save(); box(rim, rad - rim); x.clip(); x.drawImage(t, rim, rim); x.restore(); x.strokeStyle = '#5b86d8'; x.lineWidth = Math.max(1.5, rim * .28); box(x.lineWidth / 2, rad); x.stroke(); return o;
  }
  const c = make(base.width, base.height), x = ctx(c); x.drawImage(base, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(mask, 0, 0); x.globalCompositeOperation = 'source-over';
  const w = c.width, h = c.height, a = x.getImageData(0, 0, w, h).data; let x0 = w, x1 = -1, y0 = h, y1 = -1; const row = new Uint32Array(h), col = new Uint32Array(w); for (let y = 0; y < h; y++) for (let u = 0; u < w; u++) if (a[(y * w + u) * 4 + 3] > 90) { row[y]++; col[u]++; }
  const min = 3; for (let y = 0; y < h; y++) if (row[y] >= min) { y0 = Math.min(y0, y); y1 = y; } for (let u = 0; u < w; u++) if (col[u] >= min) { x0 = Math.min(x0, u); x1 = u; } if (x1 < x0 || y1 < y0) return null;
  const W = x1 - x0 + 1, Hh = y1 - y0 + 1, k = Math.min(1, size / Hh, size * 1.16 / W), o = make(W * k + 4, Hh * k + 3), y = ctx(o); y.imageSmoothingQuality = 'high'; y.drawImage(c, x0, y0, W, Hh, 2, 2, W * k, Hh * k);
  const g = y.getImageData(0, 0, o.width, o.height); clean(g); tones(g.data, look); y.putImageData(g, 0, 0); return o;
}

/* size on the stage and light that suits the picture */
export function fit(c, screen) {
  const a = c.width / c.height, r = v => Math.round(v * 100) / 100; if (!screen) return { height: r(Math.min(8, 7 / a)) };
  const H = Math.min(6.9, 8.4 / a); return { height: r(H), lift: r(Math.max(.9, 4.5 - H / 2)) };
}
const hex = (h, s, l) => { const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
export function mood(c) {
  const s = scaled(c, 220), d = ctx(s).getImageData(0, 0, s.width, s.height).data, bins = new Float32Array(36); let bulbs = 0, n = 0, all = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, m = Math.max(r, g, b), l = Math.min(r, g, b), v = m - l; n++; if (m > .82 && v > .42) bulbs++; if (v < .16 || m < .25) continue; const h = (m === r ? (g - b) / v + 6 : m === g ? (b - r) / v + 2 : (r - g) / v + 4) % 6 * 6, w = v * m; bins[h | 0] += w; all += w; }
  let best = 0; for (let i = 0; i < 36; i++) if (bins[i] + bins[(i + 1) % 36] * .7 + bins[(i + 35) % 36] * .7 > bins[best] + bins[(best + 1) % 36] * .7 + bins[(best + 35) % 36] * .7) best = i;
  const grey = !n || all / n < .035, h = best * 10 + 5; return { light: grey ? '#9fd0ff' : hex(h, .95, .66), aura: grey ? '#2f6bff' : hex(h, .95, .50), effect: n && bulbs / n > .06 ? 'lamps' : 'calm' };
}
export const tint = light => { const v = [1, 3, 5].map(i => parseInt(light.slice(i, i + 2), 16) / 255), m = Math.max(...v), l = Math.min(...v), d = m - l; if (d < .05) return '#2f6bff'; const h = (m === v[0] ? (v[1] - v[2]) / d + 6 : m === v[1] ? (v[2] - v[0]) / d + 2 : (v[0] - v[1]) / d + 4) % 6 * 60; return hex(h, .95, .50); };
