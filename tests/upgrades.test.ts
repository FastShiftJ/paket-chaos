import { expect, test } from 'vitest';
import { Simulation } from '../src/sim/sim';
import { Levels, NO_UPGRADES } from '../src/sim/upgrades';
import { STEP } from '../src/sim/tuning';
import { rng } from '../src/sim/world';

const go = { steer: 0, throttle: 1, brake: 0, analog: true };
async function make(l: Partial<Levels>, load: number) {
  const s = await Simulation.create(3); s.setUpgrades({ ...NO_UPGRADES, ...l }); s.reset(load);
  for (let i = 0; i < 2.5 / STEP; i++) s.step({ ...go, throttle: 0 });
  s.drainEvents(); return s;
}

test('Motor: jede Stufe ist schneller', async () => {
  const v: number[] = [];
  for (let engine = 0; engine < 4; engine++) { const s = await make({ engine }, 6); for (let i = 0; i < 2.2 / STEP; i++) s.step(go); v.push(s.van.forwardSpeed); }
  for (let i = 1; i < 4; i++) expect(v[i]).toBeGreaterThan(v[i - 1] + 0.5);
});

/** Harte Slalomfahrt: wie weit rutschen die Pakete auf der Ladefläche insgesamt? */
async function slalom(straps: number) {
  const s = await make({ straps }, 1); let slide = 0;
  const at = () => s.packages.list.map(p => s.packages.local(p)); let old = at();
  for (let i = 0; i < 9 / STEP; i++) {
    const t = i * STEP; s.step({ steer: t < 1.6 ? 0 : Math.floor((t - 1.6) / 0.9) % 2 ? 1 : -1, throttle: 0.8, brake: 0, analog: true });
    if (i % 12 === 0) { const now = at(); now.forEach((p, k) => { slide += Math.min(0.5, p.distanceTo(old[k])); }); old = now; }
  }
  return slide;
}
test('Spanngurte: bei wildem Slalom rutscht die Ladung weniger, je Stufe', async () => {
  const [a, b, c, d] = await Promise.all([slalom(0), slalom(1), slalom(2), slalom(3)]);
  expect(b).toBeLessThan(a); expect(c).toBeLessThan(b); expect(d).toBeLessThan(a * 0.5);
});

test('Federung: Schlaglöcher rütteln weniger', async () => {
  const shake: number[] = [];
  for (const springs of [0, 3]) {
    const s = await make({ springs }, 6), f = s.van.fwd, r = s.van.rightDir; s.level.potholes.length = 0;
    s.level.potholes.push(...[14, 20, 26, 32].map((d, i) => ({ x: s.van.pos.x + f.x * d + r.x * (i % 2 ? 1 : -1), z: s.van.pos.z + f.z * d + r.z * (i % 2 ? 1 : -1), r: 0.9, depth: 0.22 })) as typeof s.level.potholes);
    let sum = 0; for (let i = 0; i < 4 / STEP; i++) { s.step({ ...go, throttle: 0.7 }); sum += Math.abs(s.van.up.dot(r)) + Math.abs(s.van.vel.y) * 0.1; }
    shake.push(sum);
  }
  expect(shake[1]).toBeLessThan(shake[0] * 0.75);
});

test('Voll aufgerüstet bleibt die Physik stabil', async () => {
  const s = await Simulation.create(8, 'town'), r = rng(4); s.setUpgrades({ straps: 3, springs: 3, engine: 3 }); s.reset(0);
  let inp = go;
  for (let i = 0; i < 90 / STEP; i++) {
    if (i % 90 === 0) inp = { steer: r() * 2 - 1, throttle: r() < 0.8 ? 1 : 0, brake: r() < 0.15 ? 1 : 0, analog: r() < 0.5 };
    s.step(inp);
    if (i % 200 === 0) for (const p of [s.van.pos, ...s.packages.list.map(p => p.tracked.cur.p)]) { expect(Number.isFinite(p.x + p.y + p.z)).toBe(true); expect(Math.abs(p.y)).toBeLessThan(40); }
  }
});
