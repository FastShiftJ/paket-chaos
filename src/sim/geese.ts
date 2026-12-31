import { Vector3 } from 'three';
import { GRAVITY, STEP } from './tuning';
import type { SimEvent } from './world';
import type { GooseTrail, Town } from './town';
import type { Van } from './van';

export class Goose {
  readonly pos = new Vector3();
  readonly vel = new Vector3();
  yaw = 0;
  state: 'walk' | 'wait' | 'panic' | 'fly' = 'walk';
  timer = 0;
  walk = 0;
  constructor(readonly trail: GooseTrail, readonly index: number) {}
}

/** Gänse watscheln in Reihe über die Straße. Ihnen passiert nie etwas: Sie flattern empört davon. */
export class Flocks {
  readonly list: Goose[] = [];
  /** Gänsealarm: mehr Scharen unterwegs */
  many = false;
  private get trails() { return this.many ? [...this.town.geese, ...this.town.moreGeese] : this.town.geese; }
  private active: GooseTrail[] = [];
  private leaders: { t: number; dir: number; pause: number }[] = [];
  constructor(private town: Town, private van: Van, private emit: (e: SimEvent) => void, private random: () => number) { this.reset(); }

  reset() {
    this.list.length = 0; this.leaders.length = 0;
    this.active = this.trails;
    this.active.forEach((trail, k) => {
      this.leaders.push({ t: -0.1 - 0.3 * (k % 6), dir: 1, pause: 0 });
      for (let i = 0; i < trail.count; i++) { const g = new Goose(trail, i); g.pos.set(trail.ax, 0, trail.az - i); this.list.push(g); }
    });
  }

  postStep() {
    const van = this.van, vp = van.pos, sp = van.speed;
    this.active.forEach((tr, k) => {
      const L = this.leaders[k], len = Math.hypot(tr.bx - tr.ax, tr.bz - tr.az);
      if (L.pause > 0) L.pause -= STEP;
      else {
        L.t += (L.dir * 1.25 * STEP) / len;
        const over = (tr.count * 1.15) / len;
        if ((L.dir > 0 && L.t > 1 + over) || (L.dir < 0 && L.t < -over)) { L.dir *= -1; L.pause = 3 + this.random() * 5; }
      }
    });
    const goal = new Vector3(), side = new Vector3();
    for (const g of this.list) {
      const k = this.active.indexOf(g.trail), L = this.leaders[k], tr = g.trail;
      const dx = tr.bx - tr.ax, dz = tr.bz - tr.az, len = Math.hypot(dx, dz);
      const t = Math.max(0, Math.min(1, L.t - (L.dir * g.index * 1.15) / len)), wob = Math.sin(g.index * 2.1 + t * 9) * 0.25;
      goal.set(tr.ax + dx * t - (dz / len) * wob, 0, tr.az + dz * t + (dx / len) * wob);
      const rel = side.copy(g.pos).sub(vp).setY(0), dist = rel.length();
      const f = rel.dot(van.fwd), s = rel.dot(van.rightDir);

      if (g.state === 'fly') {
        g.vel.y -= GRAVITY * 0.55 * STEP; g.pos.addScaledVector(g.vel, STEP);
        if (g.pos.y <= 0) { g.pos.y = 0; g.state = 'panic'; g.timer = 1.2; g.vel.y = 0; g.vel.multiplyScalar(0.4); }
        continue;
      }
      // Zusammenstoß: Gans fliegt auf, der Wagen macht einen kleinen Hüpfer
      if (Math.abs(f - 0.1) < 2.9 && Math.abs(s) < 1.5 && sp > 2.2 && vp.y < 1.4) {
        g.state = 'fly';
        g.vel.copy(van.vel).multiplyScalar(0.55).addScaledVector(van.rightDir, (s >= 0 ? 1 : -1) * (2.5 + this.random() * 2)); g.vel.y = 6 + this.random() * 2;
        const m = van.body.mass(), front = van.toWorld(new Vector3(0, 0.2, 1.8), new Vector3());
        van.body.applyImpulseAtPoint({ x: 0, y: 0.45 * m, z: 0 }, front, true);
        this.emit({ type: 'gooseHit', pos: g.pos.clone() });
        continue;
      }
      if (g.state === 'panic') {
        g.timer -= STEP; g.pos.addScaledVector(g.vel, STEP); g.vel.multiplyScalar(1 - 1.5 * STEP);
        if (g.timer <= 0) g.state = 'walk';
        continue;
      }
      // Panik, wenn der Wagen schnell näher kommt
      if (f > 0 && f < 2.5 + sp * 0.42 && Math.abs(s) < 2.6 && sp > 5) {
        g.state = 'panic'; g.timer = 0.7 + this.random() * 0.4;
        const away = s === 0 ? 1 : Math.sign(s);
        g.vel.copy(van.rightDir).multiplyScalar(away * (3.2 + this.random() * 1.6)).setY(0);
        g.yaw = Math.atan2(g.vel.x, g.vel.z);
        this.emit({ type: 'gooseScare', pos: g.pos.clone() });
        continue;
      }
      // Langsamer Wagen im Weg: stehen bleiben und schnattern
      if (dist < 3.6 && Math.abs(s) < 2.4) {
        const push = rel.lengthSq() > 0.01 ? rel.normalize() : rel.set(1, 0, 0);
        if (dist < 3.2 && sp > 0.3) g.pos.addScaledVector(push, 1.5 * STEP);
        g.yaw = Math.atan2(-rel.x, -rel.z); g.state = 'wait'; continue;
      }
      g.state = 'walk';
      const to = goal.sub(g.pos), d = to.length(), v = Math.min(d * 3, 2.6);
      if (d > 0.05) { to.normalize(); g.pos.addScaledVector(to, v * STEP); g.walk += v * STEP; if (d > 0.12) g.yaw = Math.atan2(to.x, to.z); }
    }
  }
}
