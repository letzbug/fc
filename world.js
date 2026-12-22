/* Everything you fly past: the ribbon, its lights, the sketches and the station. */
import * as THREE from 'three';
import { A, B, R, P, HALF, THICK, EDGE, tint, ease } from './path.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const hot = (c, i) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) });
let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const FOG = `float fogK(float d){return exp(-uFog*uFog*d*d);}`;
const PAL = ['#1238ff', '#0a6cff', '#12b4ff', '#3bd0ff', '#e8f0ff'];

/* a small light studio, only visible as reflections in the metal */
export function studio(renderer) {
  const e = new THREE.Scene(); e.background = new THREE.Color('#060a15');
  const box = (c, i, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
  box('#ffffff', 3.6, 16, 2.2, -9, 6, 12); box('#cfe2ff', 2.4, 2.6, 16, -14, -6, 5); box('#2f7bff', 4, 16, 2.4, 12, 8, 7);
  box('#3BD0FF', 3.4, 2.4, 14, 14, -8, 6); box('#1F4CFF', 2.4, 24, 5, 0, 16, 2); box('#9fc4ff', 1.4, 20, 2, 0, -15, 3); box('#8fb4ff', .5, 30, 30, 0, 0, 18);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(e, .02).texture; g.dispose(); return t;
}

/* fine scratches along the direction of travel */
function brushed() {
  const k = document.createElement('canvas'); k.width = 512; k.height = 256; const x = k.getContext('2d'); x.fillStyle = '#8c8c8c'; x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 2600; i++) { const v = 110 + rnd() * 90 | 0; x.fillStyle = `rgba(${v},${v},${v},.35)`; x.fillRect(rnd() * 512, rnd() * 256, 30 + rnd() * 260, .6 + rnd()); }
  const t = new THREE.CanvasTexture(k); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function ribbon(S, mat, n) {
  const sec = [], r = .22, corner = (cx, cy, a0) => { for (let i = 0; i <= 4; i++) { const a = a0 + i / 4 * Math.PI / 2; sec.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); } };
  corner(HALF - r, THICK / 2 - r, 0); corner(-HALF + r, THICK / 2 - r, Math.PI / 2); corner(-HALF + r, -THICK / 2 + r, Math.PI); corner(HALF - r, -THICK / 2 + r, Math.PI * 1.5); sec.push(sec[0]);
  const m = sec.length, pos = [], nor = [], col = [], uv = [], idx = [], q = V();
  for (let i = 0; i <= n; i++) {
    const f = S.at(i / n), c = tint(f.p);
    for (const s of sec) { q.copy(f.p).addScaledVector(f.side, s[0]).addScaledVector(f.up, s[1]); pos.push(q.x, q.y, q.z); q.copy(f.side).multiplyScalar(s[2]).addScaledVector(f.up, s[3]); nor.push(q.x, q.y, q.z); col.push(c.r, c.g, c.b); uv.push(i / n * S.length / 14, s[0] / 7); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  for (const e of [0, n]) { const f = S.at(e / n), b = pos.length / 3, c = tint(f.p), d = e ? 1 : -1; for (let j = -1; j < m; j++) { const k = (e * m + j) * 3; j < 0 ? pos.push(f.p.x, f.p.y, f.p.z) : pos.push(pos[k], pos[k + 1], pos[k + 2]); nor.push(f.T.x * d, f.T.y * d, f.T.z * d); col.push(c.r, c.g, c.b); uv.push(0, 0); } for (let j = 1; j < m; j++) e ? idx.push(b, b + j, b + j + 1) : idx.push(b, b + j + 1, b + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return new THREE.Mesh(g, mat);
}

/* light rails with energy running along them */
function rail(S, sd, u, n) {
  const pts = []; for (let i = 0; i <= n; i++) pts.push(S.spot(i / n, sd * (HALF - .1), THICK / 2 + .02));
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, .05, 5), c = [], v = V(), N = g.attributes.position.count;
  for (let i = 0; i < N; i++) { v.fromBufferAttribute(g.attributes.position, i); const k = tint(v).lerp(new THREE.Color('#fff'), .25), blue = ease(v.x * 10 + 600, 440, 620); c.push(k.r, k.g, k.b, blue); }
  g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 4));
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...u, uL: { value: S.length } },
    vertexShader: 'attribute vec4 aC;varying vec4 vC;varying float vS,vD;uniform float uL;void main(){vC=aC;vS=uv.x*uL;vec4 m=modelViewMatrix*vec4(position,1.);vD=-m.z;gl_Position=projectionMatrix*m;}',
    fragmentShader: `varying vec4 vC;varying float vS,vD;uniform float uT,uFog;uniform vec3 uBg;${FOG}
      void main(){float w=fract((vS-uT*9.)/26.),e=smoothstep(.72,.98,w)*(1.-smoothstep(.98,1.,w));float i=mix(.8,1.25,vC.a)+e*mix(.5,3.2,vC.a);
      gl_FragColor=vec4(mix(uBg,vC.rgb*i,fogK(vD)),1.);}` }));
}

