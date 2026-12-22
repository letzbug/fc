/* Drafts on this device, the way to the Worker, and a ZIP for uploading by hand. */
const open = () => new Promise((ok, no) => { const r = indexedDB.open('flug-admin', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, f) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction('s', mode), q = f(t.objectStore('s')); t.oncomplete = () => { ok(q.result); db.close(); }; t.onerror = () => { no(t.error); db.close(); }; }); };
export const draft = { get: () => run('readonly', s => s.get('draft')).catch(() => null), set: v => run('readwrite', s => s.put(v, 'draft')).catch(() => {}), drop: () => run('readwrite', s => s.delete('draft')).catch(() => {}) };

const get = (box, k) => { try { return box.getItem(k); } catch { return null; } }, put = (box, k, v) => { try { v == null ? box.removeItem(k) : box.setItem(k, v); } catch { /* private window */ } };
export const worker = {
  url: get(localStorage, 'flug-worker') || '', token: get(sessionStorage, 'flug-token'),
  async ask(path, { method = 'GET', body, type = 'application/json', blob } = {}) {
    let r; try { r = await fetch(this.url + path, { method, body, headers: { ...(this.token && { authorization: 'Bearer ' + this.token }), ...(body && { 'content-type': type }) } }); }
    catch { throw Object.assign(Error('Der Worker ist nicht erreichbar. Prüf die Adresse und ob diese Webseite bei SITE_ORIGIN eingetragen ist.'), { status: 0 }); }
    if (r.ok) return blob ? r.blob() : r.json(); const e = await r.json().catch(() => ({})); throw Object.assign(Error(e.error || `Der Worker meldet Fehler ${r.status}.`), { status: r.status });
  },
  async login(url, password) {
    let u; try { u = new URL(/^https?:/.test(url) ? url : 'https://' + url); } catch { throw Error('Das ist keine gültige Adresse.'); }
    if (u.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) throw Error('Die Adresse muss mit https:// beginnen.');
    this.url = u.origin; this.token = null; const r = await this.ask('/login', { method: 'POST', body: JSON.stringify({ password }) }); this.token = r.token; put(localStorage, 'flug-worker', this.url); put(sessionStorage, 'flug-token', r.token);
  },
  logout() { this.token = null; put(sessionStorage, 'flug-token', null); }
};
export const base64 = async blob => { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };

const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; }), crc = b => { let c = ~0; for (const v of b) c = T[(c ^ v) & 255] ^ c >>> 8; return ~c >>> 0; };
export async function zip(files) {
  const parts = [], dir = [], enc = new TextEncoder(); let at = 0;
  for (const [name, blob] of files) {
    const n = enc.encode(name), b = new Uint8Array(await blob.arrayBuffer()), c = crc(b), head = (sig, more) => { const v = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)); let o = 0; const u4 = x => { v.setUint32(o, x, true); o += 4; }, u2 = x => { v.setUint16(o, x, true); o += 2; }; u4(sig); if (more) u2(20); u2(20); u2(0x0800); u2(0); u2(0); u2(0x5a21); u4(c); u4(b.length); u4(b.length); u2(n.length); u2(0); if (more) { u2(0); u2(0); u2(0); u4(0); u4(at); } return new Uint8Array(v.buffer); };
    const h = head(0x04034b50); dir.push(head(0x02014b50, true), n); parts.push(h, n, b); at += h.length + n.length + b.length;
  }
  const size = dir.reduce((s, d) => s + d.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, e.buffer], { type: 'application/zip' });
}
