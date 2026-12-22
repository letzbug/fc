/* "Start a conversation": opens from everywhere. If data/site.json names a Worker, the message is sent directly.
   Without one the visitor's own mail program opens, and the address can be copied in any case. */
const MAIL = 'info@frankandcameron.com', $ = id => document.getElementById(id), box = $('talk'), form = $('talkform');
const site = fetch('data/site.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
let to = '', opened = 0, before = null;
const say = (t, bad) => { $('talknote').textContent = t; $('talknote').className = bad ? 'bad' : ''; };
site.then(s => { to = /^(https:\/\/|http:\/\/127\.0\.0\.1:)[^\s"<>]+$/.test(s.contact || '') ? s.contact.replace(/\/+$/, '') : ''; form.classList.toggle('direct', !!to); $('talksend').textContent = to ? 'Send' : 'Open my mail app'; $('mail').required = !!to; });

export function talk(e) { e?.preventDefault(); if (box.open) return; before = document.activeElement; say(''); box.classList.remove('done'); opened = Date.now(); box.showModal(); $('idea').focus(); dispatchEvent(new Event('talk')); }
for (const b of document.querySelectorAll('[data-talk]')) b.addEventListener('click', talk);
$('talkclose').onclick = () => box.close(); box.addEventListener('click', e => { if (e.target === box && !$('idea').value.trim()) box.close(); });
box.addEventListener('close', () => { dispatchEvent(new Event('talkover')); before?.focus?.({ preventScroll: true }); });

const copy = async (text, b) => { const was = b.textContent; try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { const r = document.createRange(); r.selectNodeContents($('address')); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = 'Selected, now copy it'; } setTimeout(() => b.textContent = was, 2600); };
$('copy').onclick = () => copy(MAIL, $('copy'));

form.onsubmit = async e => {
  e.preventDefault(); const text = $('idea').value.trim(), mail = $('mail').value.trim(), name = $('name').value.trim();
  if (text.length < 5) { say('Please write a few words about it first.', true); return $('idea').focus(); }
  if (!to) { location.href = `mailto:${MAIL}?subject=${encodeURIComponent('Something unusual in mind')}&body=${encodeURIComponent(text)}`; return say('Your mail app should open now. If nothing happens, copy the address below and write to us directly.'); }
  if (!/^\S+@\S+\.\S{2,}$/.test(mail)) { say('We need your email address to answer you.', true); return $('mail').focus(); }
  $('talksend').disabled = true; say('Sending …');
  try {
    const r = await fetch(to + '/message', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, mail, name, web: $('web').value, took: Date.now() - opened }) });
    if (!r.ok) throw Error((await r.json().catch(() => ({}))).error || r.status); form.reset(); box.classList.add('done'); say(''); $('talkdone').focus();
  } catch (x) { console.warn(x); say(`That did not go through. Your text is still here. Please try again, or write to ${MAIL}.`, true); } finally { $('talksend').disabled = false; }
};
