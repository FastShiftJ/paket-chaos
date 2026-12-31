import { expect, test } from 'vitest';
import { Simulation } from '../src/sim/sim';
import { CHAPTERS, JOBS, PER_CHAPTER } from '../src/sim/jobs';
import { PLACES } from '../src/sim/town';
import { STEP } from '../src/sim/tuning';
import { DRIVERS, runJob } from './townBot';
const idle = { steer: 0, throttle: 0, brake: 0, analog: true };
const job = (id: string) => JOBS.find(j => j.id === id)!;

test('50 Level, eindeutig und sinnvoll aufgebaut', () => {
  expect(JOBS).toHaveLength(50); expect(CHAPTERS.length * PER_CHAPTER).toBe(50);
  expect(new Set(JOBS.map(j => j.id)).size).toBe(50); expect(new Set(JOBS.map(j => j.title)).size).toBe(50);
  JOBS.forEach((j, i) => {
    expect(j.items.every(Boolean)).toBe(true); expect(j.items.length).toBeLessThanOrEqual(10);
    let at = j.from; for (const s of j.stops) { expect(PLACES[s.to]).toBeDefined(); expect(s.to).not.toBe(at); expect(s.items.length).toBeGreaterThan(0); at = s.to; }
    // Freischaltung steigt an und ist mit 2 Sternen je Level immer erreichbar
    if (i) expect(j.unlock).toBeGreaterThanOrEqual(JOBS[i - 1].unlock);
    expect(j.unlock).toBeLessThanOrEqual(i * 2);
    expect(!!j.fuse).toBe(j.items.includes('ticking')); if (j.fuse) expect(j.fuse).toBeGreaterThan(j.par);
  });
});
test('Beladen beim Kunden: Wagen steht auf dessen Fläche, Pakete landen auf der Pritsche', async () => {
  const s = await Simulation.create(1, 'town');
  for (const id of ['kraenzchen', 'gurken', 'hunger', 'manege', 'beton']) {
    const j = job(id); s.startJob(j); for (let i = 0; i < 6 / STEP && s.delivery.phase === 'loading'; i++) s.step(idle);
    const p = PLACES[j.from]; expect(Math.hypot(s.van.pos.x - p.x, s.van.pos.z - p.z)).toBeLessThan(1.5);
    expect(s.delivery.phase).toBe('driving'); expect(s.packages.list.every(q => q.state === 'loaded')).toBe(true);
  }
});
test('Tour: Jeder Kunde bekommt nur seine Pakete', async () => {
  const s = await Simulation.create(1, 'town'), j = job('streich'); s.startJob(j);
  for (let i = 0; i < 6 / STEP && s.delivery.phase === 'loading'; i++) s.step(idle);
  expect(s.delivery.target!.id).toBe('bakery');
  const park = (id: 'bakery' | 'villa') => { const p = PLACES[id], v = s.van.pos, dx = p.x - v.x, dz = p.z - v.z; s.van.body.setTranslation({ x: p.x, y: v.y, z: p.z }, true); s.van.body.setLinvel({ x: 0, y: 0, z: 0 }, true); for (const q of s.packages.list) if (q.state === 'loaded') { const t = q.tracked.body.translation(); q.tracked.body.setTranslation({ x: t.x + dx, y: t.y, z: t.z + dz }, true); } };
  park('bakery'); for (let i = 0; i < 8 / STEP && s.delivery.stop === 0; i++) s.step(idle);
  expect(s.delivery.stop).toBe(1); expect(s.delivery.phase).toBe('driving'); expect(s.delivery.target!.id).toBe('villa');
  expect(s.packages.list.map(p => p.state)).toEqual(['delivered', 'delivered', 'loaded', 'loaded']);
  park('villa'); for (let i = 0; i < 8 / STEP && s.delivery.phase !== 'done'; i++) s.step(idle);
  expect(s.delivery.result!.items.every(i => i.condition === 'heil')).toBe(true);
});
test('Tour: Explodiert alles für den letzten Kunden, endet der Auftrag trotzdem', async () => {
  const s = await Simulation.create(1, 'town'); s.startJob({ ...job('zuender'), fuse: 2 });
  for (let i = 0; i < 60 / STEP && s.delivery.phase !== 'done'; i++) s.step(idle);
  // Die Hanteln sind robust: Es geht beim ersten Kunden weiter, nicht ins Leere
  if (s.delivery.phase !== 'done') { expect(s.delivery.stop).toBe(0); const { result } = runJob(s, { ...job('zuender'), fuse: 2 }, DRIVERS.sanft); expect(result).not.toBeNull(); expect(result!.stars).toBeLessThan(3); }
});
test('Wetter wirkt und verschwindet wieder', async () => {
  const s = await Simulation.create(1, 'town');
  const slide = (id: string) => { s.startJob(job(id)); for (let i = 0; i < 6 / STEP && s.delivery.phase === 'loading'; i++) s.step(idle); s.van.place(-60, 0.5, -78, Math.PI / 2); s.van.body.setLinvel({ x: 14, y: 0, z: 0 }, true); const x = s.van.pos.x; for (let i = 0; i < 6 / STEP && (i < 5 || s.van.forwardSpeed > 0.3); i++) s.step({ ...idle, brake: 1 }); return s.van.pos.x - x; };
  const dry = slide('mehl'), wet = slide('schirme'); expect(wet).toBeGreaterThan(dry * 1.15);
  s.startJob(job('drachen')); s.drainEvents(); let peak = 0; for (let i = 0; i < 12 / STEP; i++) { s.step(idle); peak = Math.max(peak, s.gust.length()); }
  expect(peak).toBeGreaterThan(3); expect(s.drainEvents().some(e => e.type === 'gust')).toBe(true);
  const few = s.flocks!.list.length; s.startJob(job('brotzeit')); expect(s.flocks!.list.length).toBeGreaterThan(few + 20);
  s.toDepot(); expect(s.van.wet).toBe(1); expect(s.twists.size).toBe(0); expect(s.flocks!.list.length).toBe(few);
});
