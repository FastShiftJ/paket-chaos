import { RAPIER, SimEvent, createWorld, rng } from './world';
import { LOADS, STEP } from './tuning';
import type { Level } from './level';
import { Track } from './track';
import { DriveInput, Van } from './van';
import { PackageManager } from './packages';
import { Prop } from './props';
import { Flocks } from './geese';
import { Delivery } from './delivery';
import type { Job, Twist } from './jobs';
import { Vector3 } from 'three';
import { PLACES, PlaceId, Town } from './town';
import { clamp } from './world';
import { Levels, tuneVan } from './upgrades';

/** Genau einmal laden: Ein zweites init() würde den Speicher lebender Welten austauschen. */
let ready: Promise<void> | null = null;

/** Komplette Spielwelt ohne Grafik. Läuft genauso in Node (Tests) wie im Browser. */
export class Simulation {
  readonly world: RAPIER.World;
  private random: () => number;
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
    const random = this.random = rng(seed);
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

  /** Startplatz: am Depot fest, bei Kunden in Fahrtrichtung zum ersten Ziel */
  private spawnAt(from: PlaceId, to: PlaceId) {
    if (from === 'depot') return this.level.spawn;
    const p = PLACES[from], alongX = p.pad.x1 - p.pad.x0 > p.pad.z1 - p.pad.z0, pts = this.town.route(p.x, p.z, to).points, q = pts.find(q => Math.abs(alongX ? q.x - p.x : q.z - p.z) > 4) ?? pts[pts.length - 1];
    return { x: p.x, z: p.z, yaw: alongX ? (q.x > p.x ? Math.PI / 2 : -Math.PI / 2) : q.z > p.z ? 0 : Math.PI };
  }
  readonly twists = new Set<Twist>();
  /** Wind in m/s² auf lose Pakete, in Weltrichtung */
  readonly gust = new Vector3();
  private gustDir = 0; private gustAt = 0;
  private setTwists(t: Twist[]) {
    this.twists.clear(); for (const x of t) this.twists.add(x);
    const rain = this.twists.has('regen'); this.van.wet = rain ? 0.6 : 1; this.packages.slip = rain ? 0.6 : 1;
    if (this.flocks) this.flocks.many = this.twists.has('gaense');
    this.gust.set(0, 0, 0); this.gustAt = 0;
  }
  /** Alle paar Sekunden eine Böe von der Seite, 1,5 Sekunden lang */
  private blow() {
    if (!this.twists.has('sturm') || this.delivery.phase !== 'driving') { this.gust.set(0, 0, 0); return; }
    const before = this.gustAt; this.gustAt += STEP;
    if (before < 3 && this.gustAt >= 3) { this.gustDir = Math.atan2(this.van.rightDir.x, this.van.rightDir.z) + (this.random() < 0.5 ? 0 : Math.PI) + (this.random() - 0.5) * 0.8; this.emit({ type: 'gust', pos: this.van.pos.clone() }); }
    const t = clamp((this.gustAt - 3) / 1.5, 0, 1), f = Math.sin(t * Math.PI) ** 2;
    if (this.gustAt > 4.5) this.gustAt = -this.random() * 2;
    this.gust.set(Math.sin(this.gustDir), 0, Math.cos(this.gustDir)).multiplyScalar(f * 4.6);
    if (f === 0) return;
    const m = this.van.body.mass() * STEP * 0.4; this.van.body.applyImpulse({ x: this.gust.x * m, y: 0, z: this.gust.z * m }, true);
    for (const p of this.packages.list) if (p.state === 'loaded') { const k = p.spec.mass * STEP * (p.spec.kind === 'heavy' ? 0.4 : 1); p.tracked.body.applyImpulse({ x: this.gust.x * k, y: 0, z: this.gust.z * k }, true); }
  }

  private toSpawn(s = this.level.spawn) {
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
  startJob(job: Job) { this.setTwists(job.twists); this.toSpawn(this.spawnAt(job.from, job.stops[0].to)); this.delivery.start(job); }
  toDepot() { this.setTwists([]); this.toSpawn(); this.delivery.cancel(); }

  step(input: DriveInput) {
    if (this.delivery.locked) input = { steer: 0, throttle: 0, brake: 0, analog: input.analog, hold: true };
    this.van.preStep(input);
    this.packages.preStep();
    this.blow();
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
