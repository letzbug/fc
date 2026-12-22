import * as bild from './bild.js';
import { draft, worker, base64, zip } from './lager.js';
import * as stimme from './stimme.js';

const $ = id => document.getElementById(id), all = (q, r = document) => [...r.querySelectorAll(q)], pick = (name, v) => { const e = all(`input[name=${name}]`); if (v !== undefined) e.forEach(i => i.checked = i.value === v); return e.find(i => i.checked)?.value; };
const el = (tag, set = {}, ...kids) => { const e = Object.assign(document.createElement(tag), set); e.append(...kids.filter(k => k != null)); return e; };
const J = JSON.stringify, clone = o => JSON.parse(J(o)), today = () => new Date().toLocaleDateString('sv'), rand = () => Math.random().toString(36).slice(2, 7).padEnd(5, '0');
const slug = t => t.toLowerCase().normalize('NFKD').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'projekt';
const STAGE = { letters: 'platz-letters.webp', book: 'platz-book.webp', cores: 'platz-cores.webp' };
const PROMPT = `Ich gebe dir ein Foto von einem Projekt. Mach daraus ein Produktbild für unsere dunkle 3D-Webseite.

Bitte genau so:
- Zeig nur das Gerät, vollständig und nicht angeschnitten, mit etwas Rand rundherum.
- Hintergrund: eine einzige, gleichmäßige dunkelgraue Fläche. Kein Boden, kein Schatten, keine Möbel, keine Kabel im Weg, keine Personen.
- Gerade von vorn auf Augenhöhe, senkrechte Kanten bleiben senkrecht.
- Klares, weiches Licht von vorn oben. Eigene Lampen und Bildschirme des Geräts leuchten kräftig.
- Das Gerät bleibt, wie es ist: gleiche Form, Farben, Schalter, Teile, Kratzer. Erfinde nichts dazu und lass nichts weg.
- Schrift und Logos auf dem Gerät exakt übernehmen. Wenn du eine Schrift nicht lesen kannst, lass sie unscharf, statt etwas zu erfinden.
- Scharf, natürliche Farben, kein Text im Bild, kein Rahmen. Mindestens 1500 Pixel hoch.`;

let online = null, cur = null, live = false, canCut = false, files = new Map(); const urls = new Map();
const ton = path => urls.get(path) || '../' + path;
const src = p => STAGE[p.kind] || urls.get(p.image) || '../' + p.image;
const keep = (path, blob) => { files.set(path, blob); if (urls.has(path)) URL.revokeObjectURL(urls.get(path)); urls.set(path, URL.createObjectURL(blob)); };
const dirty = () => J(cur) !== J({ projects: online.projects, archive: online.archive });
const used = () => [...files].filter(([path]) => [...cur.projects, ...cur.archive].some(p => p.image === path || p.voice === path));

function news(text, kind = '', ...buttons) { const n = $('news'); n.className = kind; n.replaceChildren(...(text ? [el('p', { textContent: text }), ...buttons] : [])); }
const act = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, onclick, className });
function ask(title, yes, ...body) { return new Promise(ok => { $('askh').textContent = title; $('askyes').textContent = yes; $('askbody').replaceChildren(...body); const d = $('ask'); d.returnValue = 'no'; d.onclose = () => ok(d.returnValue === 'yes'); d.showModal(); }); }