/* thin bars that travel on the blue road like data, or mark the silver one like a ruler */
class Bars {
  constructor(list, mat) { this.list = list; this.m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length); this.m.frustumCulled = false; this.o = new THREE.Matrix4(); }
  set(i, b, t) {
    const f = this.f = b.S.at(t, this.f), e = this.o.elements, h = THICK / 2 + .025;
    e[0] = f.T.x * b.l; e[1] = f.T.y * b.l; e[2] = f.T.z * b.l; e[4] = f.side.x * b.w; e[5] = f.side.y * b.w; e[6] = f.side.z * b.w; e[8] = f.up.x * .03; e[9] = f.up.y * .03; e[10] = f.up.z * .03;
    e[12] = f.p.x + f.side.x * b.s + f.up.x * h; e[13] = f.p.y + f.side.y * b.s + f.up.y * h; e[14] = f.p.z + f.side.z * b.s + f.up.z * h; this.m.setMatrixAt(i, this.o);
  }
  update(t) { this.list.forEach((b, i) => this.set(i, b, b.a + (b.t + t * b.v) % (b.e - b.a))); this.m.instanceMatrix.needsUpdate = true; }
}

/* soft light, drawn once */
let halo;
export function disk() {
  if (!halo) { const k = document.createElement('canvas'); k.width = k.height = 256; const x = k.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128); for (let i = 0; i <= 24; i++) g.addColorStop(i / 24, `rgba(255,255,255,${Math.pow(1 - i / 24, 3.1).toFixed(4)})`); x.fillStyle = g; x.fillRect(0, 0, 256, 256); halo = new THREE.CanvasTexture(k); }
  return halo;
}
export function glow(color, size, opacity = 1, depthTest = true) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: disk(), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest, opacity, fog: false })); s.scale.setScalar(size); return s;
}

