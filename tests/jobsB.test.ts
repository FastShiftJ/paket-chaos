import { expect, test } from 'vitest';
import { Simulation } from '../src/sim/sim';
import { JOBS } from '../src/sim/jobs';
import { DRIVERS, runJob } from './townBot';

test.each(JOBS.slice(5, 10).map(j => [j.id, j] as const))('Auftrag %s ist mit sanfter Fahrt gut schaffbar', async (_, job) => {
  const s = await Simulation.create(5, 'town'), { result } = runJob(s, job, DRIVERS.sanft);
  expect(result).not.toBeNull(); expect(result!.stars).toBeGreaterThanOrEqual(2); expect(result!.total).toBeGreaterThan(0);
});
