import { clamp } from '../sim/world';
import type { DriveInput } from '../sim/van';

export interface Actions { pick(): void; reset(): void; nextLoad(): void; confirm(): void; pause(): void; mute(): void }

const KEYS: Record<string, 'l' | 'r' | 'g' | 'b'> = {
  KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', KeyW: 'g', ArrowUp: 'g', KeyS: 'b', ArrowDown: 'b', Space: 'b',
};
const $ = (id: string) => document.getElementById(id)!;

/** Tastatur und Touch laufen gleichzeitig, das zuletzt benutzte Gerät bestimmt die Anzeige. */
export class Input {
  enabled = false;
  touchMode = false;
  private down = new Set<string>();
  private stick = 0;
  private stickId = -1;
  private origin = { x: 0, y: 0 };
  private pedals = new Map<number, 'g' | 'b'>();

  constructor(act: Actions) {
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape' && !e.repeat) { act.pause(); return; }
      if (e.code === 'KeyM' && !e.repeat) { act.mute(); return; }
      if (!this.enabled) return;
      if (KEYS[e.code]) { this.down.add(e.code); this.setTouch(false); e.preventDefault(); return; }
      if (e.repeat) return;
      if (e.code === 'KeyE') act.pick();
      else if (e.code === 'KeyF') act.confirm();
      else if (e.code === 'KeyR') act.reset();
      else if (e.code === 'KeyL') act.nextLoad();
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); });
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.setTouch(true); }, true);
    // iOS: kein Zoomen, kein Textmenü, kein Gummiband
    for (const t of ['gesturestart', 'contextmenu', 'dblclick', 'selectstart']) document.addEventListener(t, e => e.preventDefault());
    document.addEventListener('touchmove', e => { if (!(e.target as Element).closest?.('.card')) e.preventDefault(); }, { passive: false });
    this.bindStick(); this.bindPedals();
    this.setTouch(matchMedia('(pointer: coarse)').matches);
  }

  private setTouch(on: boolean) {
    if (on === this.touchMode && !$('touch').hidden === on) return;
    this.touchMode = on;
    $('touch').hidden = !on;
    document.body.classList.toggle('touch', on);
    const keys = $('keys'); keys.hidden = on;
    if (!on) this.release(true);
  }

  release(touchOnly = false) {
    if (!touchOnly) this.down.clear();
    this.endStick(); this.pedals.clear(); this.showPedals();
  }

  private bindStick() {
    const el = $('stick'), R = 62;
    const move = (e: PointerEvent) => {
      let dx = e.clientX - this.origin.x, dy = e.clientY - this.origin.y;
      const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
      el.style.setProperty('--dx', `${dx}px`); el.style.setProperty('--dy', `${dy}px`);
      const raw = clamp((e.clientX - this.origin.x) / R, -1, 1), a = Math.abs(raw);
      // kleine tote Zone, in der Mitte feinfühliger
      this.stick = a < 0.06 ? 0 : Math.sign(raw) * Math.pow((a - 0.06) / 0.94, 1.35);
    };
    el.addEventListener('pointerdown', e => {
      if (this.stickId !== -1) return;
      e.preventDefault(); this.stickId = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetische Events */ }
      const b = el.getBoundingClientRect();
      this.origin = { x: Math.max(e.clientX, 84), y: Math.min(e.clientY, innerHeight - 84) };
      el.style.setProperty('--x', `${this.origin.x - b.left}px`); el.style.setProperty('--y', `${this.origin.y - b.top}px`);
      move(e);
    });
    el.addEventListener('pointermove', e => { if (e.pointerId === this.stickId) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(t, e => { if (e.pointerId === this.stickId) this.endStick(); });
  }
  private endStick() {
    this.stickId = -1; this.stick = 0;
    for (const p of ['--x', '--y', '--dx', '--dy']) $('stick').style.removeProperty(p);
  }

  private bindPedals() {
    // Daumen darf zwischen Gas und Bremse rutschen, ohne abzusetzen
    const at = (e: PointerEvent): 'g' | 'b' => {
      const g = $('t-gas').getBoundingClientRect(), b = $('t-brake').getBoundingClientRect();
      return Math.abs(e.clientX - (g.left + g.right) / 2) < Math.abs(e.clientX - (b.left + b.right) / 2) ? 'g' : 'b';
    };
    for (const id of ['t-gas', 't-brake']) {
      const el = $(id);
      el.addEventListener('pointerdown', e => {
        e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* synthetische Events */ }
        this.pedals.set(e.pointerId, at(e)); this.showPedals();
      });
      el.addEventListener('pointermove', e => { if (this.pedals.has(e.pointerId)) { this.pedals.set(e.pointerId, at(e)); this.showPedals(); } });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(t, e => { this.pedals.delete(e.pointerId); this.showPedals(); });
    }
  }
  private showPedals() {
    const p = [...this.pedals.values()];
    $('t-gas').classList.toggle('on', p.includes('g')); $('t-brake').classList.toggle('on', p.includes('b'));
  }

  read(): DriveInput {
    if (!this.enabled) return { steer: 0, throttle: 0, brake: 0, analog: false };
    const k = { l: 0, r: 0, g: 0, b: 0 };
    for (const c of this.down) k[KEYS[c]] = 1;
    for (const p of this.pedals.values()) k[p] = 1;
    const analog = this.stickId !== -1;
    return { steer: analog ? this.stick : k.r - k.l, throttle: k.b ? 0 : k.g, brake: k.b, analog };
  }
}
