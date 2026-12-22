/* The six stages. Every project stands on the same kind of stage; "kind" in data/projects.json decides what is built on it. */
import * as THREE from 'three';
import { R, clamp, ease } from './path.js';
import { glow, hot, disk } from './world.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
let seed = 29; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const back = k => { k = clamp(k) - 1; return 1 + 2.1 * k * k * k + 1.1 * k * k; };
const paint = (w, h, draw) => { const k = document.createElement('canvas'); k.width = w; k.height = h; draw(k.getContext('2d'), w, h); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

export class Station {
  constructor(world, d, project, content) {
    this.d = d; this.p = project; this.hit = 0; const f = R.on(d), g = this.g = new THREE.Group(), up = f.up.clone();
    /* the stage faces the place where the camera will stop */
    const z = R.put(d - 11.7, .1, 3.5).sub(f.p); z.addScaledVector(up, -z.dot(up)).normalize(); const x = up.clone().cross(z).normalize();
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z)); R.put(d, .1, .5, g.position); world.scene.add(g);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(4.9, 4.65, .36, 96), world.stageMetal ||= new THREE.MeshPhysicalMaterial({ color: '#0a1836', metalness: .85, roughness: .28, clearcoat: 1 })));
    [4.9, 4.3].forEach((r, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, i ? .018 : .05, 8, 128), hot('#3BD0FF', i ? 1 : 1.7)); m.rotation.x = Math.PI / 2; m.position.y = .19; g.add(m); });
    this.wave = new THREE.Mesh(new THREE.RingGeometry(.97, 1, 96), new THREE.MeshBasicMaterial({ color: '#3BD0FF', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.wave.rotation.x = -Math.PI / 2; this.wave.position.y = .2; g.add(this.wave);
    this.beacon = glow('#7fdcff', 1, 0, false); R.put(d, .1, 1.5, this.beacon.position); world.scene.add(this.beacon);
    this.body = new THREE.Group(); this.body.position.y = .18; g.add(this.body);
    this.aura = glow(project.aura || '#2f6bff', 20, 0); this.aura.position.set(0, 4.2, -1.5); this.body.add(this.aura);
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(11, 4.6), new THREE.MeshBasicMaterial({ map: disk(), color: project.light || '#7fb4ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); this.pool.rotation.x = -Math.PI / 2; this.pool.position.set(0, .03, 1.5); this.body.add(this.pool);
    this.light = { color: new THREE.Color(project.light || '#9fd0ff'), at: V(0, 2.4, 2.6), power: 11 };
    this.make = (KINDS[project.kind] || KINDS.photo)(this, content);
  }
  /* b: how far it is built, x: how far it has come apart again, far: seen from high above */
  update(time, b, x, far, light) {
    this.body.visible = b > .001 && x < .999 && far < .7; const w = (time * .34 + this.d) % 1; this.wave.scale.setScalar(.6 + w * 3.6); this.wave.material.opacity = (1 - w) * .5 * (1 - far);
    this.beacon.material.opacity = far * (.8 + .2 * Math.sin(time * 1.6 + this.d)); this.beacon.scale.setScalar(13);
    if (!this.body.visible) return; const lit = ease(b, .55, 1) * (1 - ease(x, 0, .5)), beat = .92 + .08 * Math.sin(time * 2.2);
    this.aura.material.opacity = .15 * lit; this.pool.material.opacity = .5 * lit * beat;
    this.make.update(time, b, x, lit);
    if (lit > 0) { light.color.copy(this.light.color); light.position.copy(this.light.at); this.body.localToWorld(light.position); light.intensity = this.light.power * lit * beat; }
  }
}

/* ---------- a photo without background, assembled from the pixels of the mark ---------- */
function photo(st, tex) {
  const { p } = st, H = p.height || 7.9, W = H * tex.image.width / tex.image.height, ny = 44, nx = Math.max(12, Math.round(ny * W / H)), c = document.createElement('canvas'); c.width = nx * 4; c.height = ny * 4;
  const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(tex.image, 0, 0, c.width, c.height); const d = q.getImageData(0, 0, c.width, c.height).data, tiles = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let a = 0; for (let v = 0; v < 4; v++) for (let w = 0; w < 4; w++) a = Math.max(a, d[(((ny - 1 - j) * 4 + v) * c.width + i * 4 + w) * 4 + 3]); if (a > 20) tiles.push([i, j]); }
  const box = new THREE.BoxGeometry(1, 1, 1), g = new THREE.InstancedBufferGeometry(); g.index = box.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, box.attributes[k]);
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(tiles.flat()), 2)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(tiles.length * 4).map(rnd), 4)); g.instanceCount = tiles.length;
  const u = { map: { value: tex }, uK: { value: 0 }, uX: { value: 0 }, uT: { value: 0 }, uHit: { value: 0 }, uMode: { value: { lamps: 0, stage: 1, screen: 3 }[p.effect] ?? 2 }, uN: { value: new THREE.Vector2(nx, ny) }, uS: { value: new THREE.Vector2(W, H) } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, alphaTest: .3,
    vertexShader: `attribute vec2 aC;attribute vec4 aR;uniform float uK,uT,uX;uniform vec2 uN,uS;varying vec2 vUv;varying float vK,vF,vR,vL;
    mat3 rot(vec3 a,float t){a=normalize(a);float c=cos(t),s=sin(t),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y-a.z*s,o*a.z*a.x+a.y*s,o*a.x*a.y+a.z*s,o*a.y*a.y+c,o*a.y*a.z-a.x*s,o*a.z*a.x-a.y*s,o*a.y*a.z+a.x*s,o*a.z*a.z+c);}
    void main(){vec2 u=(aC+.5)/uN;float d=(u.y*.42+abs(u.x-.5)*.35+aR.x*.30)*.62;float k=clamp((uK-d)/.38,0.,1.);k=1.-pow(1.-k,3.);
      vec3 to=vec3((u.x-.5)*uS.x,u.y*uS.y,0.),dir=normalize(vec3((u.x-.5)*2.6+(aR.y-.5)*1.6,(u.y-.35)*1.6+(aR.z-.3)*1.4,(aR.w-.45)*2.4));
      vec3 at=to+dir*(3.+aR.x*11.)*(1.-k)+vec3(sin(uT*.7+aR.y*20.),cos(uT*.6+aR.z*20.),sin(uT*.5+aR.w*20.))*.35*(1.-k);
      /* leaving: it opens from the middle so the camera can fly through */
      float mid=length((u-vec2(.5,.5))*vec2(uS.x/uS.y,1.)),e=clamp((uX*1.5-mid*.55-aR.z*.25)/.7,0.,1.);e=e*e*(3.-2.*e);
      vec2 r2=(u-vec2(.5,.5))*uS+(aR.yw-.5)*1.5;at+=vec3(normalize(r2+.001)*(4.+aR.x*8.),(aR.x-.25)*8.)*e;k=min(k,1.-e);
      vec3 s=vec3(uS/uN,.10)*mix(.55+.5*aR.w,1.,k)*smoothstep(0.,.13,uK-aR.z*.10)*(1.-smoothstep(.55,1.,e));mat3 M=rot(aR.yzw-.5,(1.-k)*(3.+5.*aR.x));vec3 p=M*(position*s);
      vUv=(aC+uv)/uN;vK=k;vF=step(.5,normal.z);vR=aR.y;vL=.55+.45*abs(normalize(mat3(modelViewMatrix)*(M*normal)).z);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(at+p,1.);}`,
    fragmentShader: `uniform sampler2D map;uniform float uK,uT,uMode,uHit;varying vec2 vUv;varying float vK,vF,vR,vL;
    vec3 pal(float r){return r<.26?vec3(.006,.04,1.):r<.52?vec3(.003,.15,1.):r<.76?vec3(.006,.46,1.):r<.94?vec3(.044,.63,1.):vec3(.8,.87,1.);}
    void main(){vec4 c=texture2D(map,vUv);float m=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)),bulb=smoothstep(.62,.95,m)*smoothstep(.15,.6,m-lo);
      float beat=.5+.5*sin(uT*2.2+vUv.x*7.+floor(vUv.y*3.)*2.1),gain=.06+.30*beat;
      if(uMode>.5){/* light runs up the tubes and around the arch */float arc=vUv.y<.62?vUv.y*1.2:.744+(1.5708-abs(atan(vUv.y-.62,vUv.x-.5)-1.5708))*.46;bulb=smoothstep(.45,.9,m)*smoothstep(.25,.6,m-lo);gain=-.42+1.25*pow(.5+.5*sin(arc*11.-uT*3.4),2.);}
      if(uMode>1.5)bulb=0.;
      vec3 photo=pow(c.rgb,vec3(1.12))*.96*(1.+bulb*(gain+1.5*uHit)+(uMode>1.5?.35*uHit:0.));
      if(uMode>2.5)photo=c.rgb*1.8/(1.+.85*c.rgb)*(1.+.35*uHit)*(.90+.10*smoothstep(.10,.0,abs(vUv.x+vUv.y*.3-fract(uT/7.)*2.4+.4)));
      float land=smoothstep(.86,1.,vK);vec3 col=mix(pal(vR)*vL*.95,photo,land*vF);float a=mix(1.,c.a,land);
      if(a<.3||(vF<.5&&vK>.995))discard;gl_FragColor=vec4(col+pal(.8)*.35*smoothstep(.8,.93,vK)*(1.-land),a);}` }));
  m.position.set(0, -.01 + (p.lift || 0), .5); m.rotation.y = { lamps: -.17, stage: -.08, screen: -.10 }[p.effect] || 0; m.frustumCulled = false; st.body.add(m);
  st.pool.scale.x = clamp(W / 6.2, .6, 1.15); st.light.at.y = Math.max(2.4, (p.lift || 0) + H * .4);
  const more = (EFFECTS[p.effect] || (() => ({ update() {} })))(st, W, H);
  return { update(time, b, x, lit) { u.uK.value = b; u.uX.value = x; u.uT.value = time; u.uHit.value = st.hit; more.update(time, b, x, lit); } };
}

