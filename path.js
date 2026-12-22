/* The track is the GC mark itself, seen from inside.
   Points are traced from the logo picture (px, py, height). Up is z. */
import { Vector3, CatmullRomCurve3, Color, MathUtils } from 'three';

export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const ease = (v, a = 0, b = 1) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const HALF = 3.55, THICK = .55;
export const P = (x, y, z = 0) => new Vector3((x - 600) / 10, (252 - y) / 10, z);

const strand1 = [[479,123,1],[440,88,1.5],[395,65,2.4],[320,51,3],[240,63,2.4],[170,103,1],[118,167,-.5],[98,247,-1.5],[115,325,-1.5],[165,392,-.6],[235,432,.8],[305,443,1.6],[380,431,1.2],[440,400,.2],[490,355,-1],[530,305,-2],[575,240,-1.6],[610,187,-.4],[655,133,1],[710,92,2.2],[770,69,2.8],[830,68,2.6],[890,88,1.8],[947,129,1]];
const strand2 = [[270,222,1],[350,222,2.4],[440,224,5],[500,242,7.2],[560,284,8],[620,342,6.8],[680,394,4.6],[740,426,2.6],[810,437,1.4],[880,424,.8],[945,386,.6],[1004,330,1]];
/* off the end of the road, a wide bow through the loose pixels, back down onto the lower arc: it closes the C */
const leap = [[1000,149,.3],[1058,145,.9],[1114,129,3],[1171,118,6],[1228,130,8.6],[1266,173,10],[1264,229,9.8],[1225,272,8],[1170,289,5.4],[1112,293,2.8],[1054,301,1.2]];
const curve = a => new CatmullRomCurve3(a.map(p => P(...p)), false, 'centripetal');

/* silver is Frank, blue is Cameron: the colour depends on where you are in the mark */
const silver = new Color('#e6ecf6'), mid = new Color('#5aa6ff'), azure = new Color('#0560ff'), cyan = new Color('#06a6ff');
export function tint(p) {
  const x = p.x * 10 + 600, c = new Color();
  if (x < 440) c.copy(silver);
  else if (x < 540) c.lerpColors(silver, mid, (x - 440) / 100);
  else if (x < 640) c.lerpColors(mid, azure, (x - 540) / 100);
  else if (x < 800) c.lerpColors(azure, cyan, (x - 640) / 160);
  else c.lerpColors(cyan, azure, Math.min(1, (x - 800) / 200));
  return c;
}

/* position, direction, side and up along a strand, from a table so it is cheap per frame */
class Strand {
  constructor(points, n = 1400, reach = 0, lean = () => 1) {
    const C = curve(points);
    C.arcLengthDivisions = n;
    this.length = C.getLength();
    this.n = n; this.rows = [];
    const e = reach ? reach / this.length : .012;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = C.getPointAt(t), T = C.getTangentAt(t);
      const a = C.getTangentAt(Math.max(0, t - e)), b = C.getTangentAt(Math.min(1, t + e));
      const side = T.clone().cross(new Vector3(0, 0, 1)).normalize(), up = side.clone().cross(T).normalize();
      const bank = MathUtils.clamp(-(a.x * b.y - a.y * b.x) * 1.1, -.28, .28) * lean(t * this.length);
      side.applyAxisAngle(T, bank); up.applyAxisAngle(T, bank);
      this.rows.push({ p, T, side, up });
    }
  }
  at(t, o = { p: new Vector3(), T: new Vector3(), side: new Vector3(), up: new Vector3() }) {
    const x = MathUtils.clamp(t, 0, 1) * this.n, i = Math.min(this.n - 1, x | 0), k = x - i, a = this.rows[i], b = this.rows[i + 1];
    for (const key of ['p', 'T', 'side', 'up']) o[key].lerpVectors(a[key], b[key], k);
    return o;
  }
  spot(t, side, height, out = new Vector3()) {
    const f = this.scratch = this.at(t, this.scratch);
    return out.copy(f.p).addScaledVector(f.side, side).addScaledVector(f.up, height);
  }
}
export const A = new Strand(strand1), B = new Strand(strand2, 1400, 2);
/* the whole trip as one line; places on it are given in units of length */
/* the road lies flat where stages stand on it */
export const R = new Strand([...strand1, ...leap, ...[...strand2].reverse()], 3000, 2, d => 1 - .92 * ease(d, 138, 150) * (1 - ease(d, 172, 186)) - .8 * ease(d, 222, 234));
R.on = (d, o) => R.at(d / R.length, o);
R.put = (d, side, height, out) => R.spot(d / R.length, side, height, out);
const near = q => { let best = 0, m = 1e9; R.rows.forEach((r, i) => { const l = r.p.distanceToSquared(q); if (l < m) { m = l; best = i; } }); return best / R.n * R.length; };
const roadEnd = near(A.at(1).p);
export const EDGE = near(B.at(1).p), S1 = .797 * roadEnd;
/* the leap gets a softer line, so the camera leans into it instead of twitching */
{ const u = R.length / R.n, raw = R.rows, w = Math.round(9 / u), G = []; let sum = 0; for (let j = -w; j <= w; j++) { const g = Math.exp(-.5 * (j * u / 3.6) ** 2); G.push(g); sum += g; }
  R.rows = raw.map((r, i) => { const d = i * u, m = ease(d, roadEnd - 9, roadEnd + 5) * (1 - ease(d, EDGE + 2, EDGE + 13)); if (m <= 0) return r; const o = {};
    for (const k of ['p', 'T', 'side', 'up']) { const v = new Vector3(); for (let j = -w; j <= w; j++) v.addScaledVector(raw[MathUtils.clamp(i + j, 0, R.n)][k], G[j + w] / sum); if (k !== 'p') v.normalize(); o[k] = r[k].clone().lerp(v, m); } return o; }); }
/* the two roads take over place and tilt of the trip, so stages and bridge sit on them exactly */
A.length = near(A.at(1).p); A.rows = A.rows.map((_, i) => R.on(i / A.n * A.length));
{ const n = near(B.at(0).p) - EDGE; B.length = n; B.rows = B.rows.map((_, i) => { const f = R.on(EDGE + (1 - i / B.n) * n); f.T.negate(); f.side.negate(); return f; }); }
/* the six stages */
export const PLACE = [S1, S1 + 14.2, S1 + 28.2, EDGE + 17, EDGE + 31, EDGE + 45.5];

/* smooth interpolation through keys without overshoot */
export function track(keys) {
  const n = keys.length, names = Object.keys(keys[0]).filter(k => k !== 'p'), x = keys.map(k => k.p), M = {};
  for (const name of names) {
    const y = keys.map(k => k[name]), d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
    m[0] = 0; m[n - 1] = 0;
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0;
      else { const w1 = 2 * (x[i + 1] - x[i]) + x[i] - x[i - 1], w2 = x[i + 1] - x[i] + 2 * (x[i] - x[i - 1]); m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
    }
    M[name] = { y, m };
  }
  return p => {
    let i = 0; while (i < n - 2 && p > x[i + 1]) i++;
    const h = x[i + 1] - x[i], u = MathUtils.clamp((p - x[i]) / h, 0, 1), u2 = u * u, u3 = u2 * u, o = {};
    for (const name of names) { const { y, m } = M[name]; o[name] = (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * y[i + 1] + (u3 - u2) * h * m[i + 1]; }
    return o;
  };
}