/* hand sketches: the red channel stores the order of the strokes, so they can draw themselves */
function sketch(draw) {
  const k = document.createElement('canvas'); k.width = k.height = 640; const x = k.getContext('2d'); x.lineWidth = 6; x.lineCap = x.lineJoin = 'round'; const S = [];
  const line = (...p) => S.push(p), ring = (a, b, r, s = 0, e = 6.5, ry = r) => { const q = []; for (let i = 0; i <= 30; i++) { const g = s + (e - s) * i / 30; q.push(a + Math.cos(g) * r, b + Math.sin(g) * ry); } S.push(q); };
  draw(line, ring); let total = 0; const parts = [];
  for (const p of S) for (let i = 0; i < p.length - 2; i += 2) { const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), n = Math.max(1, Math.round(l / 9)); for (let j = 0; j < n; j++) { const a = j / n, b = (j + 1) / n; parts.push([p[i] + (p[i + 2] - p[i]) * a, p[i + 1] + (p[i + 3] - p[i + 1]) * a, p[i] + (p[i + 2] - p[i]) * b, p[i + 1] + (p[i + 3] - p[i + 1]) * b, total += l / n]); } }
  let jx = 0, jy = 0; for (const [a, b, c, d, t] of parts) { const nx = jx * .6 + (rnd() - .5) * 2.6, ny = jy * .6 + (rnd() - .5) * 2.6; x.strokeStyle = `rgb(${Math.round(8 + t / total * 240)},0,0)`; x.beginPath(); x.moveTo(a + jx, b + jy); x.lineTo(c + nx, d + ny); x.stroke(); jx = nx; jy = ny; }
  const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.anisotropy = 4; return t;
}
const measure = (L, a, b, y) => { L(a, y, b, y); L(a, y - 12, a, y + 12); L(b, y - 12, b, y + 12); };
const DRAW = {
  gear: (L, O) => { O(320, 330, 140); O(320, 330, 48); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, c = Math.cos, s = Math.sin; L(320 + c(a - .14) * 140, 330 + s(a - .14) * 140, 320 + c(a - .1) * 186, 330 + s(a - .1) * 186, 320 + c(a + .1) * 186, 330 + s(a + .1) * 186, 320 + c(a + .14) * 140, 330 + s(a + .14) * 140); } L(320, 330, 545, 110, 610, 110); },
  house: (L, O) => { L(80, 330, 320, 120, 560, 330); L(135, 300, 135, 560, 505, 560, 505, 300); L(285, 560, 285, 430, 375, 430, 375, 560); O(210, 390, 32); for (let i = 0; i < 3; i++) L(415 + i * 30, 400, 428 + i * 30, 378, 415 + i * 30, 356, 428 + i * 30, 334); measure(L, 135, 505, 606); },
  juke: (L, O) => { O(320, 270, 180, Math.PI, Math.PI * 2); L(140, 270, 140, 580, 500, 580, 500, 270); O(320, 280, 122, Math.PI, Math.PI * 2); L(198, 280, 198, 365, 442, 365, 442, 280); O(320, 300, 44); O(320, 300, 9); for (let i = 0; i < 5; i++) L(210 + i * 55, 415, 210 + i * 55, 540); measure(L, 140, 500, 615); },
  glasses: (L, O) => { O(200, 330, 104, 0, 6.5, 80); O(440, 330, 104, 0, 6.5, 80); L(304, 315, 320, 303, 336, 315); L(96, 312, 40, 270); L(544, 312, 600, 270); L(440, 330, 510, 170, 600, 170); O(440, 330, 11); },
  door: (L, O) => { L(190, 590, 190, 90, 440, 90, 440, 590, 190, 590); L(190, 90, 370, 150, 370, 640, 190, 590); O(346, 400, 11); O(520, 280, 24); L(544, 280, 544, 165, 594, 185); O(485, 450, 19); L(504, 450, 504, 365, 542, 380); },
  chip: (L, O) => { L(210, 210, 430, 210, 430, 430, 210, 430, 210, 210); O(245, 245, 10); for (let i = 0; i < 4; i++) { const q = 242 + i * 52; L(210, q, 150, q); L(430, q, 490, q); L(q, 210, q, 150); L(q, 430, q, 490); } L(490, 294, 570, 294, 610, 254); L(150, 346, 90, 346, 60, 386); O(616, 248, 8); O(56, 392, 8); L(270, 330, 370, 330); L(270, 360, 340, 360); }
};
const SPOTS = [['gear', .172, 8.8, 4.9, -.4], ['house', .222, -8.8, 5.6, .35], ['glasses', .272, 8.2, 5.2, -.3], ['juke', .325, -8.2, 4.8, .3], ['chip', .378, 8.4, 5.0, -.35], ['door', .432, -7.9, 4.7, .3]];