const EFFECTS = {
  /* four moving heads behind the jukebox */
  stage(st) {
    const h = 15, geo = new THREE.ConeGeometry(2.1, h, 48, 1, true).translate(0, -h / 2, 0).rotateX(Math.PI);
    const L = [['#ff2f7d', -3.5, -.5], ['#ffb02e', -1.5, -.16], ['#2fd0ff', 1.5, .16], ['#3b5bff', 3.5, .5]].map(([c, x, a], i) => {
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: 2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(c) }, uA: { value: 0 } },
        vertexShader: 'varying vec3 vN,vP;varying float vY;void main(){vY=position.y/15.;vN=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);vP=m.xyz;gl_Position=projectionMatrix*m;}',
        fragmentShader: 'uniform vec3 uC;uniform float uA;varying vec3 vN,vP;varying float vY;void main(){float f=abs(dot(normalize(vN),normalize(vP)));gl_FragColor=vec4(uC*uA*pow(max(0.,1.-vY),1.7)*pow(f,2.2)*smoothstep(0.,.03,vY),1.);}' }));
      m.position.set(x, .1, -2.6); m.frustumCulled = false; st.body.add(m); const head = new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 12), hot(c, 3)); head.position.copy(m.position); st.body.add(head); return { m, head, a, i };
    });
    return { update(time, b, x, lit) { for (const { m, head, a, i } of L) { m.rotation.z = -a + Math.sin(time * .8 + i * 1.7) * .30; m.rotation.x = -.10 + Math.sin(time * .63 + i * 2.3) * .16; m.material.uniforms.uA.value = lit * (.55 + .25 * Math.sin(time * 3.4 + i * 1.57) + 1.7 * st.hit); head.scale.setScalar(Math.max(.001, lit)); } } };
  },
  /* an app or a website: its screen floats in a cone of light from the stage */
  screen(st, W, H) {
    const y = st.p.lift || 0, g = new THREE.BufferGeometry(), a = .9, b = W / 2 * .94; g.setAttribute('position', new THREE.Float32BufferAttribute([-a, .06, .5, a, .06, .5, b, y, .5, -b, y, .5], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const u = { uC: { value: st.light.color }, uA: { value: 0 }, uT: { value: 0 } }, cone = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, side: 2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform vec3 uC;uniform float uA,uT;varying vec2 vUv;void main(){float e=smoothstep(0.,.16,vUv.x)*smoothstep(1.,.84,vUv.x),s=.75+.25*sin(vUv.y*26.-uT*3.);gl_FragColor=vec4(uC*uA*e*s*mix(.55,.10,vUv.y),1.);}' })); cone.rotation.y = -.10;
    const eye = new THREE.Mesh(new THREE.TorusGeometry(a, .035, 8, 60).rotateX(Math.PI / 2), hot(st.p.light || '#7fd0ff', 1.5)); eye.position.set(0, .06, .5); st.body.add(cone, eye); st.pool.scale.set(.55, 1, .6);
    return { update(time, b, x, lit) { u.uA.value = lit * (1 - x) + st.hit * .6; u.uT.value = time; eye.scale.setScalar(Math.max(.001, lit)); } };
  },
  /* simulated qubits: points of light on three orbits, in front of and behind the column */
  orbits(st, W, H) {
    const O = [[3.0, .30, .1, 1.0], [3.35, -.42, 1.9, -.8], [2.7, 1.05, .9, 1.25]].map(([r, tilt, turn, v], i) => {
      const g = new THREE.Group(); g.position.set(0, H * .56, .5); g.rotation.set(tilt, 0, turn * .35 - .3); const u = { uP: { value: 0 }, uA: { value: 0 } };
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, .022, 8, 200).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'varying float vA;void main(){vA=atan(position.z,position.x);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `uniform float uP,uA;varying float vA;void main(){float d=fract((uP-vA)*${v > 0 ? '1.' : '-1.'}/6.28318);float t=pow(1.-d,5.);gl_FragColor=vec4((vec3(.05,.22,.7)+vec3(.35,1.3,2.2)*t)*uA,1.);}` }));
      const dot = new THREE.Mesh(new THREE.SphereGeometry(.10, 20, 16), hot('#d8f6ff', 4)), hal = glow(i === 2 ? '#ffb84d' : '#3bd0ff', 1.7, .9); g.add(m, dot, hal); st.body.add(g); return { g, u, dot, hal, r, v };
    });
    st.aura.scale.setScalar(17); st.light.at.set(0, 3.6, 3);
    return { update(time, b, x, lit) { const s = ease(b, .35, 1) * (1 + x * 2.2), a = lit * (1 - x); O.forEach(({ g, u, dot, hal, r, v }, i) => { const p = time * v * .9 + i * 2.1; g.scale.setScalar(Math.max(.001, s)); g.rotation.y = time * .12 * (i % 2 ? -1 : 1); u.uP.value = p % TAU; u.uA.value = a; dot.position.set(Math.cos(p) * r, 0, Math.sin(p) * r); hal.position.copy(dot.position); hal.material.opacity = .9 * a; dot.visible = a > .02; }); } };
  }
};

