import { RAPIER, SimEvent, createWorld, rng } from './world';
import { LOADS, STEP } from './tuning';
import type { Level } from './level';
import { Track } from './track';
import { Town } from './town';
import { DriveInput, Van } from './van';
import { PackageManager } from './packages';
import { Prop } from './props';
import { Flocks } from './geese';
import { Delivery } from './delivery';
import type { Job } from './jobs';
import { Levels, tuneVan } from './upgrades';

/** Genau einmal laden: Ein zweites init() würde den Speicher lebender Welten austauschen. */
let ready: Promise<void> | null = null;

/** Komplette Spielwelt ohne Grafik. Läuft genauso in Node (Tests) wie im Browser. */
export class Simulation {
  readonly world: RAPIER.World;
  readonly level: Level;
  readonly van: Van;
  readonly packages: PackageManager;
  readonly props: Prop[];
  readonly flocks: Flocks | null = null;
  readonly delivery: Delivery;
  readonly events: SimEvent[] = [];
  time = 0;
  loadIndex = 0;

  static async create(seed = 1, level: 'track' | 'town' = 'track') { await (ready ??= RAPIER.init()); return new Simulation(seed, level); }

  private constructor(seed: number, level: 'track' | 'town') {
    this.world = createWorld();
    this.level = level === 'town' ? new Town(this.world) : new Track(this.world);
    const random = rng(seed);
    this.van = new Van(this.world, this.level, this.emit);
    this.packages = new PackageManager(this.world, this.van, this.level, this.emit, random);
    this.props = this.level.props.map(d => new Prop(this.world, d));
    this.delivery = new Delivery(this.van, this.packages);
    if (this.level instanceof Town) this.flocks = new Flocks(this.level, this.van, this.emit, random);
    this.world.step();
  }
  get track() { return this.level as Track; }
  get town() { return this.level as Town; }

  setUpgrades(l: Levels) { this.van.tune = tuneVan(l); this.packages.straps = l.straps; }

  private toSpawn() {
    const s = this.level.spawn;
    this.van.place(s.x, 0.62, s.z, s.yaw);
    for (const p of this.props) p.reset();
    this.flocks?.reset();
  }

  /** Teststrecke: neu starten mit einer Beispielladung */
  reset(loadIndex = this.loadIndex) {
    this.loadIndex = loadIndex;
    this.toSpawn(); this.delivery.cancel();
    this.packages.ticking = true;
    this.packages.load(LOADS[loadIndex].items);
  }
  /** Stadt: Auftrag am Depot beginnen */
  startJob(job: Job) { this.toSpawn(); this.delivery.start(job); }
  toDepot() { this.toSpawn(); this.delivery.cancel(); }

  step(input: DriveInput) {
    if (this.delivery.locked) input = { steer: 0, throttle: 0, brake: 0, analog: input.analog, hold: true };
    this.van.preStep(input);
    this.packages.preStep();
    this.world.step();
    this.van.postStep();
    this.packages.postStep();
    for (const p of this.props) p.postStep(this.time, this.emit);
    this.flocks?.postStep();
    this.delivery.postStep();
    this.time += STEP;
  }
  private emit = (e: SimEvent) => {
    if (e.type === 'gooseHit' && this.delivery) this.delivery.geese++;
    this.events.push(e);
  };

  drainEvents() { return this.events.splice(0); }
}
