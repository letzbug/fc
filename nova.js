/* Nova is a film with transparency: colour in the left half, mask in the right half.
   She is drawn on top of the flight and assembled from the pixels of the mark. */
import * as THREE from 'three';
import { clamp } from './path.js';

const HASH = `float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 pal(float r){return r<.24?vec3(.07,.22,1.):r<.5?vec3(.04,.42,1.):r<.74?vec3(.07,.7,1.):r<.93?vec3(.23,.82,1.):vec3(.91,.94,1.);}`;

export class Nova {
  /* src: file name without ending, loop: second where the endless part starts, aspect: width / height */
  constructor({ src, loop, aspect, still }) {
    this.loop = loop; this.aspect = aspect; this.still = still; this.b = 0; this.on = false;
    this.cells = 62;
    this.group = new THREE.Group(); this.group.visible = false;
    this.u = { map: { value: null }, uB: { value: 0 }, uT: { value: 0 }, uGrid: { value: new THREE.Vector2(Math.round(this.cells * aspect), this.cells) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D map;uniform float uB,uT;uniform vec2 uGrid;varying vec2 vUv;${HASH}
      float mask(vec2 u){return smoothstep(.04,.96,texture2D(map,vec2(.501+clamp(u.x,.002,.998)*.498,u.y)).g);}
      void main(){
        vec2 g=vUv*uGrid,c=floor(g),l=fract(g);float r=h(c+3.),r2=h(c+19.),y=(c.y+.5)/uGrid.y;
        float th=y*.60+r*.32,e=uB*1.04;
        float a=mask(vUv);vec3 rgb=texture2D(map,vec2(.001+clamp(vUv.x,.002,.998)*.498,vUv.y)).rgb;
        float in_=mask((c+.5)/uGrid);
        /* cells switch on one after the other, the newest ones still glow in the logo colours */
        float on=step(th,e),fresh=1.-smoothstep(0.,.13,e-th);
        rgb=mix(rgb,pal(r2)*a,fresh*.9);
        /* the lower edge never quite settles */
        float f=1.-clamp(vUv.y/.235,0.,1.),live=h(c+floor(uT*1.3+r*9.));
        float gone=step(mix(r2,live,.22),f*1.08);
        rgb*=1.-gone;a*=1.-gone;
        float s=.22+.3*h(c+7.);vec2 q=abs(l-.5);
        float bit=gone*step(h(c+31.),.52-.3*f)*step(q.x,s)*step(q.y,s)*step(.5,in_)*(1.-.62*f);
        rgb=mix(rgb,pal(h(c+5.))*bit,bit);a=max(a,bit);
        gl_FragColor=vec4(rgb,a)*on;
      }` });
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); this.group.add(this.plane);
    new THREE.TextureLoader().load(`assets/${src}.jpg`, t => { this.poster = this.prep(t); this.u.map.value ||= t; this.sparks(t.image); });
    this.src = src;
  }
  prep(t) { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }
  /* pixels that fly from the spark to their place in the silhouette */
  sparks(img) {
    const w = 60, h = 62, k = document.createElement('canvas'); k.width = w * 2; k.height = h;
    const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w * 2, h);
    const d = x.getImageData(w, 0, w, h).data, spots = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (d[(j * w + i) * 4] > 140) spots.push([(i + .5) / w, 1 - (j + .5) / h]);
    const n = 520, uv = new Float32Array(n * 2), rnd = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const s = spots[Math.random() * spots.length | 0]; uv.set(s, i * 2); for (let j = 0; j < 4; j++) rnd[i * 4 + j] = Math.random(); }
    const g = new THREE.InstancedBufferGeometry(); g.index = new THREE.PlaneGeometry(1, 1).index; g.setAttribute('position', new THREE.PlaneGeometry(1, 1).attributes.position);
    g.setAttribute('aUv', new THREE.InstancedBufferAttribute(uv, 2)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(rnd, 4)); g.instanceCount = n;
    this.su = { uB: this.u.uB, uSize: { value: new THREE.Vector2() }, uFrom: { value: new THREE.Vector2() }, uCell: { value: 8 } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.su, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec2 aUv;attribute vec4 aR;uniform float uB,uCell;uniform vec2 uSize,uFrom;varying vec3 vC;${HASH}
      void main(){float th=aUv.y*.60+aR.x*.32,e=uB*1.04,k=clamp((e-th+.34)/.34,0.,1.);k=k*k*(3.-2.*k);
        vec2 to=(aUv-.5)*uSize,mid=mix(uFrom,to,.45)+(aR.yz-.5)*uSize.y*vec2(1.1,.9);
        vec2 p=mix(mix(uFrom,mid,k),mix(mid,to,k),k);float a=(1.-k)*7.*(aR.w-.5);
        vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy*uCell*(.55+.8*aR.w)*step(.001,k)*step(k,.995)*smoothstep(0.,.12,k);
        vC=pal(aR.y)*(.55+.45*k);gl_Position=projectionMatrix*modelViewMatrix*vec4(p+q,0.,1.);}`,
      fragmentShader: 'varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.);}' }));
    m.frustumCulled = false; m.renderOrder = 2; this.bits = m; this.group.add(m);
  }
  /* fetch the film ahead of time; the still picture stands in until it plays */
  async load() {
    if (this.asked || this.still) return; this.asked = true;
    const v = this.video = document.createElement('video'), mp4 = v.canPlayType('video/mp4; codecs="avc1.640028"');
    v.muted = v.playsInline = true; v.preload = 'auto'; v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    try {
      const r = await fetch(`assets/${this.src}.${mp4 ? 'mp4' : 'webm'}`); if (!r.ok) throw Error(r.status);
      v.src = URL.createObjectURL(await r.blob());
      v.addEventListener('ended', () => { if (!this.on) return; v.currentTime = this.loop; v.play().catch(() => {}); });
      v.addEventListener('playing', () => { this.film ||= this.prep(new THREE.VideoTexture(v)); this.u.map.value = this.film; }, { once: true });
      if (this.on) this.play();
    } catch (e) { console.warn('Nova stays a still picture:', e.message); }
  }
  play() { const v = this.video; if (!v?.src) return; v.currentTime = 0; v.play().catch(() => {}); }
  /* rect in screen pixels from the lower left corner, from: where the spark is */
  update(b, time, rect, from) {
    this.b = b; const show = b > .001; this.group.visible = show;
    if (show !== this.on) { this.on = show; show ? this.play() : this.video?.pause(); }
    if (!show) { if (this.video && !this.video.paused) this.video.pause(); return; }
    const { x, y, h } = rect, w = h * this.aspect;
    this.group.position.set(x + w / 2, y + h / 2, 0); this.plane.scale.set(w, h, 1);
    this.u.uB.value = clamp(b); this.u.uT.value = time;
    if (this.su) { this.su.uSize.value.set(w, h); this.su.uFrom.value.set(from.x - x - w / 2, from.y - y - h / 2); this.su.uCell.value = h / this.cells; }
  }
}