/* ---------- overview ---------- */
function shot(p) { return el('div', { className: 'shot' }, el('img', { src: src(p), alt: '', className: STAGE[p.kind] ? 'whole' : '', loading: 'lazy' })); }
function draw() {
  $('slots').replaceChildren(...cur.projects.map((p, i) => {
    const changed = J(p) !== J(online.projects[i]), s = shot(p); if (changed) s.append(el('span', { className: 'tag', textContent: online.projects.some(o => o.id === p.id) ? 'geändert' : 'neu' }));
    const swap = d => { const L = cur.projects; [L[i], L[i + d]] = [L[i + d], L[i]]; save(); all('.move button', $('slots').children[i + d])[d > 0 ? 1 : 0].focus(); };
    const li = el('li', { className: changed ? 'changed' : '' }, el('article', { className: 'card' }, s, el('div', { className: 'text' }, el('h3', { textContent: p.title }), el('p', { textContent: p.line })),
      el('div', { className: 'acts' }, act('Bearbeiten', () => edit(i)), act('Ersetzen', () => edit(i, true)), el('span', { className: 'move' },
        Object.assign(act('‹', () => swap(-1), 'quiet'), { disabled: !i, title: 'Früher im Flug', ariaLabel: `${p.title} früher im Flug` }), Object.assign(act('›', () => swap(1), 'quiet'), { disabled: i === 5, title: 'Später im Flug', ariaLabel: `${p.title} später im Flug` }))))); li.dataset.n = i + 1; return li;
  }));
  $('oldp').textContent = cur.archive.length ? 'Ersetzte Projekte bleiben hier und lassen sich jederzeit zurückholen.' : 'Noch leer. Wenn du ein Projekt ersetzt, landet das alte hier.';
  $('archive').replaceChildren(...cur.archive.map((p, i) => {
    const to = el('select', { ariaLabel: `Platz für ${p.title}` }, ...cur.projects.map((q, k) => el('option', { value: k, textContent: `Platz ${k + 1} (${q.title})` })));
    return el('li', {}, shot(p), el('div', {}, el('h3', { textContent: p.title }), el('p', { className: 'note', textContent: p.archived ? `im Archiv seit ${p.archived.split('-').reverse().join('.')}` : '' })),
      el('div', { className: 'acts' }, to, act('Zurückholen', () => { const k = +to.value, { archived, ...back } = p, out = cur.projects[k]; cur.archive.splice(i, 1); cur.projects[k] = back; cur.archive.unshift({ ...out, archived: today() }); save(); news(`„${back.title}“ steht wieder auf Platz ${k + 1}, „${out.title}“ ist jetzt im Archiv.`); }),
        act('Löschen', async () => { if (await ask(`„${p.title}“ löschen?`, 'Löschen', el('p', { textContent: 'Das Projekt verschwindet aus dem Archiv, sobald du veröffentlichst.' }))) { cur.archive.splice(cur.archive.indexOf(p), 1); save(); } }, 'quiet')));
  }));
  const n = cur.projects.filter((p, i) => J(p) !== J(online.projects[i])).length, d = dirty(); $('state').textContent = !d ? 'Alles ist online.' : n ? `${n === 1 ? '1 Platz' : n + ' Plätze'} geändert, noch nicht online` : 'Archiv geändert, noch nicht online'; if (!d && !live) $('state').textContent = 'Keine Änderungen'; $('state').className = d ? 'changed' : '';
  post(); $('go').textContent = live ? 'Veröffentlichen' : 'Änderungen als ZIP'; $('go').disabled = !d; $('link').textContent = live ? 'Abmelden' : 'Verbinden';
}
function save() { draw(); dirty() ? draft.set({ cur, base: online.base, files: used(), at: Date.now() }) : draft.drop(); }

/* ---------- test flight ---------- */
function fly(list, i) {
  window.flightDraft = list.map(p => ({ ...p, ...(p.image && { image: new URL(src(p), location.href).href }), ...(p.voice && { voice: new URL(ton(p.voice), location.href).href }) }));
  const f = el('iframe', { title: 'Probeflug', src: `../index.html?preview&at=${i}` }); all('.sky', $('flight'))[0].replaceChildren(f); f.onload = () => f.contentWindow?.focus(); $('flight').showModal();
}
$('land').onclick = () => $('flight').close(); $('flight').onclose = () => { all('.sky', $('flight'))[0].replaceChildren(); };
all('input[name=dev]').forEach(r => r.onchange = () => $('flight').classList.toggle('phone', pick('dev') === 'phone'));
$('tryall').onclick = () => fly(cur.projects, Math.max(0, cur.projects.findIndex((p, i) => J(p) !== J(online.projects[i]))));

