/* The flight: scroll position → camera on the track, words, Nova, the six stages and the finale. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { A, R, P, PLACE, EDGE, track, clamp, ease } from './path.js';
import { AT, TOUR, MARK, WHO, SOLVE, END } from './plan.js';
import { Mark } from './mark.js';
import { Pilot } from './pilot.js';
import { projects, startAt } from './projects.js';
import { World } from './world.js';
import { Station } from './stations.js';
import { Nova } from './nova.js';
import { Sound } from './sound.js';

const $ = id => document.getElementById(id), root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches, lite = touch || innerWidth < 760;

/* p counts the flight: 0 to 1 is the way to the first project, AT is where the camera rests in front of each one */
const RISE = [AT[5] + .035, AT[5] + .28], LAY = [MARK - .125, MARK - .03], STOPS = [0, .235, .635, ...AT, TOUR, MARK, WHO, SOLVE, END];

/* camera keys. d: place on the track, h: height, s: sideways, a: how far ahead it looks, lh/ls: height and side
   of that point, f: lens, u: whose "up" counts, r: roll */
const L = A.length, K = (p, t, h, s, a, lh, ls, f, u, r = 0) => ({ p, d: t * L, h, s, a: a * L, lh, ls, f, u, r }), G = (p, d, h, s, a, lh, ls, f, r = 0) => ({ p, d, h, s, a, lh, ls, f, u: 1, r });
const WAY = EDGE - PLACE[2], dock = i => [G(AT[i] - .025, PLACE[i] - 12.1, 3.5, .1, 12.1, 3.9, 0, 61), G(AT[i] + .025, PLACE[i] - 11.5, 3.5, .1, 11.5, 3.9, 0, 59)];
const camAt = track([
  K(0, .012, 1.05, -1.2, .090, .8, .9, 44, 0), K(.07, .030, 1.25, -.9, .088, 1.0, .5, 50, 0), K(.17, .110, 3.1, .4, .088, 2.3, -.2, 64, 0), K(.26, .170, 3.4, .5, .088, 2.5, -.3, 66, 0),
  K(.36, .275, 3.0, .2, .085, 2.4, 0, 66, 0), K(.46, .390, 3.2, -.2, .085, 2.6, .2, 68, 0), K(.555, .530, 2.5, -.9, .088, 3.6, .5, 72, 0), K(.70, .577, 2.4, -1.0, .086, 4.0, .5, 74, 0), K(.79, .660, 3.0, -.3, .082, 3.4, .2, 68, .4),
  K(.875, .714, 3.5, .2, .083, 3.9, 0, 61, 1), K(1.02, .7262, 3.5, .1, .0708, 3.9, 0, 59, 1),
  /* through the first machine, high over the road */
  G(1.085, PLACE[0] - 1.5, 4.9, -.5, 12.5, 2.8, .4, 74, -.10), G(1.13, PLACE[0] + 1.0, 4.4, -.9, 12.4, 3.2, .3, 70, -.05), ...dock(1),
  /* low and wide around the second */
  G(1.295, PLACE[1] - 2.0, 3.6, 1.2, 12.0, 3.3, -.8, 74, .12), G(1.34, PLACE[1] + .8, 3.0, .9, 12.4, 3.6, -.4, 70, .06), ...dock(2),
  /* off the edge: the leap */
  G(1.50, PLACE[2] - 1.5, 4.4, 0, 12, 2.4, 0, 76, 0), G(1.55, PLACE[2] + WAY * .13, 4.0, 0, 14, 1.8, 0, 82, 0), G(1.60, PLACE[2] + WAY * .28, 3.7, .2, 14, 2.0, 0, 84, -.03), G(1.72, PLACE[2] + WAY * .49, 3.4, .2, 14, 2.2, 0, 85, -.06), G(1.84, PLACE[2] + WAY * .70, 3.3, -.2, 14, 2.6, 0, 82, -.03), G(1.93, EDGE - 1, 3.4, 0, 13, 3.4, 0, 72), ...dock(3),
  G(AT[3] + .085, PLACE[3] - 1.6, 4.0, .4, 12.2, 3.0, -.2, 73, .08), G(AT[3] + .13, PLACE[3] + .8, 3.6, .5, 12.4, 3.4, -.1, 69, .04), ...dock(4),
  G(AT[4] + .085, PLACE[4] - 1.6, 5.8, -.5, 12.4, 3.0, .3, 74, -.10), G(AT[4] + .13, PLACE[4] + 1.2, 4.8, -.6, 12.6, 3.3, .2, 70, -.05), ...dock(5),
  /* up and away */
  G(AT[5] + .09, PLACE[5] - 6, 9, 0, 13, 6.0, 0, 62), G(AT[5] + .18, PLACE[5] + 4, 26, 0, 13, 6, 0, 58), G(AT[5] + .38, PLACE[5] + 8, 40, 0, 13, 6, 0, 50)
]);

