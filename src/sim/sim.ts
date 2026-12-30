import { RAPIER, SimEvent, createWorld, rng } from './world';
import { LOADS, STEP } from './tuning';
import { Track } from './track';
import { DriveInput, Van } from './van';
import { PackageManager } from './packages';
import { Prop } from './props';

/** Komplette Spielwelt ohne Grafik. Läuft genauso in Node (Tests) wie im Browser. */
export class Simulation {
  readonly world: RAPIER.World;
  readonly track: Track;
  readonly van: Van;
  readonly packages: PackageManager;
  readonly props: Prop[];
  readonly events: SimEvent[] = [];
  time = 0;
  loadIndex = 0;

  static async create(seed = 1) { await RAPIER.init(); return new Simulation(seed); }

  private constructor(seed: number) {
    const emit = (e: SimEvent) => { this.events.push(e); };
    this.world = createWorld();
    this.track = new Track(this.world);
    this.van = new Van(this.world, this.track, emit);
    this.packages = new PackageManager(this.world, this.van, emit, rng(seed));
    this.props = this.track.props.map(d => new Prop(this.world, d));
    this.world.step();
  }

  reset(loadIndex = this.loadIndex) {
    this.loadIndex = loadIndex;
    const s = this.track.spawn;
    this.van.place(s.x, 0.62, s.z, s.yaw);
    for (const p of this.props) p.reset();
    this.packages.load(LOADS[loadIndex].items);
  }

  step(input: DriveInput) {
    this.van.preStep(input);
    this.packages.preStep();
    this.world.step();
    this.van.postStep();
    this.packages.postStep();
    for (const p of this.props) p.postStep(this.time, this.emitProp);
    this.time += STEP;
  }
  private emitProp = (e: SimEvent) => { this.events.push(e); };

  drainEvents() { return this.events.splice(0); }
}