/* ---------- editor ---------- */
let E = null; const F = ['title', 'line', 'link', 'linkText', 'say', 'alt'];
async function edit(i, fresh = false) {
  const p = fresh ? { kind: 'photo', nova: 'show', effect: 'calm' } : clone(cur.projects[i]);
  E = { i, fresh, p, base: null, mask: null, undo: [], screen: p.effect === 'screen', framed: p.effect === 'screen', look: { auto: fresh, light: 0, contrast: 0, color: 0 }, touched: false, ownLight: !fresh, ownFx: !fresh };
  $('edith').textContent = fresh ? `Neues Projekt für Platz ${i + 1} (statt ${cur.projects[i].title})` : `${p.title} bearbeiten`; $('take').textContent = fresh ? 'Projekt ersetzen' : 'Übernehmen'; $('wrong').textContent = $('picnote').textContent = ''; $('file').value = '';
  for (const k of F) { $('f-' + k).value = p[k] || ''; } $('f-speech').value = (p.speech || []).join(' '); E.voice = p.voice ? { path: p.voice, cues: p.cues || [], text: $('f-speech').value } : null; quiet(); $('voicenote').textContent = ''; count(); pick('nova', p.nova || ''); pick('effect', p.effect && p.effect !== 'screen' ? p.effect : 'calm'); $('f-light').value = p.light || '#9fd0ff';
  const own = STAGE[p.kind]; $('special').hidden = !own; $('help').hidden = $('fx').hidden = $('lightrow').hidden = !!own; $('drop').hidden = !!own || !fresh; $('work').hidden = true; if (own) all('img', $('special'))[0].src = own; rows();
  $('edit').showModal();
  if (!own && !fresh) try { $('work').hidden = false; busy('Bild wird geladen'); const e = E, c = await bild.open(await (await fetch(src(p))).blob()); if (E !== e) return; start(c, true); } catch { note('Das Bild ließ sich nicht laden. Du kannst ein neues nehmen.'); } finally { busy(); }
}
/* ---------- Nova's voice ---------- */
const spoken = () => $('f-speech').value.replace(/\s+/g, ' ').trim(), player = new Audio(); player.onended = player.onpause = () => $('listen').textContent = 'Anhören';
function quiet() { player.pause(); player.removeAttribute('src'); }
function voiceRow() { const t = spoken(), v = E.voice, fresh = v && v.text === t; $('voice').disabled = !t || E.speaking || fresh; $('own').disabled = !t || E.speaking; $('listen').hidden = !fresh; if (!E.speaking && !E.voiceBad) $('voicenote').textContent = !t ? 'Ohne Text bleibt Nova stumm und zeigt nur die Sprechblase.' : fresh ? (v.blob ? 'Fertig. Hör sie dir an.' : '') : v ? 'Der Text ist neu. Erzeuge die Stimme noch einmal, damit beides zusammenpasst.' : 'Jetzt fehlt nur noch die Stimme.'; }
async function giveVoice(how) {
  const e = E, t = spoken(); if (!t) return; quiet(); e.speaking = true; e.voiceBad = false; voiceRow();
  try { const list = stimme.sentences(t), r = await how(list, m => { if (E === e) $('voicenote').textContent = m + ' …'; }); if (E !== e) return; e.voice = { path: '', blob: r.blob, type: r.type, cues: r.cues, text: t }; $('wrong').textContent = ''; }
  catch (x) { if (E === e) { e.voiceBad = true; $('voicenote').textContent = x.message; } } finally { e.speaking = false; if (E === e) voiceRow(); }
}
$('voice').onclick = () => giveVoice(stimme.speak); $('own').onclick = () => { $('record').value = ''; $('record').click(); }; $('record').onchange = e => { const f = e.target.files[0]; if (f) giveVoice(list => stimme.recording(f, list)); };
$('listen').onclick = () => { if (!player.paused) return player.pause(); const v = E.voice; player.src = v.blob ? v.url ||= URL.createObjectURL(v.blob) : ton(v.path); $('listen').textContent = 'Stopp'; player.play().catch(() => { $('voicenote').textContent = 'Die Aufnahme lässt sich hier nicht abspielen.'; }); };
$('f-speech').oninput = () => { E.voiceBad = false; count(); voiceRow(); $('wrong').textContent = ''; };
const note = t => $('picnote').textContent = t, busy = t => { $('busy').hidden = !t; $('busy').textContent = t ? t + ' …' : ''; };
function count() { for (const s of all('small[data-for]')) { const f = $(s.dataset.for), n = f.maxLength - f.value.length; s.textContent = n < 25 ? `noch ${n} Zeichen` : ''; s.className = n < 5 ? 'full' : ''; } }
function rows() { $('sayrow').hidden = $('voicerow').hidden = !pick('nova'); voiceRow(); if (!STAGE[E.p.kind]) $('fx').hidden = E.screen; $('cuttools').hidden = E.screen; $('tolrow').hidden = live && canCut && !E.noCut; $('cut').hidden = !(live && canCut); $('sizerow').hidden = pick('brush') === 'off'; $('back').disabled = !E.undo.length; $('easel').classList.toggle('brush', !E.screen && pick('brush') !== 'off'); }
const solid = c => { const o = bild.copy(c), x = o.getContext('2d', { willReadFrequently: true }), g = x.getImageData(0, 0, o.width, o.height); for (let i = 3; i < g.data.length; i += 4) g.data[i] = 255; x.putImageData(g, 0, 0); return o; };
function start(c, finished) {
  E.base = solid(c); E.mask = finished && E.screen ? bild.full(c) : bild.maskOf(c); E.done = finished ? c : null; E.undo = []; pick('brush', 'off'); pick('kind', E.screen ? 'screen' : 'object'); $('auto').checked = E.look.auto; for (const k of ['light', 'contrast', 'color']) $(k).value = E.look[k]; $('drop').hidden = true; $('work').hidden = false; rows(); show();
}
async function take(file) {
  if (!file || !E || STAGE[E.p.kind]) return; $('wrong').textContent = ''; $('drop').hidden = true; $('work').hidden = false; busy('Bild wird geladen'); note(''); const e = E;
  try {
    const c = await bild.open(file), open = bild.clear(c); if (E !== e) return; if (Math.max(c.width, c.height) < 700) note('Das Bild ist recht klein und kann auf der Bühne unscharf wirken.');
    E.screen = open < .02 && bild.looksLikeScreen(c, file.name); E.look = { auto: !E.screen, light: 0, contrast: 0, color: 0 }; E.touched = true; E.noCut = E.framed = false; E.ownLight = false; E.ownFx = false; E.photo = open < .02; start(c, false);
    if (E.screen) note('Als Screenshot erkannt. Er schwebt auf der Bühne als Bildschirm, nichts wird verändert.'); else if (open >= .02) note('Das Bild ist schon freigestellt, das passt.'); else await cut();
  } catch (x) { if (E === e) { note(x.message); if (!E.base) { $('work').hidden = true; $('drop').hidden = false; $('wrong').textContent = x.message; } } } finally { if (E === e) { busy(); show(); } }
}
async function cut() {
  const e = E; push(); if (live && canCut) {
    busy('Wird freigestellt');
    try { const r = await worker.ask('/cutout', { method: 'POST', body: await bild.toBlob(E.base, 'image/jpeg', .94), type: 'image/jpeg', blob: true }), c = await bild.open(r); if (E !== e) return; if (bild.clear(c) < .01) throw Error('Cloudflare hat keinen klaren Gegenstand gefunden.'); E.mask = bild.maskFrom(c, E.base); E.touched = true; note('Freigestellt. Fehlt etwas oder ist etwas zu viel? Bessere es mit dem Pinsel nach.'); }
    catch (x) { if (E !== e) return; if (x.status === 401) relogin(); E.noCut = true; $('tol').value = 24; E.mask = bild.plainMask(E.base, 24); note(x.message + ' Ich habe stattdessen den einfarbigen Hintergrund entfernt.'); }
    finally { if (E === e) { busy(); rows(); show(); } } return;
  }
  E.mask = bild.plainMask(E.base, +$('tol').value); note('Ohne Worker entferne ich nur einfarbige Hintergründe. Tipp: Halt am iPhone in der Fotos-App das Gerät gedrückt, dann stellt es dir das Motiv frei.'); rows(); show();
}
function push() { E.undo.push(bild.copy(E.mask)); if (E.undo.length > 10) E.undo.shift(); rows(); }
let wait = 0, spot = null; const later = f => { cancelAnimationFrame(wait); wait = requestAnimationFrame(f); };
function show() {
  if (!E?.base) return; const v = $('view'), x = v.getContext('2d');
  if (!E.screen && pick('brush') !== 'off') { /* while brushing, what is gone shines through faintly */
    const s = E.small?.of === E.base ? E.small : E.small = { of: E.base, c: bild.scaled(E.base, 900) }, w = s.c.width, h = s.c.height; if (v.width !== w || v.height !== h) { v.width = w; v.height = h; } const t = bild.copy(s.c), y = t.getContext('2d'); y.globalCompositeOperation = 'destination-in'; y.drawImage(E.mask, 0, 0, w, h); x.clearRect(0, 0, w, h); x.globalAlpha = .2; x.drawImage(s.c, 0, 0); x.globalAlpha = 1; x.drawImage(t, 0, 0);
    if (spot) { x.lineWidth = 2; x.strokeStyle = pick('brush') === 'add' ? '#62E0A6' : '#FF8E8E'; x.beginPath(); x.arc(spot[0] * w, spot[1] * h, radius() * w, 0, 7); x.stroke(); } return;
  }
  const r = !E.touched && E.done ? E.done : bild.finish(E, 640); if (!r) { note('Es ist nichts mehr vom Bild übrig. Mach einen Schritt rückgängig.'); v.width = v.height = 1; return; }
  v.width = r.width; v.height = r.height; x.drawImage(r, 0, 0); mood(r);
}
function mood(r) { const m = bild.mood(r); E.mood = m; if (!E.ownLight) $('f-light').value = m.light; if (!E.ownFx) pick('effect', m.effect); }
const radius = () => +$('size').value / 900;
{ /* brush */
  const v = $('view'); let on = false, last = null; const at = e => { const b = v.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
  const dab = (a, b) => { const m = E.mask, x = m.getContext('2d'), R = radius() * m.width, n = Math.max(1, Math.ceil(Math.hypot((b[0] - a[0]) * m.width, (b[1] - a[1]) * m.height) / (R * .3))); x.globalCompositeOperation = pick('brush') === 'add' ? 'source-over' : 'destination-out'; for (let i = 1; i <= n; i++) { const X = (a[0] + (b[0] - a[0]) * i / n) * m.width, Y = (a[1] + (b[1] - a[1]) * i / n) * m.height, g = x.createRadialGradient(X, Y, R * .72, X, Y, R); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(X - R, Y - R, R * 2, R * 2); } x.globalCompositeOperation = 'source-over'; };
  const ready = () => E?.base && !E.screen && pick('brush') !== 'off';
  v.addEventListener('pointerdown', e => { if (!ready()) return; v.setPointerCapture(e.pointerId); push(); E.touched = true; on = true; last = at(e); dab(last, last); spot = last; later(show); });
  v.addEventListener('pointermove', e => { if (!ready()) return; spot = at(e); if (on) { dab(last, spot); last = spot; } later(show); });
  for (const n of ['pointerup', 'pointercancel']) v.addEventListener(n, () => on = false); v.addEventListener('pointerleave', () => { if (!on && spot) { spot = null; if (ready()) later(show); } });
}
$('file').onchange = e => take(e.target.files[0]); $('other').onclick = () => $('file').click(); $('cut').onclick = cut;
for (const n of ['dragover', 'dragleave', 'drop']) $('edit').addEventListener(n, e => { e.preventDefault(); $('drop').classList.toggle('over', n === 'dragover'); if (n === 'drop') take(e.dataTransfer.files[0]); });
$('edit').addEventListener('paste', e => { const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); take(f); } });
$('back').onclick = () => { if (E.undo.length) { E.mask = E.undo.pop(); rows(); show(); } };
$('tol').onpointerdown = $('tol').onkeydown = () => { if (!E.tolling) { push(); E.tolling = true; } }; $('tol').onchange = () => E.tolling = false; $('tol').oninput = () => later(() => { E.touched = true; E.mask = bild.plainMask(E.base, +$('tol').value); show(); });
all('input[name=kind]').forEach(r => r.onchange = async () => { E.screen = pick('kind') === 'screen'; E.framed = false; E.touched = true; E.look.auto = !E.screen; $('auto').checked = E.look.auto; note(''); if (E.screen) E.mask = bild.full(E.base); rows(); show(); if (!E.screen && E.photo) await cut(); });
all('input[name=brush]').forEach(r => r.onchange = () => { rows(); show(); }); $('size').oninput = () => { spot = [.5, .5]; later(show); };
for (const k of ['light', 'contrast', 'color']) $(k).oninput = () => { E.look[k] = +$(k).value; E.touched = true; later(show); }; $('auto').onchange = () => { E.look.auto = $('auto').checked; E.touched = true; show(); };
all('input[name=nova]').forEach(r => r.onchange = rows); all('input[name=effect]').forEach(r => r.onchange = () => E.ownFx = true); $('f-light').oninput = () => E.ownLight = true; $('autolight').onclick = () => { E.ownLight = false; if (E.mood) $('f-light').value = E.mood.light; };
for (const k of F) $('f-' + k).addEventListener('input', () => { count(); $('wrong').textContent = ''; }); for (const b of all('[data-close]')) b.onclick = () => b.closest('dialog').close(); $('edit').onclose = () => { quiet(); E = null; spot = null; };
$('prompt').onclick = async () => { try { await navigator.clipboard.writeText(PROMPT); $('prompt').textContent = 'Kopiert'; } catch { const t = el('textarea', { value: PROMPT, rows: 8, readOnly: true }); $('prompt').after(t); t.select(); } setTimeout(() => $('prompt').textContent = 'Text für Cameron kopieren', 2500); };