/* words: [in from, in done, out from, out done]; "through" lets the camera fly through them */
const WORDS = { c1: [-1, -.5, .035, .095, 'through'], hint: [-1, -.5, .004, .03], c2: [.165, .20, .275, .32, 'through'], c3: [.35, .385, .455, .50, 'through'], c4: [.575, .615, .685, .73], c6: [1.505, 1.545, 1.61, 1.65, 'through'], c7: [1.67, 1.71, 1.80, 1.86, 'through'], who: [WHO - .065, WHO - .015, WHO + .035, WHO + .07], solve: [SOLVE - .07, SOLVE - .02, SOLVE + .04, SOLVE + .075], end: [END - .075, END - .025, 9, 10] };
/* when each project builds up, speaks and comes apart */
const TIME = AT.map((a, i) => ({ build: projects[i]?.kind === 'letters' ? [a - .13, a - .008] : i ? [a - .155, a - .03] : [.775, .93], leave: [a + .035, a + .115], nova: i ? [a - .075, a - .02, a + .03, a + .062] : [.905, .96, 1.03, 1.062] }));
projects.forEach((_, i) => WORDS['p' + i] = i ? [AT[i] - .075, AT[i] - .035, AT[i] + .03, AT[i] + .06] : [.90, .94, 1.03, 1.06]);

const Q = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' });
Q.toneMapping = THREE.NeutralToneMapping; Q.toneMappingExposure = 1.1; Q.autoClear = false;
const world = new World(Q, lite), cam = new THREE.PerspectiveCamera(60, 1, .1, 500);
const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: lite ? 2 : 4 });
const comp = new EffectComposer(Q, target), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .42, .55, .95);
const view = new RenderPass(world.scene, cam); comp.addPass(view); comp.addPass(bloom); comp.addPass(new OutputPass());

/* Nova has a flat layer of her own, so the light effects leave her skin alone */
const flat = new THREE.Scene(), flatCam = new THREE.OrthographicCamera(0, 1, 1, 0, -10, 10);
const hello = new Nova({ src: 'nova-hello', still: calm, zone: [.33, .33] }), show = new Nova({ src: 'nova-show', still: calm });
const pick = new Nova({ src: 'nova-pick', still: calm }), invite = new Nova({ src: 'nova-invite', still: calm, zone: [.10, .33] });
flat.add(hello.group, show.group, pick.group, invite.group);
/* her finger meets a key: a ring of light on the glass, and the stage answers. [second, x, y] in her film */
const TAPS = [[1.64, .19, .31], [2.44, .155, .215]], ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } },
  vertexShader: 'varying vec2 vP;void main(){vP=position.xy*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform float uK;varying vec2 vP;void main(){float r=length(vP),w=.05+.05*uK,a=smoothstep(w,0.,abs(r-uK*.9))*(1.-uK)+smoothstep(.55,0.,r)*pow(1.-uK,4.);gl_FragColor=vec4(mix(vec3(.23,.82,1.),vec3(.95,.99,1.),1.-uK)*a,1.);}' }));
ring.renderOrder = 5; ring.visible = false; flat.add(ring);
/* who appears when: film, place on the screen, time, balloon. line: what the balloon says without sound, text and cues:
   what she says with sound, sentence by sentence, with the second at which each one starts */
