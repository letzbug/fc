/* The autopilot. One turn of the wheel, one key or one swipe is enough: the flight glides on to the next stop by itself.
   Turning on makes it faster, turning back brings it back. "at" is the place in the flight, "to" the stop it is heading for. */
import { clamp } from './path.js';
const CRUISE = .095, GAIN = .24, BRAKE = .17;

export class Pilot {
  constructor(end, stops, calm) {
    this.end = end; this.stops = stops; this.calm = calm; this.on = true; this.hold = false;
    this.to = null; this.v = 0; this.boost = 1; this.cap = CRUISE; this.free = 0; this.sum = 0; this.last = -1e4; this.touching = this.armed = false; this.still = 0; this.start = 0;
    this.at = scrollY / this.max() * end; this.seen = scrollY;
    addEventListener('wheel', e => this.wheel(e), { passive: false });
    addEventListener('keydown', e => this.key(e));
    addEventListener('touchstart', () => { this.touching = true; this.armed = false; this.to = null; this.v = 0; this.start = this.at; }, { passive: true });
    for (const n of ['touchend', 'touchcancel']) addEventListener(n, e => { if (!e.touches.length) { this.touching = false; this.armed = true; this.still = 0; } }, { passive: true });
  }
  max() { return Math.max(1, document.documentElement.scrollHeight - innerHeight); }
  next(from, dir) { const S = this.stops(); return dir > 0 ? S.find(s => s > from + .004) : S.findLast(s => s < from - .004); }
  put() { scrollTo(0, this.at / this.end * this.max()); this.seen = scrollY; }

  /* speed: how fast at most, in flight units per second */
  fly(to, speed = CRUISE) {
    if (to == null) return; this.armed = false; this.boost = 1; this.cap = speed;
    if (this.calm) { this.at = to; this.to = null; this.free = performance.now() + 500; return this.put(); }
    const dir = Math.sign(to - this.at); this.to = to; if (this.v * dir < .03) this.v = dir * .03;
  }
  /* menu and rail: long ways are flown faster */
  tour(to) { this.fly(to, Math.max(CRUISE, Math.abs(to - this.at) / 5.5)); }

  wheel(e) {
    if (this.hold) { const d = e.target.closest?.('dialog'); if (!d || d.scrollHeight <= d.clientHeight) e.preventDefault(); return; }
    if (!this.on || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault();
    const now = performance.now(), px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1); if (!px) return;
    const fresh = now - this.last > 170 || px * this.sum < 0; if (fresh) this.sum = 0; this.last = now;
    if (now < this.free) { this.sum = 0; return; }
    if (this.to == null && Math.abs(px) < 4) return; /* the last breath of a touchpad */
    this.sum += px; const dir = Math.sign(px), push = Math.abs(this.sum);
    if (this.to != null) { if ((this.to - this.at) * dir > 0) this.boost = Math.min(2.4, this.boost + Math.abs(px) / 100 * .15); else if (push > 60) { this.sum = 0; this.fly(this.next(this.at, dir)); } return; }
    /* the end of the turn that brought us here does not start the next leg, a new one does */
    if (fresh) this.tail = false;
    if (push >= (this.tail ? 260 : 8)) { this.sum = 0; this.tail = false; this.fly(this.next(this.at, dir)); }
  }
  key(e) {
    if (this.hold) { if (['PageDown', 'PageUp', 'Home', 'End', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key) && !e.target.closest?.('input,textarea,button,a')) e.preventDefault(); return; }
    if (!this.on || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea')) return;
    if (e.key === ' ' && e.target.closest?.('a,button')) return;
    const dir = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, ' ': e.shiftKey ? -1 : 1 }[e.key];
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); return this.tour(e.key === 'Home' ? 0 : this.end); }
    if (!dir) return; e.preventDefault(); if (e.repeat) return;
    const ahead = this.to != null && (this.to - this.at) * dir > 0; this.fly(this.next(ahead ? this.to : this.at, dir) ?? this.to, ahead ? CRUISE * 1.7 : CRUISE);
  }

  /* once per picture; returns the place */
  step(dt) {
    const y = scrollY;
    if (Math.abs(y - this.seen) > 2) { /* a finger or the scroll bar */ this.v = 0; this.to = null; this.at = clamp(y / this.max()) * this.end; this.seen = y; this.still = 0; } else this.still += dt;
    if (this.armed && !this.touching && this.still > .11) {
      this.armed = false; const d = this.at - this.start, dir = Math.sign(d);
      if (Math.abs(d) > .003) { const S = this.stops(), over = dir > 0 ? S.findLast(s => s > this.start + .004 && s <= this.at) : S.find(s => s < this.start - .004 && s >= this.at); this.fly(over != null && Math.abs(this.at - over) < .07 ? over : this.next(this.at, dir)); }
    }
    if (this.to != null) {
      const left = this.to - this.at, dir = Math.sign(left), top = this.cap * this.boost, m = top / CRUISE, want = dir * Math.min(top, Math.sqrt(2 * BRAKE * m * Math.abs(left)) + .003);
      this.v += clamp(want - this.v, -GAIN * m * dt * (this.v * dir > Math.abs(want) ? 4 : 1), GAIN * m * dt * (this.v * dir < -.001 || this.v * dir > Math.abs(want) ? 4 : 1)); this.at += this.v * dt;
      if ((this.to - this.at) * dir <= .0002) { this.at = this.to; this.to = null; this.v = 0; this.boost = 1; this.sum = 0; const now = performance.now(), busy = now - this.last < 650; this.free = now + (busy ? 1000 : 300); this.tail = now - this.last < 170; }
      this.put();
    }
    return this.at;
  }
}
