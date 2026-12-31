import * as THREE from 'three';
import type { Package } from '../sim/packages';
import type { Delivery } from '../sim/delivery';
import { packageIcon, stars } from './icons';

const $ = (id: string) => document.getElementById(id)!;
export class Hud {
  private cards = new Map<number, HTMLElement>();
  private arrows = new Map<number, HTMLElement>();
  private last = -1;
  private v = new THREE.Vector3();

  setCargo(list: Package[]) {
    const box = $('cargo');
    box.replaceChildren(); this.cards.clear();
    $('arrows').replaceChildren(); this.arrows.clear();
    box.classList.toggle('many', list.length > 6); box.style.setProperty('--n', String(list.length));
    for (const p of list) {
      const d = document.createElement('div');
      d.className = 'pkg'; d.title = p.spec.label;
      d.innerHTML = `${packageIcon(p.spec.kind)}<i></i>${p.fuse !== null ? '<em></em>' : ''}`;
      box.append(d); this.cards.set(p.id, d);
    }
  }
  bonk(id: number) {
    const c = this.cards.get(id); if (!c) return;
    c.classList.remove('bonk'); void c.offsetWidth; c.classList.add('bonk');
  }

  show(id: string, on: boolean) { const e = $(id); if (e.hidden === on) e.hidden = !on; }
  hint(text: string) { const e = $('hint'); if (e.dataset.t === text) return; e.dataset.t = text; e.hidden = !text; e.textContent = text; }
  job(d: Delivery, meters: number) {
    const on = d.phase !== 'idle' && !!d.job; this.show('job', on); if (!on) return;
    const set = (id: string, t: string) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
    set('job-name', (d.job!.stops.length > 1 ? `${d.stop + 1}/${d.job!.stops.length} ` : '') + d.target!.name);
    // Auf Touren hervorheben, was hier abgegeben wird
    for (const p of d.parcels) this.cards.get(p.id)?.classList.toggle('later', p.stop > d.stop); set('job-dist', d.phase === 'driving' ? (d.atTarget ? 'Hier anhalten!' : `noch ${Math.round(meters / 5) * 5} m`) : d.phase === 'loading' ? 'wird beladen' : 'wird abgeladen');
    set('job-clock', `${Math.floor(d.time / 60)}:${String(Math.floor(d.time % 60)).padStart(2, '0')}`);
    const n = d.time <= d.job!.par ? 3 : d.time <= d.job!.par * 1.6 ? 2 : 1, e = $('job-stars'); if (e.dataset.n !== String(n)) { e.dataset.n = String(n); e.innerHTML = stars(n); }
  }

  update(list: Package[], kmh: number, cam: THREE.Camera, w: number, h: number) {
    const s = Math.round(kmh);
    if (s !== this.last) $('kmh').textContent = String((this.last = s));
    for (const p of list) {
      const c = this.cards.get(p.id); if (!c) continue;
      const hp = `${Math.ceil(p.health)}%`;
      if (c.dataset.hp !== hp) {
        c.dataset.hp = hp; c.style.setProperty('--hp', hp);
        c.style.setProperty('--hc', p.health > 60 ? 'var(--green)' : p.health > 25 ? 'var(--yellow)' : 'var(--red)');
      }
      if (p.fuse !== null) { const t = String(Math.ceil(p.fuse)), e = c.querySelector('em')!; if (e.textContent !== t) e.textContent = t; }
      c.classList.toggle('hot', p.fuse !== null && p.fuse < 10); c.classList.toggle('done', p.state === 'delivered'); c.classList.toggle('gone', p.state === 'gone');
      c.classList.toggle('loose', p.state === 'loose'); c.classList.toggle('broken', p.broken);
      this.arrow(p, cam, w, h);
    }
  }

  /** Pfeil über verlorenen Paketen; außerhalb des Bildes klebt er am Rand und zeigt die Richtung */
  private arrow(p: Package, cam: THREE.Camera, w: number, h: number) {
    let a = this.arrows.get(p.id);
    if (p.state !== 'loose' || p.broken) { if (a) { a.remove(); this.arrows.delete(p.id); } return; }
    if (!a) {
      a = document.createElement('div'); a.className = 'arrow';
      a.innerHTML = '<svg viewBox="0 0 40 40"><path d="M13 3h14v15h10L20 37 3 18h10z" fill="#ffd02e" stroke="#15101c" stroke-width="4" stroke-linejoin="round"/></svg>';
      $('arrows').append(a); this.arrows.set(p.id, a);
    }
    const v = this.v.copy(p.tracked.cur.p); v.y += 1.1;
    v.applyMatrix4(cam.matrixWorldInverse);
    const behind = v.z > -0.5;
    if (behind) v.z = -0.5 - Math.abs(v.z) * 0.01;
    v.applyMatrix4((cam as THREE.PerspectiveCamera).projectionMatrix);
    let x = (v.x * 0.5 + 0.5) * w, y = (0.5 - v.y * 0.5) * h;
    if (behind) y = h * 2;
    const m = 44, top = 120, bottom = h - 70;
    const inside = x > m && x < w - m && y > top && y < bottom;
    let rot = 0;
    if (inside) y -= 24;
    else {
      const cx = w / 2, cy = h / 2, dx = x - cx, dy = y - cy;
      const k = Math.min((w / 2 - m) / Math.max(Math.abs(dx), 1), (dy > 0 ? bottom - cy : cy - top) / Math.max(Math.abs(dy), 1));
      x = cx + dx * k; y = cy + dy * k;
      rot = Math.atan2(dy, dx) - Math.PI / 2;
    }
    a.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${rot.toFixed(2)}rad)`;
  }
}