const HELLO = { voice: 'assets/voice/hello.mp3', cues: [.12, 1.65, 5.81], text: ['Hi, I’m Nova.', 'Frank has the ideas, Cameron writes the code, and I know the way.', 'Come along, I’ll show you what they’ve built.'] };
const YOU = { voice: 'assets/voice/invite.mp3', cues: [.12, 1.59, 5.39], text: ['Now it’s your turn.', 'If you have an idea that doesn’t fit any box, tell us about it.', 'The stranger, the better.'] };
const CAST = [{ who: hello, spot: 'hello', at: [.56, .625, .695, .75], say: 'say', line: 'Hi, I’m Nova. Frank has the ideas, Cameron writes the code. I’ll show you around.', ...HELLO },
  ...projects.flatMap((q, i) => q.nova ? [{ who: { show, pick }[q.nova], spot: 'show', at: TIME[i].nova, say: 'say' + i, line: q.say || '', ...(q.voice && { voice: q.voice, cues: q.cues || [], text: q.speech || [] }) }] : []),
  { who: invite, spot: 'end', at: [END - .10, END - .03, 9, 10], say: 'sayend', line: '', ...YOU }];

const stations = [], NIGHT = [0, 3 / 255, 12 / 255]; let off = false;
let W = 1, H = 1, tall = false, quality = 1, p = 0, vel = 0, time = 0, last = 0, mx = 0, my = 0, tx = 0, ty = 0;
const f = A.at(0), g = A.at(0), look = new THREE.Vector3(), up = new THREE.Vector3(), eye = new THREE.Vector3(), sp = new THREE.Vector3(), old = new THREE.Vector3(), v = new THREE.Vector3();
/* on a phone the names on the track are hidden, so that stop is left out */
const PHONE = STOPS.filter(s => s !== TOUR), pilot = new Pilot(END, () => tall ? PHONE : STOPS, calm);

function size() {
  /* phones: ignore the address bar sliding in and out */
  W = innerWidth; H = touch ? $('gl').offsetHeight : innerHeight; tall = W / H < .8; world.tall(tall); for (const s of stations) s.make.tall?.(tall);
  Q.setPixelRatio(Math.min(devicePixelRatio || 1, lite ? 1.6 : 2) * quality); Q.setSize(W, H, false);
  comp.setPixelRatio(Q.getPixelRatio()); comp.setSize(W, H);
  low[0] = $('end').offsetTop; low[1] = low[0] + $('end').offsetHeight; low[2] = $('who').offsetTop; low[3] = $('solve').offsetTop; document.querySelectorAll('#solve i').forEach((el, i) => { let x = el.offsetWidth / 2, y = el.offsetHeight / 2; for (let n = el; n && n.id !== 'top'; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } rest[i] = [x, y]; });
  cam.aspect = W / H; flatCam.right = W; flatCam.top = H; flatCam.updateProjectionMatrix();
}

/* where the mark stands on the screen (centre and width in pixels): alone, beside the words, above the invitation */
const box = { x: 0, y: 0, w: 1 }, low = [0, 0, 0, 0], rest = [];
function spot(p) {
  const S = tall ? [[.5, .40, .94 * W], [.5, .185, .84 * W], [.5, .150, .62 * W]] : [[.5, .445, Math.min(.72 * W, 1.2 * H)], [.735, .45, Math.min(.44 * W, 1.0 * H)], [0, .255, Math.min(.50 * W, .80 * H)]]; S[3] = [...S[2]];
  /* the mark takes the room between the menu and the invitation, left edges in line */
  if (tall) { S[1][2] = Math.min(S[1][2], (low[2] - 104) / .425); S[1][1] = (66 + .21 * S[1][2]) / H; }
  for (const [s, y] of [[S[2], low[3]], [S[3], low[0]]])
    if (tall) { s[2] = Math.min(s[2], (y - (H < 720 ? 74 : 104)) / .425); s[1] = (62 + .21 * s[2]) / H; }
    else { s[2] = Math.max(180, Math.min(s[2], (y - 104) / .5)); s[0] = (clamp(W * .05, 20, 76) + .45 * s[2]) / W; s[1] = (78 + .21 * s[2]) / H; }
  const a = ease(p, WHO - .12, WHO - .02), b = ease(p, SOLVE - .14, SOLVE - .04), c = ease(p, END - .13, END - .04), f = i => { let x = S[0][i]; x += (S[1][i] - x) * a; x += (S[2][i] - x) * b; return x + (S[3][i] - x) * c; };
  box.x = f(0) * W; box.y = H - f(1) * H; box.w = f(2); return box;
}
/* the last view of the track: straight down, so that it lies exactly under the mark */
const top = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), f: 40 }, ax = new THREE.Vector3(1, 0, 0);
function above(p, time) {
  const q = spot(0), u = 120 / q.w, t = Math.tan(top.f * Math.PI / 360), free = 1 - ease(p, RISE[1] - .06, LAY[0]), tilt = (.20 + (calm ? 0 : my * .05)) * free;
  top.q.setFromAxisAngle(ax, tilt); top.pos.set((W / 2 - q.x) * u - mx * 3 * free, (H / 2 - q.y) * u, H * u / 2 / t).applyQuaternion(top.q);
}

