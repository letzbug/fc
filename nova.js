/* Nova is a film with transparency: colour in the left half, mask in the right half, and below a strip with her
   mouth in six shapes, taken at the same moment. Whatever she says, the lips are put together while it plays.
   She is drawn on top of the flight and assembled from the pixels of the mark. */
import * as THREE from 'three';
import { clamp } from './path.js';
import { FILMS } from './films.js';

const HASH = `float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 pal(float r){return r<.24?vec3(.07,.22,1.):r<.5?vec3(.04,.42,1.):r<.74?vec3(.07,.7,1.):r<.93?vec3(.23,.82,1.):vec3(.91,.94,1.);}`;

export class Nova {
  /* src: file name without ending; films.js knows its length, its shape and where the mouth is */
  constructor({ src, still, zone = [.19, .33] }) {
    const { loop, aspect, strip, face, cell } = FILMS[src]; this.loop = loop; this.aspect = aspect; this.strip = strip; this.still = still; this.b = 0; this.on = false;
    this.cells = 62;
    this.group = new THREE.Group(); this.group.visible = false;
    this.u = { map: { value: null }, uB: { value: 0 }, uT: { value: 0 }, uGrid: { value: new THREE.Vector2(Math.round(this.cells * aspect), this.cells) }, uS: { value: strip }, uFace: { value: new THREE.Vector4(...face) }, uCell: { value: cell }, uM: { value: new Float32Array(6) }, uZone: { value: new THREE.Vector2(...zone) }, uShade: { value: 0 }, uAsp: { value: aspect } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D map;uniform float uB,uT,uS,uCell,uM[6];uniform vec2 uGrid;uniform vec4 uFace;uniform vec2 uZone;uniform float uShade,uAsp;varying vec2 vUv;${HASH}
      float up(float y){return uS+clamp(y,.002,.998)*(1.-uS);}
      float mask(vec2 u){return smoothstep(.04,.96,texture2D(map,vec2(.501+clamp(u.x,.002,.998)*.498,up(u.y))).g);}
      vec3 col(vec2 u){return texture2D(map,vec2(.001+clamp(u.x,.002,.998)*.498,up(u.y))).rgb;}
      void main(){
        vec2 g=vUv*uGrid,c=floor(g),l=fract(g)-.5,m=(c+.5)/uGrid;float r=h(c+3.),r2=h(c+19.),y=m.y;
        float th=y*.60+r*.32,e=uB*1.04;
        float a=mask(vUv);vec3 rgb=col(vUv);
        /* lips: the six shapes are laid over the closed mouth, soft at the edge of the window */
        vec2 f=(vUv-uFace.xy)/uFace.zw;
        if(f.x>0.&&f.x<1.&&f.y>0.&&f.y<1.){
          vec3 sum=vec3(0.);float w=0.;
          for(int i=0;i<6;i++){float q=uM[i];if(q>.004){sum+=q*texture2D(map,vec2((float(i)+.006+f.x*.988)*uCell,(.012+f.y*.976)*uS)).rgb;w+=q;}}
          vec2 b=smoothstep(vec2(0.),vec2(.12),f)*smoothstep(vec2(0.),vec2(.12),1.-f);
          if(w>0.)rgb=mix(rgb,sum/w,min(1.,w)*b.x*b.y);
        }
        /* cells switch on one after the other, the newest ones still glow in the logo colours */
        float on=step(th,e),fresh=1.-smoothstep(0.,.13,e-th);
        rgb=mix(rgb,pal(r2)*a,fresh*.9);
        /* towards the floor she turns into light: row by row the squares shrink, take on the blue of the track
           and stop covering what is behind them */
        float zone=mix(uZone.x,uZone.y,smoothstep(.27,.52,m.x)),wave=h(vec2(c.x,7.))*.10+h(vec2(floor(c.x*.34),3.))*.12;
        float k=clamp((1.-y/zone)*1.22-r2*.16-wave+.04*sin(uT*.8+r*6.28),0.,1.);
        if(k>0.){
          float q=smoothstep(.16,1.,k),size=.5-.40*q,px=fwidth(g.x)*.8,box=q>0.?smoothstep(size+px,size-px,max(abs(l.x),abs(l.y))):1.;
          float full=mask(m),t=smoothstep(.22,.80,k),in_=mix(a,full,smoothstep(0.,.12,k));vec3 own=mix(rgb,col(m),smoothstep(0.,.14,k));
          float lum=dot(own,vec3(.3,.5,.2));vec3 light=mix(vec3(.03,.17,.80),vec3(.12,.62,1.),clamp(lum*.8+r*.4,0.,1.))*(.42+.60*lum+.22*r)*full;
          rgb=mix(own,light,t)*box*(1.-.50*q);a=in_*box*(1.-smoothstep(.30,.92,k));
        }
        rgb*=on;a*=on;
        /* her shadow falls softly onto everything behind her, to the lower left, where the stage is */
        if(uShade>0.&&a<.995){
          float sh=0.,sum=0.;for(int i=0;i<20;i++){float n=float(i)+.5,q=sqrt(n/20.),w=1.-.62*q*q;vec2 o=vec2(cos(n*2.39996),sin(n*2.39996))*q*.052;sh+=w*mask(vUv+vec2(o.x/uAsp,o.y)+vec2(.050/uAsp,.030));sum+=w;}
          vec2 b=smoothstep(vec2(0.),vec2(.07,.02),vUv)*smoothstep(vec2(0.),vec2(.04,.04),1.-vUv);
          sh=sh/sum*b.x*b.y*uShade*smoothstep(.02,uZone.y*1.05,vUv.y+.05);a+=sh*(1.-a);
        }
        gl_FragColor=vec4(rgb,a);
      }` });
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); this.group.add(this.plane);
    new THREE.TextureLoader().load(`assets/${src}.jpg`, t => { this.poster = this.prep(t); this.u.map.value ||= t; this.sparks(t.image); });
    this.src = src;
  }
  prep(t) { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }
  /* pixels that fly from the spark to their place in the silhouette */
  sparks(img) {
    const w = 60, h = 62, k = document.createElement('canvas'); k.width = w * 2; k.height = h;
    const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, img.width, img.height * (1 - this.strip), 0, 0, w * 2, h);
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
  /* six mouth shapes, or null for a closed mouth */
  lips(v) { const m = this.u.uM.value; if (v) m.set(v); else m.fill(0); }
  /* rect in screen pixels from the lower left corner, from: where the spark is */
  update(b, time, rect, from) {
    this.b = b; const show = b > .001; this.group.visible = show;
    if (show !== this.on) { this.on = show; show ? this.play() : this.video?.pause(); }
    if (!show) { if (this.video && !this.video.paused) this.video.pause(); return; }
    const { x, y, h } = rect, w = h * this.aspect;
    this.group.position.set(x + w / 2, y + h / 2, 0); this.plane.scale.set(w, h, 1);
    this.u.uB.value = clamp(b); this.u.uT.value = time; this.u.uShade.value = .82 * clamp((b - .70) / .3);
    if (this.su) { this.su.uSize.value.set(w, h); this.su.uFrom.value.set(from.x - x - w / 2, from.y - y - h / 2); this.su.uCell.value = h / this.cells; }
  }
}
