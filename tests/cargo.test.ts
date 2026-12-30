import { expect, test } from 'vitest';
import { Simulation } from '../src/sim/sim';
import { STEP } from '../src/sim/tuning';
import { Bot } from './bot';
const idle = { steer: 0, throttle: 0, brake: 0, analog: true };
const bypass = (s: number) => (s > 208 && s < 264 ? 2.9 : 0);
async function lap(seed: number, load: number, top: number, lat: number, avoid = true) {
  const s = await Simulation.create(seed); s.reset(load);
  for (let i = 0; i < 260; i++) s.step(idle);
  const bot = new Bot(s, { top, lat, offset: avoid ? bypass : undefined }); let t = 0;
  while (bot.laps < 1 && t < 100) { s.step(bot.drive()); t += STEP; }
  const l = s.packages.list;
  return { done: bot.laps >= 1, on: l.filter(p => p.state === 'loaded').length / l.length, health: l.reduce((a, p) => a + p.health, 0) / l.length };
}
test('Ladung bleibt im Stand liegen und unbeschädigt', async () => {
  const s = await Simulation.create(4);
  for (const load of [1, 2, 4]) { s.reset(load); for (let i = 0; i < 1200; i++) s.step(idle); for (const p of s.packages.list) { expect(p.state).toBe('loaded'); expect(p.health).toBe(100); } }
});
test('vorsichtig fahren bringt fast alles heil an', async () => {
  for (const [seed, load] of [[1, 0], [2, 1], [3, 2], [4, 4]]) { const r = await lap(seed, load, 9, 3.5); expect(r.done).toBe(true); expect(r.on).toBe(1); expect(r.health).toBeGreaterThan(95); }
});
test('Rasen kostet deutlich Ladung', async () => {
  let on = 0, hp = 0; for (const seed of [1, 2, 3, 4]) { const r = await lap(seed, seed % 3, 19, 9.5, false); expect(r.done).toBe(true); on += r.on / 4; hp += r.health / 4; }
  expect(on).toBeLessThan(0.8); expect(hp).toBeLessThan(75);
});
test('heruntergefallenes Paket lässt sich wieder aufladen', async () => {
  const s = await Simulation.create(2); s.reset(1); for (let i = 0; i < 300; i++) s.step(idle);
  const p = s.packages.list[5]; p.tracked.body.setTranslation({ x: s.van.pos.x - 4.5, y: 0.5, z: s.van.pos.z + 2 }, true);
  for (let i = 0; i < 120; i++) s.step(idle);
  expect(p.state).toBe('loose'); expect(s.packages.canPickUp()).toBe(true); expect(s.packages.pickUp()).toBe(1);
  for (let i = 0; i < 300; i++) s.step(idle); expect(p.state).toBe('loaded'); expect(s.packages.isOnBed(p)).toBe(true);
});