export class World {
  constructor(renderer, lite) {
    const s = this.scene = new THREE.Scene(), bg = new THREE.Color('#05080F'), fog = .0115;
    s.background = bg; s.fog = new THREE.FogExp2(bg, fog); s.environment = studio(renderer); s.environmentIntensity = .46;
    const u = this.u = { uT: { value: 0 }, uFog: { value: fog }, uBg: { value: bg } };
    const metal = this.metal = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: .82, roughness: .52, roughnessMap: brushed(), clearcoat: .7, clearcoatRoughness: .12 });
    s.add(ribbon(A, metal, lite ? 620 : 1000), ribbon(B, metal, lite ? 420 : 700));
    for (const S of [A, B]) for (const d of [1, -1]) s.add(rail(S, d, u, lite ? 360 : 620));

    /* ruler marks on the silver side */
    const ticks = []; let n = 0; for (let x = 2; x < A.length * .5; x += .8, n++) for (const d of [1, -1]) ticks.push({ S: A, t: x / A.length, l: .035, w: n % 5 ? .34 : .8, s: d * (HALF - .42 - (n % 5 ? .17 : .4)) });
    const tk = new Bars(ticks, new THREE.MeshStandardMaterial({ color: '#43506b', metalness: .4, roughness: .6 })); ticks.forEach((b, i) => tk.set(i, b, b.t)); s.add(tk.m);
    /* data on the blue side */
    const data = []; for (const [S, a, e, c] of [[A, .60, 1, 210], [B, .46, 1, 120]]) for (let i = 0; i < c * (lite ? .6 : 1); i++) data.push({ S, a, e, t: rnd() * (e - a), v: (.012 + rnd() * .03), l: .3 + rnd() * rnd() * 2.2, w: .075, s: (Math.floor(rnd() * 9) - 4) * .7 });
    this.data = new Bars(data, hot('#9fe6ff', 1.9)); s.add(this.data.m);

    this.dust(lite); this.sketches(); this.spark(); this.logoBits(); this.bridge(lite);
    this.light = new THREE.PointLight('#ffffff', 0, 24, 1.4); s.add(this.light);
    const key = this.key = new THREE.DirectionalLight('#ffffff', 1); key.position.set(-40, 30, 60); s.add(key);
    const deep = glow('#1238d8', 90, .10); deep.position.copy(P(840, 250, -30)); const pale = glow('#7f8fc4', 80, .035); pale.position.copy(P(240, 250, -34)); s.add(deep, pale); this.pale = pale; this.deep = deep;
  }

  /* little squares in the dark; they stretch into streaks when you fly fast */
  dust(lite) {
    const n = lite ? 700 : 1500, g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(1, 1, 1), p = new Float32Array(n * 4); g.index = b.index; g.setAttribute('position', b.attributes.position);
    for (let i = 0; i < n; i++) p.set([rnd() * 90, rnd() * 90, rnd() * 60, .35 + rnd() * rnd() * 1.5], i * 4);
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4)); g.instanceCount = n;
    this.du = { uCam: { value: V(0, 0, 0) }, uDir: { value: V(1, 0, 0) }, uStretch: { value: 0 }, uT: this.u.uT };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.du, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aP;uniform vec3 uCam,uDir;uniform float uStretch,uT;varying float vA;
      void main(){vec3 L=vec3(90.,90.,60.),q=aP.xyz+vec3(sin(uT*.13+aP.w*9.),cos(uT*.11+aP.w*7.),sin(uT*.17+aP.w*5.))*.8;q=mod(q-uCam+L*.5,L)-L*.5;
      vec3 d=normalize(uDir),a=normalize(cross(d,vec3(.02,.03,1.))),b=cross(d,a);float s=.045*aP.w;
      vec3 w=uCam+q+(a*position.x+b*position.y)*s+d*position.z*(s+uStretch*aP.w);float r=length(q);
      vA=(1.-smoothstep(20.,42.,r))*smoothstep(1.2,4.,r)*(.35+.5*fract(aP.w*7.3));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: 'varying float vA;void main(){gl_FragColor=vec4(vec3(.56,.74,1.)*vA,1.);}' })); m.frustumCulled = false; this.scene.add(m);
    /* once the mark itself is on the screen only the night remains */
    const n2 = this.night = new THREE.Scene(), twin = new THREE.Mesh(g, m.material); twin.frustumCulled = false; n2.background = this.scene.background; n2.add(twin);
  }

  sketches() {
    this.sk = SPOTS.map(([name, t, side, h, yaw]) => {
      const f = A.at(t), z = f.T.clone().negate(), x = f.up.clone().cross(z), m = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 7.4), new THREE.ShaderMaterial({ side: 2, transparent: true, depthWrite: false, uniforms: { map: { value: sketch(DRAW[name]) }, uK: { value: 0 }, uFog: this.u.uFog },
        vertexShader: 'varying vec2 vUv;varying float vD;void main(){vUv=uv;vec4 m=modelViewMatrix*vec4(position,1.);vD=-m.z;gl_Position=projectionMatrix*m;}',
        fragmentShader: `uniform sampler2D map;uniform float uK,uFog;varying vec2 vUv;varying float vD;${FOG}void main(){vec4 c=texture2D(map,vUv);float o=c.r/max(c.a,.02),k=uK*1.06;float a=c.a*smoothstep(.05,.3,c.a)*step(o,k)*smoothstep(0.,.02,k);float tip=smoothstep(k-.05,k,o);gl_FragColor=vec4(mix(vec3(.78,.87,1.),vec3(.7,1.6,2.2),tip)*1.02,a*fogK(vD)*smoothstep(1.5,5.,vD));}` }));
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, f.up, z)); m.rotateY(yaw); A.spot(t, side, h, m.position); m.userData = { t, side, h }; this.scene.add(m); return m;
    });
  }

  /* on a phone there is no room beside the road, so the sketches hang above it */
  tall(on) { for (const m of this.sk) { const d = m.userData; A.spot(d.t, on ? 2.5 : d.side, on ? 6.9 : d.h, m.position); m.scale.setScalar(on ? .6 : 1); d.z = m.position.z; } }

  spark() {
    this.core = new THREE.Mesh(new THREE.SphereGeometry(.1, 20, 20), hot('#eafaff', 6)); this.h1 = glow('#2f86ff', 5, .85, false); this.h2 = glow('#eafaff', 1.3, 1, false);
    this.lamp = new THREE.PointLight('#9fd8ff', 9, 26, 1.5); this.scene.add(this.core, this.h1, this.h2, this.lamp);
    const n = 90, g = new THREE.BufferGeometry(); this.trail = new Float32Array(n * 3); this.trailSeed = Array.from({ length: n }, () => [rnd(), rnd() - .5, rnd() - .5, rnd()]);
    g.setAttribute('position', new THREE.BufferAttribute(this.trail, 3)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(this.trailSeed.map(s => s[0])), 1));
    this.tu = { uM: { value: 12 }, uS: { value: 1 }, uA: { value: 1 } };
    this.tail = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.tu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float aK;uniform float uS,uM;varying float vK;void main(){vK=aK;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(uS*mix(.10,.025,aK)/max(.4,-m.z),uM);}', fragmentShader: 'varying float vK;uniform float uA;void main(){gl_FragColor=vec4(mix(vec3(.9,1.,1.),vec3(.1,.5,1.),vK)*(1.-vK)*uA,1.);}' })); this.tail.frustumCulled = false; this.scene.add(this.tail);
  }

  /* the loose pixels of the mark, far ahead at the end of the road, and its fine circuit line */
  logoBits() {
    this.bits = []; for (const [a, b, s, c] of [[1051, 115, 31, '#1238ff'], [1013, 190, 31, '#0a6cff'], [939, 223, 31, '#0a58ff'], [1085, 185, 21, '#0a78ff'], [1153, 170, 31, '#16d8ff'], [1122, 232, 31, '#16d0ff']]) { const m = new THREE.Mesh(new THREE.BoxGeometry(s / 10, s / 10, s / 10), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .7, metalness: .4, roughness: .3 })); m.position.copy(P(a, b, 2.5)); this.scene.add(m); this.bits.push(m); }
    const mat = new THREE.MeshStandardMaterial({ color: '#0a62ff', emissive: '#0a62ff', emissiveIntensity: .9, metalness: .4, roughness: .3 }), w = [[690, 340], [848, 345], [924, 268], [995, 268], [1015, 247], [1045, 245]].map(q => P(q[0], q[1], 1.2)), g = this.wire = new THREE.Group();
    for (let i = 0; i < w.length - 1; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, w[i].distanceTo(w[i + 1]), 12), mat); m.position.lerpVectors(w[i], w[i + 1], .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), w[i + 1].clone().sub(w[i]).normalize()); g.add(m); }
    for (const q of w) { const m = new THREE.Mesh(new THREE.SphereGeometry(q === w[5] ? 1.5 : .42, 24, 16), mat); m.position.copy(q); g.add(m); } this.scene.add(g);
  }

  /* where the road ends, pixels lay themselves out under you as you fly, and a cloud of them hangs all around */
  bridge(lite) {
    const step = .86, a = A.length - .4, rows = Math.floor((EDGE + .4 - a) / step), P0 = [], S = [], U = [], D = [], K = [];
    const add = (d, x, y, size, kind) => { const q = R.on(d); P0.push(q.p.x + q.side.x * x + q.up.x * y, q.p.y + q.side.y * x + q.up.y * y, q.p.z + q.side.z * x + q.up.z * y); S.push(q.side.x, q.side.y, q.side.z); U.push(q.up.x, q.up.y, q.up.z); D.push(d, size, kind, 0); K.push(rnd(), rnd(), rnd(), rnd()); };
    for (let i = 0; i < rows; i++) for (let j = 0; j < 8; j++) { const x = (j - 3.5) * .885, edge = j === 0 || j === 7; if (rnd() < (edge ? .22 : .05)) continue; add(a + (i + .5) * step, x, 0, .80, 0); }
    const n = lite ? 230 : 520; for (let i = 0; i < n; i++) { const an = rnd() * 6.283, r = 5.5 + rnd() * rnd() * 17, y = Math.sin(an) * r; add(a - 3 + rnd() * (EDGE - a + 1), Math.cos(an) * r, y < 0 ? y - 1.5 : y + 3.5, .22 + rnd() * rnd() * 1.6, 1); }
    const box = new THREE.BoxGeometry(1, 1, 1), g = new THREE.InstancedBufferGeometry(); g.index = box.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, box.attributes[k]);
    for (const [k, v, m] of [['aP', P0, 3], ['aS', S, 3], ['aU', U, 3], ['aD', D, 4], ['aR', K, 4]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), m)); g.instanceCount = D.length / 4;
    this.bu = { uCam: { value: -99 }, uShow: { value: 0 }, uT: this.u.uT, uFog: this.u.uFog, uBg: this.u.uBg };
    const m = this.cloud = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.bu,
      vertexShader: `attribute vec3 aP,aS,aU;attribute vec4 aD,aR;uniform float uCam,uShow,uT;varying vec3 vN,vW;varying vec2 vUv;varying float vR,vD,vL,vTop;
      mat3 rot(vec3 a,float t){a=normalize(a);float c=cos(t),s=sin(t),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y-a.z*s,o*a.z*a.x+a.y*s,o*a.x*a.y+a.z*s,o*a.y*a.y+c,o*a.y*a.z-a.x*s,o*a.z*a.x-a.y*s,o*a.y*a.z+a.x*s,o*a.z*a.z+c);}
      void main(){vec3 T=cross(aU,aS);float go=aD.x-uCam;mat3 F=mat3(aS,aU,-T);vec3 at=aP,p=position,n=normal;vL=0.;float s=aD.y*uShow;
        if(aD.z<.5){float k=1.-smoothstep(9.+9.*aR.x,25.+12.*aR.x,go);k=1.-pow(1.-k,2.2);float e=smoothstep(-2.,-22.-10.*aR.y,go);float w=1.-k+e*.8;
          at+=(aS*(aR.y-.5)*30.+aU*((aR.z-.62)*24.)+T*(aR.w-.3)*16.)*(1.-k)+(aS*(aR.y-.5)*8.-aU*(3.+9.*aR.z))*e;at+=aU*(-.10+.10*sin(uT*1.1+aD.x*.5+aR.x*2.)*(1.-e));
          p*=vec3(1.,.34,1.)*s*(1.-smoothstep(48.,62.,go));mat3 M=rot(aR.yzw-.5,w*(4.+5.*aR.x));p=F*(M*p);n=F*(M*n);vL=smoothstep(.80,.97,k)*(1.-smoothstep(.985,1.,k))+.16*step(.999,k);}
        else{float t=uT*(.12+.25*aR.x)+aR.y*6.;at+=vec3(sin(uT*.3+aR.x*9.),cos(uT*.27+aR.y*9.),sin(uT*.23+aR.z*9.))*.5;p*=s*(1.-smoothstep(60.,84.,abs(go)));mat3 M=rot(aR.xyz-.5,t);p=M*p;n=M*n;}
        vN=n;vR=aR.w;vUv=uv;vTop=step(.5,normal.y);vec4 w4=vec4(at+p,1.);vW=cameraPosition-w4.xyz;vec4 m=viewMatrix*w4;vD=-m.z;gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying vec3 vN,vW;varying vec2 vUv;varying float vR,vD,vL,vTop;uniform float uFog;uniform vec3 uBg;${FOG}
      vec3 pal(float r){return r<.30?vec3(.006,.04,.95):r<.58?vec3(.003,.14,1.):r<.80?vec3(.006,.42,1.):r<.95?vec3(.044,.63,1.):vec3(.8,.87,1.);}
      void main(){vec3 N=normalize(vN),W=normalize(vW),H=normalize(W+normalize(vec3(-.4,.3,.85)));float l=.22+.55*max(0.,dot(N,normalize(vec3(-.4,.3,.85))))+.18*max(0.,dot(N,normalize(vec3(.7,-.5,.1))));
        vec3 c=pal(vR),o=c*l;o+=vec3(.75,.88,1.)*pow(max(0.,dot(N,H)),36.)*.55;o+=c*pow(1.-max(0.,dot(N,W)),3.)*.8;
        vec2 q=min(vUv,1.-vUv);float e=1.-smoothstep(.0,.055,min(q.x,q.y));o+=mix(c,vec3(.23,.8,1.),.6)*e*(.30+vL*2.2);o+=vec3(.12,.55,1.)*vL*1.1;
        gl_FragColor=vec4(mix(uBg,o,fogK(vD)),1.);}` })); m.frustumCulled = false; this.scene.add(m);
  }

  /* camA: place on the first road, camR: place on the whole trip, far: how much of the mark you see from above */
  update(time, camA, camR, k) {
    this.u.uT.value = time; this.data.update(time); this.u.uFog.value = this.scene.fog.density = .0115 * (1 - k.far) + .0002;
    for (const m of this.sk) { const ahead = m.userData.t - camA; m.material.uniforms.uK.value = ease(ahead, .128, .052); m.visible = ahead > -.03 && ahead < .14 && k.far < .01; m.position.z = m.userData.z + Math.sin(time * .7 + m.userData.t * 40) * .16; }
    this.bits.forEach(m => m.scale.setScalar(Math.max(.001, k.bits))); this.wire.visible = k.far > .02; this.wire.scale.z = Math.max(.01, ease(k.far, .2, .9)); this.wire.children[0].material.emissiveIntensity = .9 * ease(k.far, .3, 1);
    this.key.intensity = 1 - .72 * k.dim; this.pale.material.opacity = .035 * (1 - k.dim); this.bu.uCam.value = camR; this.bu.uShow.value = k.cloud; this.cloud.visible = k.cloud > .001;
  }
}
