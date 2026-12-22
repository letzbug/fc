/* The six projects. The admin page can hand over a draft for a test flight: ?preview&at=2 inside its own window. */
const ask = new URLSearchParams(location.search);
let draft = null;
try { if (ask.has('preview') && parent !== window) draft = parent.flightDraft; } catch { /* another site may not do that */ }
export const projects = draft || await (await fetch('data/projects.json', { cache: 'no-cache' })).json();
export const startAt = draft ? Math.max(0, Math.min(5, ask.get('at') | 0)) : null;
