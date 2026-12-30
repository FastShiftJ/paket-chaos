import type { Simulation } from '../src/sim/sim';
import type { DriveInput } from '../src/sim/van';
import { clamp } from '../src/sim/world';
import { VAN } from '../src/sim/tuning';

/** Einfacher Testfahrer: folgt der Straßenmitte (plus Versatz) und bremst vor Kurven. */
export class Bot {
  constructor(private sim: Simulation, public cfg: { top: number; lat: number; keys?: boolean; offset?: (s: number) => number }) {}
  progress = 0; laps = 0; private last = 0;
  drive(): DriveInput {
    const { van, track } = this.sim, path = track.path, n = path.length;
    let best = 0, bd = Infinity;
    for (let i = 0; i < n; i++) { const d = (path[i].x - van.pos.x) ** 2 + (path[i].z - van.pos.z) ** 2; if (d < bd) { bd = d; best = i; } }
    if (best < this.last - n / 2) this.laps++;
    this.last = best; this.progress = this.laps * n + best;
    const v = Math.max(van.forwardSpeed, 1);
    const look = Math.round(4.5 + v * 0.42);
    const t = path[(best + look) % n], off = this.cfg.offset?.(t.s) ?? 0;
    // rechts von der Fahrtrichtung = (-cos yaw, sin yaw)
    const tx = t.x - Math.cos(t.yaw) * off - van.pos.x, tz = t.z + Math.sin(t.yaw) * off - van.pos.z;
    const lx = tx * van.rightDir.x + tz * van.rightDir.z, lz = tx * van.fwd.x + tz * van.fwd.z;
    const curv = (2 * lx) / (lx * lx + lz * lz);
    const angle = Math.atan(curv * VAN.wheelBase);
    const limit = Math.min(VAN.maxSteer, Math.atan((VAN.wheelBase * VAN.maxLateralAccel) / (v * v)));
    // Zieltempo aus der engsten Kurve voraus
    let target = this.cfg.top;
    for (let k = 0; k < 40; k++) {
      const a = path[(best + k) % n], b = path[(best + k + 1) % n];
      const c = Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)));
      if (c > 0.005) target = Math.min(target, Math.sqrt(this.cfg.lat / c + 2 * this.cfg.lat * 0.8 * Math.max(0, k - 4)));
    }
    const e = target - van.forwardSpeed;
    if (this.cfg.keys) {
      const q = angle / limit;
      return { steer: q > 0.12 ? 1 : q < -0.12 ? -1 : 0, throttle: e > 0 ? 1 : 0, brake: e < -1.5 ? 1 : 0, analog: false };
    }
    return { steer: clamp(angle / limit, -1, 1), throttle: clamp(e * 0.6, 0, 1), brake: e < -1 ? clamp(-e * 0.25, 0, 1) : 0, analog: true };
  }
}