function aim(p, time) {
  const k = camAt(p), sway = calm ? 0 : 1, far = k.far = ease(p, RISE[0], RISE[1]);
  R.on(k.d, f); R.on(k.d + k.a, g); k.t = k.d / L;
  cam.position.copy(f.p).addScaledVector(f.up, k.h + Math.sin(time * .55) * .06 * sway + my * .28).addScaledVector(f.side, k.s + Math.sin(time * .37) * .09 * sway + mx * .5);
  look.copy(g.p).addScaledVector(g.up, k.lh + (tall ? .9 * k.u * k.u - .4 * (1 - k.u) : 0)).addScaledVector(g.side, k.ls + (tall ? 1.7 * (1 - ease(p, 0, .1)) : k.u * .1));
  up.copy(f.up).lerp(g.up, k.u).normalize(); cam.up.copy(up); cam.lookAt(look); if (!calm && k.r) cam.rotateZ(k.r);
  /* narrow screens get a wider lens so nothing important is cut off */
  const rush = calm ? 0 : Math.min(9, Math.abs(vel) * 42) * (1 - far), need = 2 * Math.atan(Math.tan((tall ? 43 + 9 * k.u : 40 + 38 * k.u) * Math.PI / 360) / cam.aspect) * 180 / Math.PI;
  cam.fov = Math.min(88, Math.max(k.f + rush, need));
  if (far > 0) { above(p, time); cam.position.lerp(top.pos, far); cam.quaternion.slerp(top.q, ease(p, RISE[0], RISE[1] - .03)); cam.fov += (top.f - cam.fov) * far; }
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  return k;
}

/* where Nova stands, in pixels from the lower left corner */
function rects() {
  const hh = tall ? Math.min(H * .50, W * 1.12) : Math.min(H * .80, W * .5), hs = tall ? Math.min(H * .38, W * .84) : Math.min(H * .66, W * .40);
  const he = tall ? W > 760 ? Math.min(H * .34, W * .42) : Math.min(H * .36, W * .9, H - low[1]) : Math.min(H * .66, W * .40);
  return { end: { h: he, y: 0, x: W - he * invite.aspect - (tall ? 0 : W * .025) }, hello: { h: hh, y: 0, x: tall ? W - hh * hello.aspect * .97 : W - hh * hello.aspect - W * .045 }, show: { h: hs, y: 0, x: W - hs * show.aspect * (tall ? .985 : 1) - (tall ? 0 : W * .012) } };
}
/* hair: left edge of her hair, low: height of the balloon beside her, both as parts of her height */
function bubble(el, on, rect, hair, low, beside) {
  if (!el.textContent) on = 0; el.style.opacity = on.toFixed(3); el.style.visibility = on > .01 ? 'visible' : 'hidden'; if (on <= .01) return;
  const h = el.offsetHeight, above = !beside && H - rect.h - h > 70;
  const w = el.offsetWidth, r = above ? Math.max(W <= 760 ? 16 : 54, W - rect.x - rect.h * (hair + .17) - w * .5) : W - rect.x - rect.h * hair + 14;
  el.style.right = Math.min(r, W - w - 16) + 'px';
  el.style.top = H - h - (above ? rect.h * .985 + 10 : rect.h * low) + 'px'; el.style.transform = `translateY(${((1 - on) * 14).toFixed(1)}px)`;
}

