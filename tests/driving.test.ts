import { expect, test } from 'vitest';
import { Simulation } from '../src/sim/sim';
import { STEP } from '../src/sim/tuning';
const idle = { steer: 0, throttle: 0, brake: 0, analog: true };
const run = (s: Simulation, sec: number, inp: object) => { for (let i = 0; i < sec / STEP; i++) s.step({ ...idle, ...inp }); };

test('beschleunigt, bremst und fährt rückwärts', async () => {
  const s = await Simulation.create(1); s.reset(6);
  run(s, 3, { throttle: 1 }); expect(s.van.forwardSpeed).toBeGreaterThan(12);
  run(s, 2, { brake: 1 }); expect(s.van.forwardSpeed).toBeLessThan(0.6);
  run(s, 2, { brake: 1 }); expect(s.van.forwardSpeed).toBeLessThan(-2);
});
test('rechts lenken fährt nach rechts, links nach links', async () => {
  const s = await Simulation.create(1);
  for (const dir of [1, -1]) {
    s.reset(6); const r = s.van.rightDir.clone(), p = s.van.pos.clone();
    run(s, 1.5, { throttle: 0.6, steer: dir }); expect(s.van.pos.clone().sub(p).dot(r) * dir).toBeGreaterThan(0.5);
  }
});
test('kippt bei Volllast und vollem Einschlag auf der Ebene nicht um', async () => {
  const s = await Simulation.create(1);
  for (const load of [6, 4]) for (const dir of [1, -1]) {
    s.reset(load); run(s, 2, {}); s.van.place(-20, 0.6, dir * -14, Math.PI / 2); s.van.body.setLinvel({ x: 17, y: 0, z: 0 }, true);
    let min = 1; for (let i = 0; i < 200; i++) { s.step({ ...idle, steer: dir * -1, throttle: 1 }); min = Math.min(min, s.van.up.y); }
    expect(min).toBeGreaterThan(0.75);
  }
});
test('richtet sich nach Umkippen selbst wieder auf', async () => {
  const s = await Simulation.create(1); s.reset(6);
  s.van.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); s.van.body.setTranslation({ x: -20, y: 2.5, z: -35 }, true);
  run(s, 5, {}); expect(s.van.up.y).toBeGreaterThan(0.9);
});