/* ---------- liesen.: loose letters find their places ---------- */
function letters(st, data) {
  const S = 1.66, LH = 2.02, geo = {}, shapes = c => { const sp = new THREE.ShapePath(); for (const [o, ...a] of data.glyphs[c].p) o === 'M' ? sp.moveTo(...a) : o === 'L' ? sp.lineTo(...a) : sp.quadraticCurveTo(...a); return sp.toShapes(); };
  for (const c in data.glyphs) if (data.glyphs[c].p.length) { const g = new THREE.ExtrudeGeometry(shapes(c), { depth: .13, curveSegments: 5, bevelEnabled: true, bevelThickness: .018, bevelSize: .012, bevelSegments: 2 }); g.translate(-data.glyphs[c].w / 2, -.36, -.065); geo[c] = g; }
  const white = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: .62, emissive: '#c4d2ff', emissiveIntensity: .30 }), ink = white.clone(); ink.emissiveIntensity = .3;
  const g = new THREE.Group(); st.body.add(g); const L = [], x0 = -4.85; let n = 0;
  data.text.forEach((line, j) => { let x = x0; for (const c of line) { const w = data.glyphs[c].w * S; if (geo[c]) { const m = new THREE.Mesh(geo[c], j === 2 ? ink : white); m.scale.setScalar(S); g.add(m); L.push({ m, i: n++, home: V(x + w / 2, 6.5 - j * LH + S * .36, .4), off: V((rnd() - .5) * 19, (rnd() - .42) * 7, 1.5 + rnd() * 19), rot: V((rnd() - .5) * 1.1, (rnd() - .5) * 1.0, (rnd() - .5) * 2.2), flip: /[bdpqnuaesE]/.test(c) && rnd() < .62 ? Math.PI : 0, ph: rnd() * TAU, sp: .5 + rnd() * .8 }); } x += w; } });
  /* ruled lines, the red margin and the yellow marker of the app */
  const flat = (c, w, h, o = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(w / 2, 0, 0), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); g.add(m); return m; };
  const rules = data.text.map((_, j) => { const m = flat('#5b7fe0', 11, .03, .8); m.position.set(x0 - .5, 6.5 - j * LH - .28, 0); return m; }), margin = flat('#E2506A', .04, 6.6, .9); margin.position.set(x0 - .5, 5.0, 0);
  const wide = [...data.text[2]].reduce((s, c) => s + data.glyphs[c].w * S, 0) + .5, mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute([.16, 1.5, 0, 0, -.48, 0, wide - .14, -.48, 0, wide, 1.5, 0], 3)); mg.setIndex([0, 1, 2, 0, 2, 3]);
  const mark = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFE14D').multiplyScalar(.93), side: 2 })); mark.position.set(x0 - .25, 6.5 - 2 * LH, .1); g.add(mark);
  const cw = new THREE.Color('#eef3ff'), cd = new THREE.Color('#11143a'); st.light.color.set('#ffffff'); st.light.at.set(1.5, 7.5, 14); st.light.power = 84; st.aura.scale.setScalar(24); st.pool.visible = false;
  const tmp = V(0, 0, 0); let tall = false;
  return {
    tall(on) { tall = on; const n = !on && st.p.nova; g.position.set(on ? .22 : n ? .62 : 1.55, on ? .1 : n ? .35 : 0, 0); g.scale.setScalar(on ? .82 : n ? .88 : 1); },
    update(time, b, x) {
      const done = ease(b, .86, 1), gone = ease(x, 0, 1);
      for (const l of L) { const o = l.i / L.length, k = ease(b, .20 + .36 * o, .50 + .38 * o), r = 1 - k; tmp.copy(l.off).multiplyScalar(r); if (tall) tmp.x *= .55;
        l.m.position.copy(l.home).add(tmp); l.m.position.x += Math.sin(time * l.sp + l.ph) * .5 * r + Math.sign(l.home.x + (tall ? 0 : 1.2) || 1) * gone * (5 + 4 * Math.abs(Math.sin(l.ph))); l.m.position.y += Math.cos(time * l.sp * .8 + l.ph) * .5 * r + Math.sin(l.ph) * 2.5 * gone; l.m.position.z += gone * 3;
        l.m.rotation.set(l.rot.x * (r + gone), l.rot.y * (r + gone) + l.flip * (1 - ease(k, .45, .95)) + Math.sin(time * .5 + l.ph) * .15 * r, l.rot.z * (r + gone)); l.m.scale.setScalar(S * Math.max(.001, ease(b, .02 + .1 * o, .10 + .1 * o)) * (1 - ease(x, .6, 1))); }
      const q = ease(b, .5, .9) * (1 - ease(x, 0, .35)); rules.forEach((m, j) => m.scale.x = Math.max(.001, ease(q, j * .18, .6 + j * .2))); margin.scale.y = Math.max(.001, q);
      mark.scale.x = Math.max(.001, done * (1 - ease(x, 0, .3))); mark.visible = mark.scale.x > .01; const dark = ease(b, .90, .97) * (1 - ease(x, 0, .2)); ink.color.lerpColors(cw, cd, dark); ink.emissiveIntensity = .30 * (1 - dark);
    }
  };
}

