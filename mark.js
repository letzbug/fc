/* The finale: the real GC mark, exactly as drawn, takes the place of the track that was flown. */
import * as THREE from 'three';

const PIC = `uniform sampler2D map;uniform float uM,uT;varying vec2 vUv;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  vec4 pic(vec2 u){vec2 i=step(vec2(0.),u)*step(u,vec2(1.));return texture2D(map,clamp(u,0.,1.))*i.x*i.y;}
  /* it is laid over the flown track pixel by pixel, from Frank's side to Cameron's */
  float age(){vec2 g=floor(vUv*vec2(84.,35.));return uM*1.06-(g.x/84.)*.74-h(g+3.)*.20;}`,
  UV = 'varying vec2 vUv;void main(){vUv=(uv-.5)*1.16+.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

export class Mark {
  constructor(tex, night) {
    tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 8;
    this.u = { map: { value: tex }, uM: { value: 0 }, uT: { value: -1 }, uG: { value: 0 }, uBg: { value: night } };
    const quad = new THREE.PlaneGeometry(1, 1), base = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: this.u };
    /* night over the old track, soft blue light, the mark */
    this.veil = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...base, vertexShader: UV, fragmentShader: `uniform vec3 uBg;${PIC}
      void main(){float c=0.;for(int i=0;i<12;i++){float t=float(i)*.5236;vec2 d=vec2(cos(t),sin(t)*2.38);c=max(c,max(pic(vUv+d*.020).a,pic(vUv+d*.038).a));}gl_FragColor=vec4(uBg,smoothstep(.05,.6,c)*step(0.,age()));}` }));
    this.glow = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...base, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vP;void main(){vP=position.xy*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float uG;varying vec2 vP;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){float r=length(vP-vec2(.14,0.)),g=pow(max(0.,1.-r/.86),1.7);gl_FragColor=vec4(vec3(.030,.170,.330)*g*uG+(h(gl_FragCoord.xy)-.5)/255.,1.);}` }));
    this.plate = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...base, vertexShader: UV, fragmentShader: `${PIC}
      void main(){vec4 c=pic(vUv);float on=1.;vec3 rgb=c.rgb;
        if(uM<1.){float e=age();on=step(0.,e);rgb=mix(rgb,mix(vec3(.23,.82,1.),vec3(1.),h(floor(vUv*vec2(84.,35.))+9.)),(1.-smoothstep(0.,.07,e))*.85);}
        if(uT>=0.){float s=vUv.x+vUv.y*.22;rgb+=smoothstep(.075,0.,abs(s-(fract(uT/8.)*3.4-.5)))*.20;}
        gl_FragColor=vec4(rgb,c.a*on);}` }));
    this.group = new THREE.Group(); [this.veil, this.glow, this.plate].forEach((m, i) => { m.renderOrder = i - 3; this.group.add(m); }); this.group.visible = false;
  }
  /* m: how much of it is laid, g: light behind it, box: centre and width on the screen, measured from the lower left corner */
  update(m, g, time, { x, y, w }) {
    this.group.visible = g > 0; if (!g) return; this.u.uM.value = m; this.u.uG.value = g; this.u.uT.value = time; this.veil.visible = m > 0 && m < 1; this.plate.visible = m > 0;
    for (const p of [this.veil, this.plate]) { p.position.set(x, y, 0); p.scale.set(w * 1.16, w * .42 * 1.16, 1); } this.glow.position.set(x, y, 0); this.glow.scale.set(w * 1.55, w * 1.0, 1);
  }
}