function words(p) {
  for (const id in WORDS) {
    const [a, b, c, d, way] = WORDS[id], i = ease(p, a, b), o = ease(p, c, d), el = $(id), s = i * (1 - o);
    el.style.opacity = s.toFixed(3); el.style.visibility = s > .004 ? 'visible' : 'hidden';
    if (calm) continue;
    const z = way ? (.86 + .14 * i) * (1 + o * o * 1.9) : 1, y = way ? 0 : (1 - i) * 26 - o * 26; el.style.transform = `translate3d(0,${y.toFixed(1)}px,0) scale(${z.toFixed(4)})`;
  }
  let near = 0; STOPS.forEach((s, i) => { if (Math.abs(s - p) < Math.abs(STOPS[near] - p)) near = i; });
  document.querySelectorAll('#rail button').forEach((b, i) => b.setAttribute('aria-current', i === near));
}

/* from above every stage carries its name and takes you back there */
const tags = [...document.querySelectorAll('#map a')], OUT = [[1, .35], [0, -1], [.75, -.85], [.5, 1], [-.35, 1], [1, -.35]];
function names(p) {
  const on = tall ? 0 : ease(p, RISE[1] - .05, RISE[1] - .01) * (1 - ease(p, LAY[0] - .015, LAY[0] + .01)); $('map').style.visibility = on > .01 ? 'visible' : 'hidden'; $('map').style.opacity = on; if (!on) return;
  tags.forEach((el, i) => { R.put(PLACE[i], 0, .6, v); v.z *= world.scene.scale.z; v.project(cam); const [a, b] = OUT[i], w = el.offsetWidth / 2, h = el.offsetHeight / 2, m = box.w * .052; el.style.transform = `translate(${((v.x + 1) / 2 * W + a * (m + w * Math.abs(a)) - w).toFixed(1)}px,${((1 - v.y) / 2 * H + b * (m + h * .4) - h).toFixed(1)}px)`; });
}

/* three of the loose pixels leave the mark and settle in front of what we solve. [x, y, size] in the picture of the mark */
const FLY = [[1051, 115, 31], [1013, 190, 31], [1153, 170, 31]], dots = [...document.querySelectorAll('#solve i')];
function bits(p, z) {
  if (p < SOLVE - .12 || p > SOLVE + .09) return;
  dots.forEach((el, i) => {
    const k = calm ? 1 : ease(p, SOLVE - .064 + i * .011, SOLVE - .022 + i * .011), [x, y] = rest[i], u = z.w / 1200, w = el.offsetWidth, s = 1 + (FLY[i][2] * u / w - 1) * (1 - k);
    const X = z.x + (FLY[i][0] - 600) * u, Y = H - z.y + (FLY[i][1] - 252) * u, bow = Math.sin(k * Math.PI) * (46 + 26 * i);
    el.style.transform = `translate(${((X - x) * (1 - k) + bow).toFixed(1)}px,${((Y - y) * (1 - k)).toFixed(1)}px) rotate(${((1 - k) * 180 * (k > 0 ? 1 : 0)).toFixed(1)}deg) scale(${s.toFixed(3)})`;
  });
}