/* ---------- Lumetta: a pop-up book and the little light that tells the story ---------- */
function book(st) {
  const g = new THREE.Group(); g.position.set(0, .55, .7); g.rotation.x = .17; st.body.add(g);
  const cream = '#F7ECD9', cover = new THREE.Mesh(new THREE.BoxGeometry(8.9, .14, 5.7), new THREE.MeshPhysicalMaterial({ color: '#d98a3a', roughness: .5, metalness: .1, clearcoat: .4 })), stack = new THREE.Mesh(new THREE.BoxGeometry(8.4, .2, 5.3), new THREE.MeshStandardMaterial({ color: cream, roughness: .8 })); cover.position.y = -.17; g.add(cover, stack);
  const page = paint(1024, 640, (x, w, h) => { x.fillStyle = cream; x.fillRect(0, 0, w, h); x.fillStyle = '#1d2a57'; x.fillStyle = '#6a6f8c'; for (const s of [70, 570]) for (let i = 0; i < 13; i++) x.fillRect(s, 80 + i * 40, i % 5 === 4 ? 210 : 330 + (i * 37 % 50), 7); const q = x.createLinearGradient(440, 0, 584, 0); q.addColorStop(0, 'rgba(120,80,40,0)'); q.addColorStop(.5, 'rgba(90,60,40,.55)'); q.addColorStop(1, 'rgba(120,80,40,0)'); x.fillStyle = q; x.fillRect(440, 0, 144, h); });
  const pg = new THREE.PlaneGeometry(8.4, 5.3, 80, 1).rotateX(-Math.PI / 2), pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) { const u = Math.abs(pp.getX(i)) / 4.2; pp.setY(i, .10 + .80 * Math.sqrt(u) * Math.exp(-2.2 * u)); } pg.computeVertexNormals(); g.add(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: page, roughness: .8 })));
  /* paper layers, drawn once */
  const edge = (x, path, fill, lw = 9) => { x.lineJoin = 'round'; x.beginPath(); path(); x.closePath(); x.fillStyle = fill; x.fill(); x.lineWidth = lw; x.strokeStyle = '#f3e7d2'; x.save(); x.clip(); x.stroke(); x.restore(); };
  const hill = (x, w, h, a, base, f) => { x.moveTo(6, h); x.lineTo(6, base); for (let i = 0; i <= 60; i++) { const u = i / 60; x.lineTo(6 + u * (w - 12), base - a * (.5 + .5 * Math.sin(u * f + 1.1)) * (.55 + .45 * Math.sin(u * 3.1))); } x.lineTo(w - 6, h); };
  const wavy = (x, w, h, n, y0, r) => { x.moveTo(4, h); x.lineTo(4, y0); const s = (w - 8) / n; for (let i = 0; i < n; i++) x.quadraticCurveTo(4 + s * (i + .5), y0 - r, 4 + s * (i + 1), y0); x.lineTo(w - 4, h); };
  const house = (x, a, b, s, c) => { x.fillStyle = c; x.strokeStyle = '#f3e7d2'; x.lineWidth = 5; x.beginPath(); x.moveTo(a - s, b); x.lineTo(a - s, b - s * 1.0); x.lineTo(a, b - s * 1.9); x.lineTo(a + s, b - s * 1.0); x.lineTo(a + s, b); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#FFC861'; x.fillRect(a - s * .28, b - s * .85, s * .56, s * .5); };
  const LAYERS = [
    [7.9, 5.3, -2.15, 0, 1180, 790, (x, w, h) => { const q = x.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#141d48'); q.addColorStop(.65, '#2f428f'); q.addColorStop(1, '#5a6fc0'); edge(x, () => { x.moveTo(8, h); x.lineTo(8, h * .62); x.bezierCurveTo(8, -h * .2, w - 8, -h * .2, w - 8, h * .62); x.lineTo(w - 8, h); }, q, 14); x.fillStyle = '#fff3cf'; for (let i = 0; i < 46; i++) { const a = 90 + rnd() * (w - 180), b = 60 + rnd() * h * .55, s = 2 + rnd() * rnd() * 9; if (Math.hypot((a - w / 2) / (w * .46), (b - h * .62) / (h * .56)) < 1) { x.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? s * .42 : s, t = k * Math.PI / 5 - 1.57; x.lineTo(a + Math.cos(t) * r, b + Math.sin(t) * r); } x.fill(); } } }],
    [7.7, 2.5, -1.45, .10, 1160, 376, (x, w, h) => edge(x, () => hill(x, w, h, 210, 240, 9), '#3d53a8')],
    [7.6, 2.0, -.75, .20, 1160, 306, (x, w, h) => { house(x, 200, 158, 48, '#26357c'); house(x, 318, 176, 34, '#26357c'); house(x, 1010, 176, 40, '#26357c'); edge(x, () => hill(x, w, h, 130, 220, 7.4), '#2a3a86'); }],
    [7.4, 1.15, -.05, .32, 1160, 180, (x, w, h) => edge(x, () => wavy(x, w, h, 11, 74, 58), '#3f7fe0', 8)],
    [2.7, 2.9, .35, .42, 480, 516, (x) => { x.lineJoin = 'round'; const f = '#f8eedb'; x.strokeStyle = '#8a4f27'; x.lineWidth = 13; for (const m of [170, 300]) { x.beginPath(); x.moveTo(m, 420); x.lineTo(m, m === 170 ? 70 : 30); x.stroke(); } x.fillStyle = '#e2506a'; x.beginPath(); x.moveTo(306, 26); x.lineTo(392, 46); x.lineTo(306, 74); x.fill(); x.strokeStyle = '#cdb893'; x.lineWidth = 5; for (const [a, b, w, h] of [[92, 98, 150, 112], [80, 222, 176, 130], [218, 86, 168, 122], [206, 220, 196, 136]]) { x.fillStyle = f; x.beginPath(); x.moveTo(a + 8, b); x.lineTo(a + w - 8, b); x.quadraticCurveTo(a + w + 14, b + h / 2, a + w, b + h); x.lineTo(a, b + h); x.quadraticCurveTo(a + 26, b + h / 2, a + 8, b); x.closePath(); x.fill(); x.stroke(); } x.fillStyle = '#a5612f'; x.strokeStyle = '#f3e7d2'; x.lineWidth = 8; x.beginPath(); x.moveTo(30, 384); x.lineTo(452, 372); x.quadraticCurveTo(428, 500, 352, 512); x.lineTo(118, 512); x.quadraticCurveTo(52, 470, 30, 384); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#FFC861'; for (const a of [140, 225, 310]) { x.beginPath(); x.arc(a, 436, 17, 0, 7); x.fill(); } }],
    [7.2, .95, .95, .50, 1160, 154, (x, w, h) => edge(x, () => wavy(x, w, h, 9, 66, 56), '#59a4f5', 8)]
  ].map(([w, h, z, delay, cw, ch, draw], i) => { const hinge = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ map: paint(cw, ch, draw), alphaTest: .5, side: 2 })); m.material.color.setScalar(.82 + i * .03); hinge.add(m); hinge.position.set(i === 4 ? .9 : 0, .12, z); g.add(hinge); return { hinge, m, delay, i }; });
  /* the little light */
  const orb = new THREE.Group(), ball = new THREE.Mesh(new THREE.SphereGeometry(.52, 40, 30), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(1.45) })), h1 = glow('#ff9d2e', 7, .75), h2 = glow('#ffdf9a', 2.6, .9), eye = new THREE.MeshBasicMaterial({ color: '#5a3208' }); h2.position.z = -.3; h1.position.z = -.4;
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.06, 14, 12), eye); e.scale.set(.8, 1.35, .4); e.position.set(s * .15, .04, .51); orb.add(e); }
  const rays = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(.03, .16, 4, 8).rotateZ(Math.PI / 2), hot('#ffe2a0', 1.6)); orb.add(m); return m; }); orb.add(ball, h1, h2); st.body.add(orb);
  st.light.color.set('#ffdca6'); st.light.power = 30; st.aura.material.color.set('#ff9d2e'); st.pool.material.color.set('#ffb352');
  let fit = .9;
  return {
    tall(on) { fit = on ? .8 : .9; },
    update(time, b, x) {
      const s = ease(b, .02, .34) * (1 - ease(x, .55, 1)); g.scale.setScalar(Math.max(.001, s * fit)); g.visible = s > .002; g.position.y = .55 - 1.5 * (1 - s);
      for (const l of LAYERS) { const k = clamp((b - .34 - l.delay * .62) / .30), y = back(k) * (1 - ease(x, l.delay * .4, .32 + l.delay * .4)); l.hinge.rotation.x = -(1 - y) * 1.53 - .02; l.m.visible = y > .02; }
      LAYERS[4].hinge.rotation.z = Math.sin(time * .9) * .045; LAYERS[4].hinge.position.y = .12 + Math.sin(time * 1.3) * .06; LAYERS[3].hinge.position.x = Math.sin(time * .7) * .10; LAYERS[5].hinge.position.x = -Math.sin(time * .8) * .13;
      const a = ease(b, .25, .8), t = time * .55; orb.position.set(-2.15 + Math.sin(t) * .55 + (1 - a) * 6 - x * 2, 5.55 + Math.sin(t * 1.7) * .22 + (1 - a) * 5 + x * 6, 1.5 + Math.cos(t) * .3 + (1 - a) * 4); orb.scale.setScalar(Math.max(.001, ease(b, .2, .5))); orb.rotation.z = Math.sin(t * 1.3) * .10;
      h1.material.opacity = .62 + .08 * Math.sin(time * 2); rays.forEach((m, i) => { const q = i / 6 * TAU + time * .35; m.position.set(Math.cos(q) * .98, Math.sin(q) * .98, 0); m.rotation.z = q; }); st.light.at.copy(orb.position); st.light.at.z += 1;
    }
  };
}

