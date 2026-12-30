import * as THREE from 'three';
import type { Package } from '../sim/packages';
import type { PackageKind } from '../sim/tuning';

const $ = (id: string) => document.getElementById(id)!;
const ICON: Record<PackageKind, string> = {
  normal: '<rect x="5" y="7" width="30" height="24" rx="3" fill="#dca564"/><path d="M20 7v24" stroke-width="0" /><rect x="16.5" y="7" width="7" height="24" fill="#f5dca8" stroke-width="2"/>',
  fragile: '<rect x="7" y="4" width="26" height="28" rx="3" fill="#dff4ff"/><path d="M15 10h10c0 6-2 9-5 9s-5-3-5-9zM20 19v7M16 26.500h8" fill="#f0412f" stroke-width="2"/>',
  heavy: '<path d="M10 15h20l5 17H5z" fill="#6b7389"/><circle cx="20" cy="9.500" r="4.500" fill="none"/><path d="M15 25h10" stroke="#ffd02e" stroke-width="4"/>',
  bouncy: '<rect x="6" y="5" width="28" height="26" rx="9" fill="#ff5fa2"/><circle cx="15" cy="15" r="3.600" fill="#fff" stroke-width="2"/><circle cx="25" cy="15" r="3.600" fill="#fff" stroke-width="2"/><path d="M15 23q5 4 10 0" fill="none"/>',
};

export class Hud {
  private cards = new Map<number, HTMLElement>();
  private arrows = new Map<number, HTMLElement>();
  private last = -1;
  private v = new THREE.Vector3();

  setCargo(list: Package[]) {
    const box = $('cargo');
    box.replaceChildren(); this.cards.clear();
    $('arrows').replaceChildren(); this.arrows.clear();
    for (const p of list) {
      const d = document.createElement('div');
      d.className = 'pkg'; d.title = p.spec.label;
      d.innerHTML = `<svg viewBox="0 0 40 36" fill="none" stroke="#15101c" stroke-width="3" stroke-linejoin="round">${ICON[p.spec.kind]}</svg><i></i>`;
      box.append(d); this.cards.set(p.id, d);
    }
  }
  bonk(id: number) {
    const c = this.cards.get(id); if (!c) return;
    c.classList.remove('bonk'); void c.offsetWidth; c.classList.add('bonk');
  }

  update(list: Package[], kmh: number, canPick: boolean, cam: THREE.Camera, w: number, h: number) {
    const s = Math.round(kmh);
    if (s !== this.last) $('kmh').textContent = String((this.last = s));
    const pick = $('btn-pick'); if (pick.hidden === canPick) pick.hidden = !canPick;
    for (const p of list) {
      const c = this.cards.get(p.id); if (!c) continue;
      const hp = `${Math.ceil(p.health)}%`;
      if (c.dataset.hp !== hp) {
        c.dataset.hp = hp; c.style.setProperty('--hp', hp);
        c.style.setProperty('--hc', p.health > 60 ? 'var(--green)' : p.health > 25 ? 'var(--yellow)' : 'var(--red)');
      }
      c.classList.toggle('loose', p.state === 'loose'); c.classList.toggle('broken', p.broken);
      this.arrow(p, cam, w, h);
    }
  }

  /** Pfeil über verlorenen Paketen; außerhalb des Bildes klebt er am Rand und zeigt die Richtung */
  private arrow(p: Package, cam: THREE.Camera, w: number, h: number) {
    let a = this.arrows.get(p.id);
    if (p.state !== 'loose') { if (a) { a.remove(); this.arrows.delete(p.id); } return; }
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
