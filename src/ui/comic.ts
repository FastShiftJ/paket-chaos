import * as THREE from 'three';

interface Pow { el: HTMLElement; pos: THREE.Vector3; until: number; dy: number }

function burst(points: number, inner: number, seed: number) {
  const p: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2, wob = 1 + 0.12 * Math.sin(i * 7.3 + seed);
    const r = (i % 2 ? inner : 50) * wob;
    p.push(`${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`);
  }
  return p.join(' ');
}

/** Comic-Wörter mit Zackenstern, die an einer Stelle in der Welt aufploppen */
export class Comic {
  private box = document.getElementById('comic')!;
  private list: Pow[] = [];
  private lastAny = -9;
  private lastWord = new Map<string, number>();
  private v = new THREE.Vector3();

  /** importance: 0 nebenbei, 1 normal, 2 immer zeigen */
  say(words: string | string[], pos: THREE.Vector3, now: number, o: { size?: number; bg?: string; fg?: string; importance?: number; dur?: number } = {}) {
    const imp = o.importance ?? 1, key = Array.isArray(words) ? words[0] : words;
    if (now - this.lastAny < [0.7, 0.3, 0.12][imp]) return;
    if (now - (this.lastWord.get(key) ?? -9) < [2.5, 0.8, 0.3][imp]) return;
    if (this.list.length >= 5) { const old = this.list.shift()!; old.el.remove(); }
    this.lastAny = now; this.lastWord.set(key, now);
    const word = Array.isArray(words) ? words[Math.floor(Math.random() * words.length)] : words;
    const el = document.createElement('div'), dur = o.dur ?? 0.95;
    el.className = 'pow';
    const scale = Math.min(1, Math.max(0.55, innerWidth / 1100));
    el.style.cssText = `--fs:${Math.round((o.size ?? 60) * scale)}px;--fc:${o.fg ?? '#fff'};--d:${dur}s;--rot:${(Math.random() * 22 - 11).toFixed(0)}deg`;
    el.innerHTML = `<div><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${burst(13, 37, Math.random() * 9)}" fill="${o.bg ?? '#ff7a1a'}" stroke="#15101c" stroke-width="5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><span></span></div>`;
    el.querySelector('span')!.textContent = word;
    this.box.append(el);
    // gleichzeitige Wörter untereinander staffeln
    this.list.push({ el, pos: pos.clone(), until: now + dur, dy: (this.list.length % 3) * 78 * scale * (this.list.length % 2 ? -1 : 1) });
  }

  update(now: number, cam: THREE.Camera, w: number, h: number) {
    this.list = this.list.filter(p => { if (now < p.until) return true; p.el.remove(); return false; });
    for (const p of this.list) {
      const v = this.v.copy(p.pos).project(cam);
      const flip = v.z > 1 ? -1 : 1;
      const x = Math.min(w - 110, Math.max(110, (v.x * flip * 0.5 + 0.5) * w)), y = Math.min(h - 150, Math.max(130, (0.5 - v.y * flip * 0.5) * h + p.dy));
      p.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
  }
}