/* ---------- Nova's voice ---------- */
const sound = new Sound(), lipsNow = new Float32Array(6); let speaker = null; if (window.flightTest !== undefined || location.hostname === "127.0.0.1") root.sound = sound;
/* she starts when the camera has arrived and stops when it leaves; coming back lets her begin again */
function speak(c, on) {
  if (!c.voice) return write(c, c.line);
  if (on < .05) { c.told = false; if (speaker === c) { sound.hush(.3); speaker = null; } }
  const there = pilot.to == null || Math.abs(pilot.to - pilot.at) < .03;
  if (sound.on && sound.ctx) { if (on > .02) sound.fetchVoice(c.voice); if (on > .9 && there && !c.told) { c.told = true; speaker = c; sound.say(c.voice, () => { if (speaker === c) speaker = null; }); } if (speaker === c && !there && on < .75) { sound.hush(.3); speaker = null; } }
  else if (speaker === c) speaker = null;
  const s = speaker === c ? sound.second : null; if (s == null) return write(c, c.line, !sound.on); let i = 0; c.cues.forEach((t, k) => { if (s >= t - .1) i = k; }); write(c, c.text[i] || c.line);
}
/* the balloon: her line, or the sentence she is just saying */
function write(c, text, ask) { const k = text + (ask ? '|' : ''); if (c.now === k) return; c.now = k; const el = $(c.say); el.replaceChildren(text); if (ask && text && c.voice) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Let her explain'; b.onclick = () => sound.set(true); el.append(b); } }

const from = { x: 0, y: 0 };
function frame(now, dt) {
  const k = aim(p, time), r = rects();
  /* the spark flies ahead, then turns into Nova at the crossing */
  const lead = .038 + .018 * ease(p, .03, .16), wob = calm ? 0 : 1;
  A.spot(k.t + lead, .7 * (1 - ease(p, .02, .14)) + Math.sin(time * .9 + p * 40) * .55 * wob * ease(p, .03, .1), .85 + Math.sin(time * 1.7) * .1 * wob, sp);
  const jump = ease(p, .545, .60); if (jump > 0) { v.set((r.hello.x + r.hello.h * hello.aspect * .6) / W * 2 - 1, (r.hello.y + r.hello.h * .55) / H * 2 - 1, .5).unproject(cam).sub(cam.position).normalize().multiplyScalar(9).add(cam.position); sp.lerp(v, jump); }
  const alive = 1 - ease(p, .57, .612); v.copy(sp).project(cam); from.x = (v.x + 1) / 2 * W; from.y = (v.y + 1) / 2 * H;
  for (const o of [world.core, world.h1, world.h2, world.lamp]) { o.position.copy(sp); o.visible = alive > .01; }
  const big = 1 + jump * .9; world.core.scale.setScalar(Math.max(.01, alive)); world.h1.scale.setScalar((2.9 + 1.2 * ease(p, .02, .12)) * big * (.94 + .06 * Math.sin(time * 5) * wob)); world.h1.material.opacity = .7 * alive; world.h2.scale.setScalar(1.0 * big); world.h2.material.opacity = alive; world.lamp.intensity = ((tall ? .7 : 1.5) + 2.4 * ease(p, .02, .14)) * alive; world.scene.environmentIntensity = (tall ? .11 : .20) + (tall ? .31 : .26) * ease(p, .01, .12);
  world.trailSeed.forEach(([a, b, c, e], i) => { const age = (a + time * .22 * (.6 + e)) % 1, l = .006 + (.030 + Math.min(.05, Math.abs(vel) * .5)) * age; A.spot(k.t + lead - l, .7 * (1 - ease(p, .02, .14)) + b * 1.7 * age, .85 + c * 1.5 * age, v); if (jump > 0) v.lerp(sp, jump); world.trail.set([v.x, v.y, v.z], i * 3); });
  world.tail.geometry.attributes.position.needsUpdate = true; world.tail.visible = alive > .01; world.tu.uA.value = alive; world.tu.uM.value = 11 * Q.getPixelRatio(); world.tu.uS.value = Q.getPixelRatio() * H / Math.tan(cam.fov * Math.PI / 360) * .5;
  /* dust streaks follow the real movement of the camera */
  world.du.uCam.value.copy(cam.position); v.copy(cam.position).sub(old); const sped = dt > 0 ? v.length() / dt : 0; if (sped > .4) world.du.uDir.value.lerp(v.normalize(), .35).normalize(); world.du.uStretch.value += ((calm ? 0 : clamp(sped * .035, 0, 2.6)) - world.du.uStretch.value) * .2; old.copy(cam.position);
  world.update(time, k.t, k.d, { far: k.far, dim: ease(p, RISE[0], RISE[0] + .07), cloud: ease(p, 1.45, 1.51) * (1 - ease(p, AT[3] + .04, AT[3] + .12)), bits: p < 1.1 ? 1 - ease(p, .775, .82) : ease(p, 1.45, 1.50) });
  bloom.strength = .42 - .30 * ease(p, RISE[0], RISE[0] + .07); world.light.intensity = 0; stations.forEach((s, i) => s.update(time, ease(p, ...TIME[i].build), clamp((p - TIME[i].leave[0]) / (TIME[i].leave[1] - TIME[i].leave[0])), k.far, world.light));
  if (p > .28) hello.load(); if (p > .55) show.load(); if (p > .9) pick.load(); if (p > AT[4]) invite.load();
  /* one film can appear at several places, but only at one at a time */
  for (const n of new Set(CAST.map(c => c.who))) {
    let best = null, b = 0; for (const c of CAST) if (c.who === n) { const o = ease(p, c.at[0], c.at[1]) * (1 - ease(p, c.at[2], c.at[3])); if (!best || o > b) { best = c; b = o; } }
    const q = r[best.spot]; if (best.spot === 'show') { from.x = q.x + q.h * .2; from.y = q.h * .55; } else if (best.spot === 'end') { from.x = W * .7; from.y = H * .5; } n.update(b, time, q, from); n.lips(b > .5 && sound.talk && speaker === best ? sound.mouth(lipsNow) : null);
  }
  let hit = 0; ring.visible = false; const film = pick.film ? pick.video.currentTime : 0, q = r.show;
  if (pick.on && pick.b > .7) for (const [s, x, y] of TAPS) { const t = film - s; if (t >= 0 && t < .8) { ring.visible = t < .6; ring.position.set(q.x + q.h * pick.aspect * x, q.h * y, 1); ring.scale.setScalar(q.h * .34); ring.material.uniforms.uK.value = Math.min(1, t / .6); hit = Math.max(hit, Math.min(1, t * 14) * Math.exp(-t * 4)); } }
  stations.forEach(s => s.hit = hit);
  const talk = c => ease(ease(p, c.at[0], c.at[1]) * (1 - ease(p, c.at[2], c.at[3])), .86, 1);
  for (const c of CAST) { const on = talk(c); speak(c, on); if (c.spot === 'hello') bubble($(c.say), on, r.hello, .40, .72, false); else bubble($(c.say), on, r[c.spot], .56, tall ? .44 : .66, tall && (c.spot !== 'end' || W <= 760)); }
  const still = pilot.to == null ? 0 : clamp(Math.abs(vel) * 9); sound.update(dt, still, ease(p, RISE[0], RISE[1]) * (1 - ease(p, WHO, WHO + .08)) * .5);
  names(p);
  /* the track settles into one plane, then the mark is laid over it */
  const plane = ease(p, RISE[1] - .10, LAY[0]); world.scene.scale.z = 1 - .95 * plane; world.deep.material.opacity = .10 * (1 - plane); world.scene.environmentIntensity *= 1 + 1.5 * plane; world.metal.color.setRGB(1 + .5 * plane, 1 + .16 * plane, 1 - .18 * plane); const laid = clamp((p - LAY[0]) / (LAY[1] - LAY[0])), z = spot(p); mark.update(laid, plane, calm ? -1 : time, z); view.scene = laid < 1 ? world.scene : world.night;
  bits(p, z);
  const line = ease(p, MARK - .035, MARK - .005) * (tall && H < 720 ? 1 - ease(p, SOLVE - .14, SOLVE - .08) : 1), s = Math.max(12, z.w * .0255); $('tag').style.opacity = line; $('tag').style.visibility = line > .01 ? 'visible' : 'hidden'; $('tag').style.fontSize = s.toFixed(2) + 'px'; $('tag').style.transform = `translate(-50%,0) translate(${z.x.toFixed(1)}px,${(H - z.y + z.w * .215 + s * 1.1).toFixed(1)}px)`;
  words(p);
  Q.clear(); comp.render(dt); Q.setRenderTarget(null); Q.clearDepth(); Q.render(flat, flatCam);
}

/* slower devices get fewer pixels first, then lose the glow */
let slow = 0, seen = 0;
function watch(dt) { if (document.hidden || dt > .2) return; seen++; slow += ((dt > .026 ? 1 : 0) - slow) * .03; if (seen > 70 && slow > .55) { if (quality > .55) { quality *= .8; size(); } else bloom.enabled = false; seen = 0; slow = 0; } }

function loop(now) {
  if (off) return; requestAnimationFrame(loop); const dt = Math.min(.1, (now - last) / 1000 || .016); last = now; time += calm ? 0 : dt;
  const to = pilot.step(dt);
  if (calm) { const s = STOPS.reduce((a, b) => Math.abs(b - to) < Math.abs(a - to) ? b : a); if (s !== p && !swap) { swap = true; $('gl').style.opacity = 0; setTimeout(() => { p = s; swap = false; $('gl').style.opacity = ''; }, 350); } }
  else { const next = p + (to - p) * (1 - Math.exp(-dt * 4.6)); vel += ((next - p) / dt - vel) * .25; p = next; mx += (tx - mx) * .05; my += (ty - my) * .05; }
  watch(dt); frame(now, dt);
}
let swap = false;

document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); pilot.tour(+b.dataset.go); }));
let wide = innerWidth; addEventListener('resize', () => { if (!touch || innerWidth !== wide) { wide = innerWidth; size(); if (!touch) pilot.put(); } });
if (!touch) addEventListener('pointermove', e => { tx = e.clientX / innerWidth * 2 - 1; ty = 1 - e.clientY / innerHeight * 2; }, { passive: true });