/* fields and picture → a project for the list */
async function build() {
  const f = Object.fromEntries(F.map(k => [k, $('f-' + k).value.replace(/\s+/g, ' ').trim()])), stop = (t, k) => { $('wrong').textContent = t; if (k) $('f-' + k).focus(); return null; }; $('wrong').textContent = '';
  if (!f.title) return stop('Es fehlt noch der Titel.', 'title'); if (!f.line) return stop('Es fehlt noch die Beschreibung.', 'line');
  if (f.link && !/^https:\/\/[^\s"<>]+$/.test(f.link)) return stop('Der Link muss mit https:// beginnen.', 'link');
  const own = STAGE[E.p.kind], p = { id: E.p.id || `${slug(f.title)}-${rand()}`, title: f.title, line: f.line }, nova = pick('nova'); if (nova && f.say) p.say = f.say; if (f.link) { p.link = f.link; if (f.linkText && f.linkText !== 'See the project') p.linkText = f.linkText; }
  p.kind = E.p.kind; let blob = null;
  if (!own) {
    if (!E.base) return stop('Es fehlt noch ein Bild.'); p.image = E.p.image; p.alt = f.alt || f.title; for (const k of ['height', 'lift']) if (E.p[k] != null) p[k] = E.p[k];
    if (E.touched || E.fresh) {
      const r = bild.finish(E, 1290); if (!r) return stop('Vom Bild ist nichts mehr übrig.'); blob = await bild.toBlob(r); if (blob.type !== 'image/webp' && live && canCut) blob = await worker.ask('/webp', { method: 'POST', body: blob, type: 'image/png', blob: true }).catch(() => blob);
      p.image = `assets/projects/${slug(f.title)}-${rand()}.${blob.type === 'image/webp' ? 'webp' : 'png'}`; delete p.lift; Object.assign(p, bild.fit(r, E.screen));
    }
    p.light = $('f-light').value; p.aura = E.p.aura && p.light === E.p.light ? E.p.aura : bild.tint(p.light); p.effect = E.screen ? 'screen' : pick('effect');
  } else { if (f.alt) p.alt = f.alt; for (const k of ['light', 'aura', 'effect']) if (E.p[k]) p[k] = E.p[k]; }
  if (nova) p.nova = nova; let tone = null;
  if (nova && spoken()) {
    if (E.speaking) return stop('Novas Stimme wird gerade noch erzeugt.'); if (E.voice?.text !== spoken()) { $('voice').focus(); return stop(E.voice ? 'Der gesprochene Text hat sich geändert. Erzeuge die Stimme noch einmal.' : 'Novas Stimme fehlt noch. Drück „Stimme erzeugen“ oder leere das Feld.'); }
    const v = E.voice; p.speech = v.blob || !E.p.speech ? stimme.sentences(v.text) : E.p.speech; if (v.blob) { v.path ||= `assets/voice/${slug(f.title)}-${rand()}.${v.type}`; tone = v.blob; } p.voice = v.path; p.cues = v.cues;
  }
  return { p, blob, tone };
}
/* same order of fields as before, so an untouched project counts as unchanged */
const like = (p, old) => { const o = {}; for (const k of Object.keys(old || {})) if (k in p) o[k] = p[k]; return Object.assign(o, p); };
$('form').onsubmit = async e => {
  e.preventDefault(); const at = E; $('take').disabled = true; try {
    const r = await build(); if (!r || E !== at) return; const { i, fresh } = E, old = cur.projects[i]; if (r.blob) keep(r.p.image, r.blob); if (r.tone) keep(r.p.voice, r.tone); if (fresh) cur.archive.unshift({ ...old, archived: today() }); cur.projects[i] = fresh ? r.p : like(r.p, online.projects.find(o => o.id === r.p.id) || old);
    $('edit').close(); save(); news(fresh ? `„${r.p.title}“ ersetzt „${old.title}“ auf Platz ${i + 1}. Schau es dir im Probeflug an, bevor du es veröffentlichst.` : `„${r.p.title}“ ist geändert.`, '', act('Probeflug', () => fly(cur.projects, i)));
  } catch (x) { $('wrong').textContent = x.message; } finally { $('take').disabled = false; }
};
$('tryone').onclick = async () => { try { const r = await build(); if (!r) return; if (r.blob) urls.set(r.p.image, URL.createObjectURL(r.blob)); if (r.tone) urls.set(r.p.voice, URL.createObjectURL(r.tone)); quiet(); fly(cur.projects.map((p, k) => k === E.i ? r.p : p), E.i); } catch (x) { $('wrong').textContent = x.message; } };

/* ---------- online ---------- */
function relogin() { live = false; worker.logout(); draw(); $('loginwrong').textContent = 'Bitte melde dich neu an. Deine Änderungen sind noch da.'; if (!$('login').open) $('login').showModal(); }
$('link').onclick = () => { if (live) { live = false; worker.logout(); draw(); news('Du bist abgemeldet.'); } else { $('loginwrong').textContent = ''; $('url').value = worker.url.replace(/^https:\/\//, ''); $('login').showModal(); } };
$('loginform').onsubmit = async e => { e.preventDefault(); $('loginwrong').textContent = 'Einen Moment …'; try { await worker.login($('url').value.trim(), $('password').value); $('password').value = ''; await load(); $('login').close(); } catch (x) { $('loginwrong').textContent = x.message; } };
$('go').onclick = async () => {
  if (!live) { const text = o => new Blob([J(o, null, 2) + '\n'], { type: 'application/json' }), b = await zip([['data/projects.json', text(cur.projects)], ['data/archive.json', text(cur.archive)], ...used()]); const a = el('a', { href: URL.createObjectURL(b), download: 'projekte-aenderungen.zip' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return news('Die ZIP enthält nur, was sich geändert hat. Entpack sie und lade die Ordner data und assets über die vorhandenen auf deiner Webseite.', 'good'); }
  const lines = cur.projects.flatMap((p, i) => { const o = online.projects[i]; return J(p) === J(o) ? [] : [p.id === o.id ? `Platz ${i + 1}: ${p.title} geändert` : `Platz ${i + 1}: ${o.title} → ${p.title}`]; }); if (!lines.length) lines.push('Archiv geändert');
  if (!await ask('Jetzt veröffentlichen?', 'Veröffentlichen', el('ul', {}, ...lines.map(t => el('li', { textContent: t }))), el('p', { textContent: 'Danach sehen es alle Besucher.' }))) return;
  $('go').disabled = true; news('Wird auf GitHub gespeichert …');
  try {
    const pictures = await Promise.all(used().map(async ([path, blob]) => ({ path, data: await base64(blob) }))), r = await worker.ask('/publish', { method: 'POST', body: J({ projects: cur.projects, archive: cur.archive, pictures, base: online.base, note: lines.join(', ') }) });
    online = { ...online, projects: r.projects, archive: r.archive, base: r.base }; cur = clone({ projects: r.projects, archive: r.archive }); files = new Map(); save(); arrive(J(r.projects));
  } catch (x) { if (x.status === 401) relogin(); news(x.message, 'bad'); draw(); }
};
/* the contact window of the website: straight to him, or through the visitor's own mail program */
function post() {
  $('post').hidden = !live; if (!live) return; const on = !!online.contact, right = online.contact === worker.url; $('postgo').hidden = !online.mail && !on; $('postgo').textContent = on && right ? 'Wieder ausschalten' : 'Einschalten';
  $('postp').textContent = on && right && online.mail ? 'Nachrichten von „Start a conversation“ kommen direkt in dein Postfach.' : online.mail ? 'Im Worker ist alles bereit. Schalte es ein, dann kommen Nachrichten von der Webseite direkt in dein Postfach.' : 'Im Moment öffnet sich beim Besucher das eigene Mailprogramm. Direkt in dein Postfach geht es, sobald im Worker EMAIL, MAIL_TO und MAIL_FROM eingerichtet sind (Anleitung, Teil 5).';
}
$('postgo').onclick = async () => {
  const on = !(online.contact === worker.url); $('postgo').disabled = true;
  try { const r = await worker.ask('/publish', { method: 'POST', body: J({ projects: online.projects, archive: online.archive, base: online.base, contact: on, note: on ? 'Kontaktfenster eingeschaltet' : 'Kontaktfenster ausgeschaltet' }) }); const same = !dirty(); online = { ...online, projects: r.projects, archive: r.archive, base: r.base, contact: on ? worker.url : '' }; if (same) cur = clone({ projects: r.projects, archive: r.archive }); save(); news(on ? 'Eingeschaltet. In ein bis zwei Minuten kommen Nachrichten direkt bei dir an. Schick dir am besten selbst eine zum Testen.' : 'Ausgeschaltet. In ein bis zwei Minuten öffnet sich beim Besucher wieder das Mailprogramm.', 'good'); }
  catch (x) { if (x.status === 401) relogin(); news(x.message, 'bad'); } finally { $('postgo').disabled = false; }
};
/* GitHub needs a moment to build the page; look until the new list is really there */
async function arrive(want) {
  news('Gespeichert. GitHub baut die Webseite neu, das dauert meist ein bis zwei Minuten …');
  for (let i = 0; i < 72; i++) { await new Promise(r => setTimeout(r, i < 3 ? 2500 : 5000)); try { if (J(await (await fetch(`../data/projects.json?${Date.now()}`, { cache: 'no-store' })).json()) === want) return news('Fertig, deine Änderungen sind online.', 'good', act('Webseite öffnen', () => window.open('../', '_blank', 'noopener'))); } catch { /* keep looking */ } }
  news('Gespeichert ist es, aber die Webseite zeigt noch den alten Stand. Schau auf GitHub unter „Actions“, ob dort etwas hängt.', 'bad');
}
async function load() {
  live = false; if (worker.url && worker.token) try { const s = await worker.ask('/state'); online = { projects: s.projects, archive: s.archive, base: s.base, mail: s.mail, contact: s.contact }; canCut = s.cutout; live = true; } catch (x) { if (x.status === 401) worker.logout(); else throw x; }
  if (!live) { const get = async (f, or) => { const r = await fetch(`../data/${f}.json`, { cache: 'no-store' }); if (!r.ok) { if (or) return or; throw Error('Die Projektliste der Webseite fehlt (data/projects.json).'); } return r.json(); }; online = { projects: await get('projects'), archive: await get('archive', []), base: '' }; }
  const d = await draft.get(); cur = clone({ projects: online.projects, archive: online.archive }); news(live && !canCut ? 'Verbunden. Das automatische Freistellen geht noch nicht, im Worker fehlt das Binding IMAGES.' : '');
  if (d?.cur?.projects?.length === 6 && J(d.cur) !== J(cur)) { cur = d.cur; files = new Map(); for (const [path, blob] of d.files || []) keep(path, blob); const other = live && d.base && d.base !== online.base; news(other ? 'Dein Entwurf ist noch da, aber online hat sich seitdem etwas geändert. Wenn du ihn veröffentlichst, ersetzt er den Online-Stand.' : `Dein Entwurf vom ${new Date(d.at).toLocaleString('de', { dateStyle: 'short', timeStyle: 'short' })} ist noch da.`, other ? 'bad' : '', act('Entwurf verwerfen', () => { cur = clone({ projects: online.projects, archive: online.archive }); files = new Map(); save(); news(''); })); }
  draw();
}
try { await load(); } catch (x) { news(x.message, 'bad'); try { worker.logout(); await load(); news(x.message, 'bad'); } catch { /* shown above */ } }
if (online && !live && !sessionStorage.getItem('flug-seen')) { try { sessionStorage.setItem('flug-seen', '1'); } catch { /* private window */ } $('url').value = worker.url.replace(/^https:\/\//, ''); $('login').showModal(); }
