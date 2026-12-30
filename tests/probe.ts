import { Simulation } from '../src/sim/sim';
import { LOADS, STEP } from '../src/sim/tuning';
import { Bot } from './bot';
const byp = (s: number) => s > 208 && s < 264 ? 2.9 : 0, jump = (s: number) => s > 208 && s < 226 ? 2.9 : s > 226 && s < 262 ? -2 : 0;
const idle = { steer: 0, throttle: 0, brake: 0, analog: false };
const sim = await Simulation.create(3);
// 1) Stand
sim.reset(0);
for (let i = 0; i < 360; i++) sim.step(idle);
console.log('Ruhe: y', sim.van.pos.y.toFixed(3), 'len', sim.van.wheels.map(w => w.len.toFixed(2)).join(' '), 'v', sim.van.speed.toFixed(3), sim.packages.list.map(p => p.state + sim.packages.local(p).toArray().map(v => v.toFixed(2))));
// 2) Beschleunigung + Bremsweg leer
sim.reset(5); let t = 0, d0 = sim.van.pos.x;
while (sim.van.forwardSpeed < 14 && t < 20) { sim.step({ ...idle, throttle: 1 }); t += STEP; }
console.log('0-50 km/h', t.toFixed(2), 's', (sim.van.pos.x - d0).toFixed(0), 'm'); t = 0; d0 = sim.van.pos.x;
while (sim.van.forwardSpeed > 0.5 && t < 20) { sim.step({ ...idle, brake: 1 }); t += STEP; }
console.log('Bremsen', t.toFixed(2), 's', (sim.van.pos.x - d0).toFixed(1), 'm');
// 3) Runden mit verschiedenen Fahrern
for (const [name, cfg] of Object.entries({ vorsichtig: { top: 9, lat: 3.5, offset: byp }, normal: { top: 13, lat: 5.5, offset: byp }, tasten: { top: 14, lat: 5.5, keys: true, offset: byp }, sprung: { top: 13, lat: 5.5, offset: jump }, wild: { top: 19, lat: 9.5, offset: jump } })) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  for (let l = 0; l < 5; l++) {
    sim.reset(l); sim.drainEvents();
    for (let i = 0; i < 200; i++) sim.step(idle);
    const bot = new Bot(sim, cfg); let time = 0, maxRoll = 0, minUp = 1, air = 0, maxOff = 0;
    while (bot.laps < 1 && time < 120) {
      sim.step(bot.drive()); time += STEP; minUp = Math.min(minUp, sim.van.up.y); air = Math.max(air, sim.van.airTime);
      maxRoll = Math.max(maxRoll, Math.abs(Math.asin(sim.van.rightDir.y)) * 57);
      if (sim.track.isOffroad(sim.van.pos.x, sim.van.pos.z)) maxOff += STEP;
    }
    const ev = sim.drainEvents(); const c: any = {}; ev.forEach(e => c[e.type] = (c[e.type] ?? 0) + 1);
    console.log(name.padEnd(10), LOADS[l].name.padEnd(16), time.toFixed(1) + 's', 'auf', sim.packages.list.filter(p => p.state === 'loaded').length + '/' + sim.packages.list.length,
      'heil', sim.packages.list.map(p => p.health.toFixed(0)).join(','), 'roll', maxRoll.toFixed(0), 'air', air.toFixed(2), 'offroad', maxOff.toFixed(1), JSON.stringify(c));
  }
}
let n = 2400; sim.reset(0); const a = performance.now(); for (let i = 0; i < n; i++) sim.step({ ...idle, throttle: 1 }); console.log('ms/Schritt', ((performance.now() - a) / n).toFixed(3));