/* ---------- TORMAT: the ring-core memory of an old jukebox, and the record it picks ---------- */
function cores(st) {
  const nx = 20, ny = 10, dx = .385, dy = .325, g = new THREE.Group(); g.position.set(0, 2.1, 1.7); g.rotation.x = -.13; st.body.add(g);
  const chrome = new THREE.MeshPhysicalMaterial({ color: '#d8dde8', metalness: 1, roughness: .16, clearcoat: 1 }), copper = new THREE.MeshStandardMaterial({ color: '#e08a4a', metalness: .9, roughness: .3, emissive: '#7a2f0c', emissiveIntensity: .35 }), W = nx * dx, H = ny * dy;
  const board = new THREE.Mesh(new THREE.BoxGeometry(W + .7, H + .95, .10), new THREE.MeshPhysicalMaterial({ color: '#25080c', roughness: .5, metalness: .2, clearcoat: .5 })); board.position.set(0, .12, -.32); g.add(board);
  for (const [w, h, x, y] of [[W + 1.0, .16, 0, H / 2 + .66], [W + 1.0, .16, 0, -H / 2 - .42], [.16, H + 1.24, W / 2 + .44, .12], [.16, H + 1.24, -W / 2 - .44, .12]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, Math.max(w, h), 20), chrome); if (w > h) m.rotation.z = Math.PI / 2; m.position.set(x, y, -.2); g.add(m); }
  for (const sx of [-1, 1]) for (const y of [H / 2 + .66, -H / 2 - .42]) { const m = new THREE.Mesh(new THREE.SphereGeometry(.16, 24, 16), chrome); m.position.set(sx * (W / 2 + .44), y, -.2); g.add(m); }
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(W, .30), new THREE.MeshBasicMaterial({ map: paint(2048, 80, (x, w, h) => { x.fillStyle = '#c8102e'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff4e4'; x.font = '700 46px "Space Grotesk",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 20; i++) x.fillText(i + 1, (i + .5) * w / 20, h / 2 + 3); }) })); strip.position.set(0, H / 2 + .30, -.26); strip.material.color.setScalar(.85); g.add(strip);
  const X = i => (i - (nx - 1) / 2) * dx, Y = j => ((ny - 1) / 2 - j) * dy;
  const wires = new THREE.InstancedMesh(new THREE.CylinderGeometry(.013, .013, 1, 6), copper, nx + ny), o = new THREE.Object3D(); for (let i = 0; i < nx; i++) { o.position.set(X(i), 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, H + .3, 1); o.updateMatrix(); wires.setMatrixAt(i, o.matrix); } for (let j = 0; j < ny; j++) { o.position.set(0, Y(j), 0); o.rotation.set(0, 0, Math.PI / 2); o.scale.set(1, W + .3, 1); o.updateMatrix(); wires.setMatrixAt(nx + j, o.matrix); } g.add(wires);
  const ringG = new THREE.TorusGeometry(.105, .040, 10, 22).rotateY(Math.PI / 2), rings = new THREE.InstancedMesh(ringG, new THREE.MeshPhysicalMaterial({ color: '#76839f', metalness: .35, roughness: .35, clearcoat: .6 }), nx * ny), lit = new THREE.InstancedMesh(ringG, hot('#ffb347', 2.6), 14), start = []; rings.frustumCulled = lit.frustumCulled = wires.frustumCulled = false;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) start.push([X(i), Y(j), rnd(), rnd(), rnd()]); g.add(rings, lit);
  const pulse = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), hot('#ffd9a0', 2.4)); g.add(m); return m; }), flash = glow('#ff9a3c', 1.5, 0); g.add(flash);
  /* the record */
  const RR = 3.0, u = { uA: { value: 0 }, uL: { value: 0 }, map: { value: paint(1024, 1024, (x) => { x.fillStyle = '#c8102e'; x.fillRect(0, 0, 1024, 1024); x.strokeStyle = '#f3efe8'; x.lineWidth = 5; for (const r of [498, 236]) { x.beginPath(); x.arc(512, 512, r, 0, 7); x.stroke(); } x.fillStyle = '#fff6ea'; x.textAlign = 'center'; x.font = '700 124px "Space Grotesk",sans-serif'; x.fillText('TORMAT', 512, 206); x.font = '500 46px "Space Grotesk",sans-serif'; x.fillText('The Jukebox Cave', 512, 838); x.fillText('45 rpm', 512, 906); x.font = '700 60px "Space Grotesk",sans-serif'; x.fillText('A 1', 150, 532); x.fillText('B 1', 874, 532); }) } };
  const rec = new THREE.Group(), disc = new THREE.Mesh(new THREE.RingGeometry(RR * .217, RR, 160, 1), new THREE.ShaderMaterial({ side: 2, uniforms: u, vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D map;uniform float uA,uL;varying vec2 vP;float h(float n){return fract(sin(n*91.7)*4375.5);}
    void main(){float r=length(vP)/${RR.toFixed(2)},a=atan(vP.y,vP.x);vec3 c;
      if(r<.514){float q=r/.514*.5,s=a-uA;c=texture2D(map,vec2(.5)+vec2(cos(s),sin(s))*q).rgb;c=c*(.42+.5*uL)+vec3(1.,.8,.7)*pow(abs(cos(a-1.1)),30.)*.10;}
      else{float n=floor(r*230.),w=.55+.45*h(n)+.25*sin(r*900.);float gap=smoothstep(.004,.0,abs(r-.60))+smoothstep(.004,.0,abs(r-.955));float wob=.05*sin(a*3.+uA);
        float s1=pow(abs(cos(a-1.05+wob)),26.),s2=pow(abs(cos(a-2.35-wob)),44.);c=vec3(.010,.012,.020)+(vec3(.34,.52,1.)*s1*.85+vec3(1.,.55,.28)*s2*.55)*w*(1.-gap*.6)*uL;c+=vec3(.9,.35,.12)*smoothstep(.1,-1.,vP.y/${RR.toFixed(2)})*.05*w;}
      gl_FragColor=vec4(c,1.);}` })), rim = new THREE.Mesh(new THREE.TorusGeometry(RR, .03, 8, 160), new THREE.MeshBasicMaterial({ color: '#28324e' })), hub = new THREE.Mesh(new THREE.TorusGeometry(RR * .217, .035, 8, 90), chrome); rec.add(disc, rim, hub); rec.position.set(0, 5.45, -.6); rec.rotation.set(-.06, -.16, 0); st.body.add(rec);
  st.light.color.set('#ffc08a'); st.light.at.set(-1.5, 5.4, 6.5); st.light.power = 24; st.aura.material.color.set('#ff4a2a'); st.pool.material.color.set('#ff7a3c');
  const pick = n => { const a = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1, b = Math.abs(Math.sin(n * 78.233) * 12543.123) % 1; return [a * nx | 0, b * ny | 0]; };
  return {
    update(time, b, x) {
      const s = ease(b, .02, .3) * (1 - ease(x, .6, 1)); g.scale.setScalar(Math.max(.001, s * .88));
      start.forEach(([a, c, r1, r2, r3], i) => { const k = ease(b, .18 + r1 * .3, .48 + r1 * .4), e = ease(x, r2 * .3, .6 + r2 * .3), f = 1 - k; o.position.set(a + (r2 - .5) * 9 * f + a * e * 1.6, c + (r3 - .2) * 7 * f + c * e * 1.6, (r1 + .3) * 8 * f + (r3 - .2) * 9 * e); o.rotation.set(0, Math.PI / 4 + (f + e) * 5 * r2, (f + e) * 6 * r3 + ((i % 20 + (i / 20 | 0)) % 2 ? .5 : -.5)); o.scale.setScalar(Math.max(.001, ease(b, .1 + r3 * .1, .25 + r3 * .1))); o.updateMatrix(); rings.setMatrixAt(i, o.matrix); }); rings.instanceMatrix.needsUpdate = true;
      const on = ease(b, .88, 1) * (1 - ease(x, 0, .2)), n = Math.floor(time / 1.5), q = time / 1.5 - n; for (let i = 0; i < 14; i++) { const [a, c] = pick(n - i), a1 = i === 0 ? ease(q, .42, .5) : i === 13 ? 1 - ease(q, 0, .4) : 1; o.position.set(X(a), Y(c), 0); o.rotation.set(0, Math.PI / 4, (a + c) % 2 ? .5 : -.5); o.scale.setScalar(Math.max(.001, on * a1 * (i === 0 ? 1.12 + .5 * (1 - ease(q, .42, .8)) : 1.08) * (1 + .7 * st.hit))); o.updateMatrix(); lit.setMatrixAt(i, o.matrix); } lit.instanceMatrix.needsUpdate = true;
      const [a, c] = pick(n), run = clamp(q / .42), wave = Math.sin(run * Math.PI) * on; pulse[0].position.set(THREE.MathUtils.lerp(-W / 2, X(a), run), Y(c), 0); pulse[0].scale.set(1.1 * wave + .001, .03, .03); pulse[1].position.set(X(a), THREE.MathUtils.lerp(H / 2, Y(c), run), 0); pulse[1].scale.set(.03, 1.1 * wave + .001, .03); flash.position.set(X(a), Y(c), .1); flash.material.opacity = on * Math.max(ease(q, .40, .46) * (1 - ease(q, .5, .95)), st.hit); flash.scale.setScalar(1.5 + 3.5 * st.hit); st.aura.material.opacity += .16 * st.hit;
      const r = ease(b, .30, .85); rec.position.y = 5.45 - 5.4 * (1 - r) + x * 7; rec.scale.setScalar(Math.max(.001, r)); u.uA.value = -(time * 1.7 % TAU) - r * 5; u.uL.value = ease(b, .5, 1) * (.95 + .05 * Math.sin(time * 1.7));
    }
  };
}

const KINDS = { photo, letters, book, cores };