/* sound: one switch in the menu, one button for the take-off */
sound.changed = on => { $('sound').setAttribute('aria-pressed', on); $('sound').querySelector('span').textContent = on ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on'); if (on) CAST.forEach(c => { if (c !== speaker) c.told = false; }); };
sound.changed(false); $('sound').addEventListener('click', () => sound.set(!sound.on));
$('takeoff').addEventListener('click', () => { sound.set(true); $('takeoff').blur(); pilot.fly(pilot.next(pilot.at, 1)); });
/* whoever had it on last time gets it back with the first click or key */
{ let was = ''; try { was = localStorage.getItem('sound') || ''; } catch { /* private window */ } if (was === 'on') { const go = e => { removeEventListener('pointerup', go, true); removeEventListener('keydown', go, true); if (!sound.on && !e.target.closest?.('#sound,#takeoff')) sound.set(true); }; addEventListener('pointerup', go, true); addEventListener('keydown', go, true); } }
/* the contact window stops the flight as long as it is open */
for (const [n, hold] of [['talk', true], ['talkover', false]]) addEventListener(n, () => { pilot.hold = hold; pilot.to = null; pilot.v = 0; root.classList.toggle('talking', hold); });
$('plain').addEventListener('click', e => { e.preventDefault(); off = true; sound.set(false); pilot.on = false; root.classList.remove('ready'); root.classList.add('nogl'); scrollTo(0, 0); });

/* everything is prepared before take-off, so nothing stutters on the way */
const texture = async src => { const t = await new THREE.TextureLoader().loadAsync(src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
await Promise.all(['700 40px "Space Grotesk"', '500 40px "Space Grotesk"'].map(n => document.fonts.load(n))).catch(() => {});
const stuff = await Promise.all(projects.map(q => q.kind === 'letters' ? fetch('assets/letters.json').then(r => r.json()) : q.image ? texture(q.image) : null));
const mark = new Mark(await new THREE.TextureLoader().loadAsync('assets/logo.webp'), new THREE.Vector3(...NIGHT)); flat.add(mark.group);
projects.forEach((q, i) => stations.push(new Station(world, PLACE[i], q, stuff[i])));
size(); if (startAt !== null) { pilot.at = AT[startAt] - .16; pilot.put(); }
p = pilot.at; aim(p, 0); old.copy(cam.position);
world.scene.traverse(o => { for (const m of [o.material].flat()) if (m) { if (m.map?.image) Q.initTexture(m.map); if (m.uniforms?.map?.value) Q.initTexture(m.uniforms.map.value); } });
Q.initTexture(mark.u.map.value); Q.compile(world.scene, cam);
/* lets a test look at one exact moment */
window.flight = { pilot, place: () => p, pick, invite, at(q, t = 3) { p = q; time = t; vel = 0; frame(0, 0); }, hello, show, AT, END, MARK, WHO, view(q) { aim(q, 3); return [...cam.position.toArray(), ...cam.quaternion.toArray(), cam.fov]; } };
if (!window.flightTest) { requestAnimationFrame(n => { last = n; loop(n); root.classList.add('ready'); if (startAt !== null) pilot.fly(AT[startAt], .075); }); } else root.classList.add('ready');
