import { expect, test } from 'vitest';
import { Simulation } from '../src/sim/sim';
import { JOBS, PER_CHAPTER } from '../src/sim/jobs';
import { DRIVERS, runJob } from './townBot';

/** Jedes Level eines Kapitels muss mit ruhiger Fahrt mindestens 2 Sterne bringen */
export function chapter(n: number, level = 0) {
  test.each(JOBS.slice((n - 1) * PER_CHAPTER, n * PER_CHAPTER).map(j => [j.id, j] as const))('Auftrag %s ist mit sanfter Fahrt gut schaffbar', async (_, job) => {
    // Böen kommen zufällig: Wie echte Spieler darf auch der Testfahrer es ein zweites Mal versuchen
    let best = 0;
    for (const seed of [5, 6]) {
      const s = await Simulation.create(seed, 'town'); s.setUpgrades({ straps: level, springs: level, engine: level });
      const { result } = runJob(s, job, DRIVERS.sanft); s.world.free();
      expect(result).not.toBeNull(); expect(result!.total).toBeGreaterThan(0);
      best = Math.max(best, result!.stars); if (best >= 2) break;
    }
    expect(best).toBeGreaterThanOrEqual(2);
  });
}
