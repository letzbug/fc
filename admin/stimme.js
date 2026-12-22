/* Novas Stimme für neue Projekte. Das Sprachmodell (Kokoro, Stimme "Heart", freie Lizenz Apache 2.0) läuft in diesem
   Browser: Beim ersten Mal lädt er rund 90 MB, danach liegt es im Zwischenspeicher. Es braucht keinen Schlüssel und kostet nichts. */
const LIB = 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js', MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX', RATE = 24000;
const CODE = `let tts;onmessage=async({data:{id,list}})=>{try{const{KokoroTTS}=await import('${LIB}');
tts||=KokoroTTS.from_pretrained('${MODEL}',{dtype:'q8',device:'wasm',progress_callback:p=>{if(p.status==='progress'&&p.total>1e6)postMessage({id,load:p.loaded/p.total})}});
const t=await tts;for(let i=0;i<list.length;i++){postMessage({id,at:i});const a=(await t.generate(list[i],{voice:'af_heart',speed:.97})).audio;postMessage({id,i,audio:a},[a.buffer])}postMessage({id,done:true})}
catch(e){tts=null;postMessage({id,error:String(e&&e.message||e)})}}`;
let helper = null, turn = 0;

/* a text becomes sentences, very short ones stay with their neighbour; "liesen. lets" is not an end */
export function sentences(text) {
  const raw = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…]["'’”)]*)\s+(?=["'“‘(]?[A-ZÀ-Þ0-9])/), out = [];
  for (const s of raw.filter(Boolean)) if (out.length && s.length < 15) out[out.length - 1] += ' ' + s; else out.push(s); return out;
}
const trim = a => { let i = 0, k = a.length - 1; while (i < k && Math.abs(a[i]) < .008) i++; while (k > i && Math.abs(a[k]) < .008) k--; return a.subarray(Math.max(0, i - 960), Math.min(a.length, k + 1920)); };
/* as loud as the other recordings on the page, and never clipped */
function level(a) { let s = 0, n = 0; for (let i = 0; i + 480 <= a.length; i += 480) { let e = 0; for (let k = i; k < i + 480; k++) e += a[k] * a[k]; if (e / 480 > .0001) { s += e / 480; n++; } } const g = Math.min(8, .142 / Math.sqrt(s / Math.max(1, n) || 1)); for (let i = 0; i < a.length; i++) { const v = a[i] * g, m = Math.abs(v); a[i] = m < .6 ? v : Math.sign(v) * (.6 + .3 * Math.tanh((m - .6) / .3)); } return a; }
function wav(a) { const d = new DataView(new ArrayBuffer(44 + a.length * 2)), t = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))); t(0, 'RIFF'); d.setUint32(4, 36 + a.length * 2, true); t(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, RATE, true); d.setUint32(28, RATE * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); t(36, 'data'); d.setUint32(40, a.length * 2, true); for (let i = 0; i < a.length; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, a[i])) * 32767, true); return new Blob([d.buffer], { type: 'audio/wav' }); }

/* tell: what is happening right now, for the note below the field */
export function speak(list, tell) {
  helper ||= new Worker(URL.createObjectURL(new Blob([CODE], { type: 'text/javascript' })), { type: 'module' }); const id = ++turn, parts = [];
  return new Promise((ok, no) => {
    const fail = m => { helper?.terminate(); helper = null; no(Error(/fetch|import|network|load/i.test(m) ? 'Das Sprachmodell ließ sich nicht laden. Prüf die Internetverbindung und versuch es noch einmal.' : 'Die Stimme ließ sich nicht erzeugen: ' + m)); };
    helper.onerror = e => fail(e.message || 'load'); helper.onmessage = ({ data: m }) => {
      if (m.id !== id) return; if (m.error) return fail(m.error); if (m.load != null) tell(`Sprachmodell wird geladen, nur beim ersten Mal: ${Math.round(m.load * 100)} %`); if (m.at != null) tell(`Nova spricht Satz ${m.at + 1} von ${list.length} ein`); if (m.audio) parts[m.i] = trim(m.audio);
      if (m.done) { const gap = RATE * .34, all = new Float32Array(Math.round(RATE * .12 + parts.reduce((s, p) => s + p.length + gap, 0))), cues = []; let o = Math.round(RATE * .12); for (const p of parts) { cues.push(+(o / RATE).toFixed(2)); all.set(p, o); o += Math.round(p.length + gap); } ok({ blob: wav(level(all)), cues, type: 'wav' }); }
    }; tell('Sprachmodell wird vorbereitet'); helper.postMessage({ id, list });
  });
}
/* an own recording: the sentences are spread over it by their length */
export async function recording(file, list) {
  if (file.size > 4.5e6) throw Error('Die Aufnahme ist zu groß. Höchstens 4,5 MB, am besten als MP3 oder M4A.');
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer()), at = (a, z) => String.fromCharCode(...head.subarray(a, z)), type = at(0, 4) === 'RIFF' ? 'wav' : at(4, 8) === 'ftyp' ? 'm4a' : at(0, 3) === 'ID3' || (head[0] === 255 && (head[1] & 224) === 224) ? 'mp3' : ''; if (!type) throw Error('Diese Datei kenne ich nicht. Nimm MP3, M4A oder WAV.');
  const c = new (window.AudioContext || window.webkitAudioContext)(); let b; try { b = await c.decodeAudioData(await file.arrayBuffer()); } catch { throw Error('Die Aufnahme lässt sich nicht abspielen.'); } finally { c.close(); } if (b.duration > 40) throw Error('Die Aufnahme ist länger als 40 Sekunden. Kürzer wirkt besser.');
  const all = list.reduce((s, t) => s + t.length + 6, 0), cues = []; let n = 0; for (const t of list) { cues.push(+(n / all * b.duration).toFixed(2)); n += t.length + 6; } return { blob: file, cues, type };
}
