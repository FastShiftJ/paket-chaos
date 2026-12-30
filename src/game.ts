import * as THREE from 'three';
import { Simulation } from './sim/sim';
import { LOADS, STEP } from './sim/tuning';
import { ALL, GROUP, RAPIER, SimEvent, groups } from './sim/world';
import { Job } from './sim/jobs';
import { PLACES, PlaceId } from './sim/town';
import { inRect } from './sim/level';
import { VanView } from './render/vanView';
import { PackageView } from './render/packageView';
import { TrackView } from './render/trackView';
import { TownView } from './render/townView';
import type { LevelView } from './render/levelView';
import { ChaseCamera } from './render/chaseCamera';
import { Puffs } from './render/effects';
import { Comic } from './ui/comic';
import { Hud } from './ui/hud';
import { Input } from './ui/input';
import { hide, isOpen, showBoard, showPause, showResult } from './ui/screens';
import { Save } from './save';

const MAX_STEPS = 10;

export class Game {
  running = false;
  readonly renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  sim!: Simulation;
  readonly save = new Save();
  private paused = false;
  private phase = 'idle';
  private lastTick = 0;
  readonly cam = new ChaseCamera();
  readonly input: Input;
  private vanView!: VanView;
  private levelView!: LevelView;
  private pkgViews: PackageView[] = [];
  private puffs!: Puffs;
  private comic = new Comic();
  private hud = new Hud();
  private sun = new THREE.DirectionalLight('#fff4de', 2.5);
  private acc = 0;
  private last = 0;
  private time = 0;
  private w = 1; private h = 1;
  // automatische Auflösung
  private ratio = Math.min(devicePixelRatio || 1, 2);
  private frames = 0; private frameTime = 0;
  private puffTimer = 0;
  private exhaustTimer = 0;
  private wasEmpty = true;

  static async create() {
    const sim = Simulation.create((Math.random() * 1e9) | 0, 'town');
    await Promise.all([sim, document.fonts?.load('40px Bangers').catch(() => null), document.fonts?.load('40px "Lilita One"').catch(() => null)]);
    return new Game(await sim);
  }

  private constructor(sim: Simulation) {
    const canvas = document.getElementById('view') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1536, 1536);
    const s = this.sun.shadow.camera; s.left = s.bottom = -26; s.right = s.top = 26; s.near = 5; s.far = 90;
    this.sun.shadow.bias = -0.0015; this.sun.shadow.normalBias = 0.09;

    const restart = () => { if (!this.inTown) this.reset(); }, nextLoad = () => { if (!this.inTown) this.reset((this.sim.loadIndex + 1) % LOADS.length); };
    this.input = new Input({ pick: () => this.pick(), reset: restart, nextLoad, confirm: () => this.confirm(), pause: () => this.togglePause() });
    const on = (id: string, f: () => void) => document.getElementById(id)!.addEventListener('click', e => { (e.currentTarget as HTMLElement).blur(); f(); });
    on('btn-reset', restart); on('btn-load', nextLoad); on('btn-menu', () => this.togglePause());
    on('board-close', () => this.closeBoard());
    on('res-next', () => { hide('result'); this.sim.toDepot(); this.refresh(); this.openBoard(); });
    on('res-again', () => { hide('result'); this.begin(this.sim.delivery.job!); });
    on('p-resume', () => this.togglePause());
    on('p-abort', () => { hide('pause'); this.paused = false; this.sim.toDepot(); this.refresh(); this.openBoard(); });
    on('p-level', () => { hide('pause'); this.paused = false; void this.enter(this.inTown ? 'track' : 'town'); });
    // pointerdown statt click: reagiert auf dem iPad auch, wenn andere Finger lenken
    const press = (id: string, f: () => void) => document.getElementById(id)!.addEventListener('pointerdown', e => { e.preventDefault(); f(); });
    press('btn-pick', () => this.pick()); press('btn-deliver', () => this.confirm()); press('btn-jobs', () => this.confirm());
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.running && !this.paused && this.input.enabled) this.togglePause(); });
    this.build(sim); this.resize(); this.cam.snap(this.sim.van); this.money();
    this.renderer.setAnimationLoop(t => this.frame(t));
  }

  get inTown() { return this.sim.level.name === 'town'; }

  /** Grafik zu einer frischen Simulation aufbauen, alte Welt freigeben */
  private build(sim: Simulation) {
    const old = this.scene, oldSim = this.sim;
    this.sim = sim;
    this.scene = new THREE.Scene();
    this.scene.background = this.sky();
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#ffe2c4', 1.45), this.sun, this.sun.target);
    this.levelView = this.inTown ? new TownView(this.scene, sim, sim.props) : new TrackView(this.scene, sim.track, sim.props);
    this.levelView.eye = this.cam.camera;
    this.vanView = new VanView(sim.van); this.scene.add(this.vanView.root);
    this.puffs = new Puffs(this.scene); this.pkgViews = [];
    const g = groups(ALL, GROUP.BUILDING), dir = new THREE.Vector3();
    this.cam.clearance = (a, b) => {
      dir.subVectors(b, a); const l = dir.length();
      const hit = sim.world.castRay(new RAPIER.Ray(a, dir.divideScalar(l)), l, true, undefined, g);
      return hit ? hit.timeOfImpact / l : 1;
    };
    if (oldSim) {
      old.traverse(o => {
        const m = o as THREE.Mesh; m.geometry?.dispose();
        if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
        const map = (m.material as THREE.MeshBasicMaterial | undefined)?.map; if (map) map.dispose();
      });
      (old.background as THREE.Texture | null)?.dispose?.();
      oldSim.world.free();
    }
    document.body.classList.toggle('town', this.inTown);
    for (const [id, town] of [['btn-load', false], ['btn-reset', false], ['money', true]] as const) document.getElementById(id)!.hidden = this.inTown !== town;
  }

  async start(level: 'town' | 'track') { this.running = true; await this.enter(level); }

  private async enter(level: 'town' | 'track') {
    this.input.enabled = false; hide('board'); hide('result');
    if (this.sim.level.name !== level) this.build(await Simulation.create((Math.random() * 1e9) | 0, level));
    this.phase = 'idle';
    if (level === 'track') { this.reset(0); this.input.enabled = true; }
    else { this.sim.toDepot(); this.refresh(); this.openBoard(); }
  }

  /** Teststrecke neu starten */
  reset(load = this.sim.loadIndex) {
    this.sim.reset(load);
    document.getElementById('load-name')!.textContent = LOADS[load].name;
    this.refresh();
  }
  /** Ansicht an eine neue Ladung anpassen */
  private refresh() {
    this.sim.drainEvents();
    for (const v of this.pkgViews) this.scene.remove(v.root);
    this.pkgViews = this.sim.packages.list.map(p => new PackageView(p));
    for (const v of this.pkgViews) this.scene.add(v.root);
    this.hud.setCargo(this.sim.packages.list);
    this.wasEmpty = true; this.phase = this.sim.delivery.phase; this.acc = 0;
    this.cam.snap(this.sim.van);
  }

  private money() { const e = document.getElementById('money')!; e.querySelector('b')!.textContent = `${this.save.data.money} €`; e.classList.remove('bonk'); void e.offsetWidth; e.classList.add('bonk'); }
  private openBoard() { this.input.release(); this.input.enabled = false; showBoard(this.save, j => this.begin(j)); }
  private closeBoard() { hide('board'); this.input.enabled = true; }
  begin(job: Job) {
    hide('board'); hide('result');
    this.sim.startJob(job); this.refresh(); this.input.enabled = true;
  }
  private togglePause() {
    if (!this.running || isOpen('board') || isOpen('result')) return;
    this.paused = !this.paused; this.input.release(); this.input.enabled = !this.paused;
    if (this.paused) showPause(this.inTown, this.sim.delivery.phase !== 'idle'); else hide('pause');
  }
  private get atDepot() { const v = this.sim.van; return this.inTown && this.sim.delivery.phase === 'idle' && v.speed < 1.5 && inRect(PLACES.depot.pad, v.pos.x, v.pos.z, 1); }
  private confirm() {
    if (this.sim.delivery.needsConfirm) this.sim.delivery.deliver();
    else if (this.atDepot && !isOpen('board')) this.openBoard();
  }

  private pick() {
    const n = this.sim.packages.pickUp();
    if (n) this.comic.say('HAU RUCK!', this.sim.van.pos.clone().setY(3), this.time, { size: 66, bg: '#1fb8a6', importance: 2 });
  }

  private resize() {
    this.w = innerWidth; this.h = innerHeight;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(this.w, this.h, false);
    this.cam.resize(this.w, this.h);
  }

  /** Senkt die Auflösung, wenn das Gerät nicht mitkommt */
  private adapt(dt: number) {
    if (dt > 0.2) return;
    this.frames++; this.frameTime += dt;
    if (this.frames < 45) return;
    const avg = this.frameTime / this.frames; this.frames = 0; this.frameTime = 0;
    if (avg > 1 / 48 && this.ratio > 0.9) { this.ratio = Math.max(0.85, this.ratio * 0.85); this.resize(); }
  }

  private frame(ms: number) {
    const now = ms / 1000, dt = Math.min(now - this.last, 0.25); this.last = now;
    if (dt <= 0) return;
    if (this.running) this.adapt(dt);
    if (!this.paused) this.advance(Math.min(dt, MAX_STEPS * STEP));
    this.renderer.render(this.scene, this.cam.camera);
  }

  /** Simulation und Optik um dt weiterdrehen (ohne Rendern) */
  advance(dt: number) {
    const sim = this.sim, input = this.input.read();
    this.time += dt; this.acc += dt;
    while (this.acc >= STEP) { sim.step(input); this.acc -= STEP; }
    for (const e of sim.drainEvents()) this.onEvent(e);
    const a = this.acc / STEP;
    this.vanView.update(a, dt, input.brake > 0 && !sim.van.reversing, input.throttle, this.time);
    for (const v of this.pkgViews) v.update(a, dt);
    this.levelView.update(a, dt, this.time);
    this.story(dt);
    this.dust(dt, input.throttle);
    this.puffs.update(dt);
    const p = this.vanView.root.position;
    this.cam.update(sim.van, p, dt, this.time);
    this.cam.camera.updateMatrixWorld();
    // Schatten folgen dem Wagen, auf Texel gerastert gegen Flimmern
    const g = 52 / 1536 * 4, sx = Math.round((p.x + sim.van.fwd.x * 8) / g) * g, sz = Math.round((p.z + sim.van.fwd.z * 8) / g) * g;
    this.sun.target.position.set(sx, 0, sz); this.sun.position.set(sx + 17, 38, sz - 13);
    this.comic.update(this.time, this.cam.camera, this.w, this.h);
    this.hud.update(sim.packages.list, Math.abs(sim.van.forwardSpeed) * 3.6, this.cam.camera, this.w, this.h);
  }

  /** Auftrag, Wegweiser und Hinweise */
  private story(dt: number) {
    const sim = this.sim, d = sim.delivery, hud = this.hud, live = this.input.enabled;
    const pick = live && !d.locked && sim.packages.canPickUp();
    hud.show('btn-pick', pick); hud.show('btn-deliver', live && d.needsConfirm); hud.show('btn-jobs', live && this.atDepot);
    if (!this.inTown) { hud.show('job', false); hud.hint(''); return; }
    const view = this.levelView as TownView;
    const target: PlaceId | null = d.phase === 'driving' || d.phase === 'unloading' ? d.job!.to : d.phase === 'idle' && live && !this.atDepot ? 'depot' : null;
    view.updateTown(dt, this.time, target, d.phase === 'unloading' || (d.phase === 'done' && d.result!.stars > 0));
    hud.job(d, view.distance);
    const allBroken = d.phase === 'driving' && sim.packages.list.every(p => p.broken);
    hud.hint(!live ? '' : allBroken ? 'Alles Schrott …' : d.phase === 'driving' && d.aboard === 0 && d.missing > 0 ? 'Ladefläche leer! Sammle die Pakete ein.'
      : d.needsConfirm ? `${d.missing === 1 ? 'Ein Paket liegt' : d.missing + ' Pakete liegen'} noch unterwegs.` : d.phase === 'idle' && !this.atDepot ? 'Neue Aufträge gibt es im Depot.' : '');
    if (d.phase !== this.phase) {
      const van = sim.van.pos.clone().setY(3.2);
      if (d.phase === 'driving') this.comic.say('LOS GEHT’S!', van, this.time, { size: 84, importance: 2, dur: 1.1 });
      if (d.phase === 'unloading') this.comic.say('ANGEKOMMEN!', van, this.time, { size: 78, bg: '#6fd143', importance: 2, dur: 1.2 });
      if (d.phase === 'done') {
        const r = d.result!, best = this.save.record(d.job!.id, r.stars, r.time, r.total);
        this.input.release(); this.input.enabled = false; this.money(); hud.hint('');
        showResult(d.job!, r, best);
      }
      this.phase = d.phase;
    }
    // Ticken als Comic-Wort, wenn es eng wird
    const hot = sim.packages.ticking ? sim.packages.list.filter(p => p.fuse !== null && p.fuse < 10).sort((a, b) => a.fuse! - b.fuse!)[0] : undefined;
    if (hot && this.time - this.lastTick > 1) { this.lastTick = this.time; this.comic.say(['TICK!', 'TACK!'], hot.tracked.cur.p.clone().setY(hot.tracked.cur.p.y + 1), this.time, { size: 46, bg: '#f0412f', dur: 0.6 }); }
  }

  private tmp = new THREE.Vector3();
  private dust(dt: number, throttle: number) {
    const van = this.sim.van;
    this.puffTimer -= dt; this.exhaustTimer -= dt;
    if (this.puffTimer <= 0) {
      for (const w of van.wheels) {
        if (!w.grounded || w.front) continue;
        this.tmp.copy(w.mount).setY(w.mount.y - w.len - 0.3); van.toWorld(this.tmp, this.tmp);
        const off = this.sim.level.isOffroad(this.tmp.x, this.tmp.z) && van.speed > 4;
        if (w.slip > 0.25 || off) { this.puffs.emit(this.tmp, 1, off ? 0.5 : 0.7, 0.8, 1.2); this.puffTimer = 0.07; }
      }
    }
    if (this.exhaustTimer <= 0) {
      this.exhaustTimer = throttle > 0 && van.speed < 12 ? 0.13 : 0.5;
      this.puffs.emit(van.toWorld(this.vanView.exhaust, this.tmp), 1, throttle > 0 ? 0.42 : 0.24, 0.4, 0.8, 0.7);
    }
  }

  private onEvent(e: SimEvent) {
    const c = this.comic, t = this.time, pkg = 'id' in e ? this.sim.packages.list.find(p => p.id === e.id) : undefined;
    if (!this.running && e.type !== 'packageLoaded') return;
    const above = e.pos.clone(); above.y += 0.9;
    switch (e.type) {
      case 'vanHit':
        this.cam.shake(Math.min(0.75, e.speed / 9)); this.vanView.jolt(Math.min(1.4, e.speed / 6));
        this.puffs.emit(e.pos, 4, 0.8, 3);
        if (e.speed > 1.6) c.say(e.speed > 5 ? ['RUMMS!', 'KRAWUMM!', 'BÄÄÄM!'] : ['BONK!', 'RUMMS!', 'DOTZ!'], above, t, { size: Math.min(110, 58 + e.speed * 6), bg: '#f0412f', importance: 2 });
        break;
      case 'vanLand':
        if (e.speed < 1.5) break;
        this.cam.shake(Math.min(0.7, e.speed / 9)); this.vanView.jolt(Math.min(1.5, e.speed / 5));
        this.puffs.emit(above.setY(0.2), 8, 1, 4.5, 1);
        c.say(['RUMMS!', 'WUMMS!'], e.pos.clone().setY(2.6), t, { size: 90, importance: 2 });
        break;
      case 'pothole':
        this.cam.shake(Math.min(0.32, e.speed / 40)); this.vanView.jolt(Math.min(0.9, e.speed / 14));
        if (e.speed > 7) { this.puffs.emit(e.pos, 2, 0.45, 2); c.say(['KLONK!', 'RUMPEL!', 'SCHEPPER!'], above, t, { size: 46, bg: '#8d88a6', importance: 0 }); }
        break;
      case 'packageHit':
        if (pkg && e.damage > 0) this.hud.bonk(e.id);
        this.puffs.emit(e.pos, 2, 0.4, 1.6);
        if (pkg && !pkg.broken) {
          if (pkg.spec.kind === 'bouncy') c.say(['BOING!', 'DOING!'], above, t, { size: 56, bg: '#ff5fa2' });
          else if (pkg.spec.kind === 'fragile') c.say(['KLIRR!', 'KNACKS!'], above, t, { size: 56, bg: '#6fd3ff' });
          else if (pkg.spec.kind === 'heavy') c.say(['DONG!', 'WUMMS!'], above, t, { size: 64, bg: '#6b7389' });
          else c.say(['PLUMPS!', 'BUMM!', 'KNUFF!'], above, t, { size: 52, bg: '#dca564' });
        }
        break;
      case 'packageBroken':
        this.hud.bonk(e.id); this.puffs.emit(e.pos, 6, 0.7, 3);
        c.say(pkg?.spec.kind === 'fragile' ? 'KLIRRRR!' : 'KRACKS!', above, t, { size: 70, bg: '#f0412f', dur: 1.1 });
        break;
      case 'packageHop':
        if (pkg && this.sim.van.pos.distanceTo(e.pos) < 14) c.say('BOING!', above, t, { size: 38, bg: '#ff5fa2', importance: 0, dur: 0.7 });
        break;
      case 'packageLost':
        this.hud.bonk(e.id);
        c.say(['HOPPLA!', 'OH NEIN!', 'TSCHÜSS!'], above, t, { size: 66, bg: '#ffd02e', importance: 2, dur: 1.2 });
        break;
      case 'packageLoaded':
        this.hud.bonk(e.id); this.vanView.jolt(pkg?.spec.kind === 'heavy' ? 0.8 : 0.25);
        this.puffs.emit(e.pos, 2, 0.4, 1.5);
        if (this.running && this.wasEmpty) { this.wasEmpty = false; c.say('PLUMPS!', above, t, { size: 56, bg: '#dca564' }); }
        break;
      case 'propHit':
        this.puffs.emit(e.pos, 2, 0.4, 2);
        c.say(['PLOPP!', 'PENG!', 'ZACK!'], above, t, { size: 48, bg: '#ffd02e' });
        break;
      case 'packageDelivered':
        this.hud.bonk(e.id); this.puffs.emit(e.pos, 4, 0.6, 2);
        c.say(pkg?.broken ? ['HMPF!', 'OJE!'] : ['DANKE!', 'JUHU!', 'HURRA!'], above, t, { size: 56, bg: pkg?.broken ? '#8d88a6' : '#6fd143' });
        break;
      case 'explosion':
        this.cam.shake(1); this.vanView.jolt(1.6); this.hud.bonk(e.id);
        this.puffs.emit(e.pos, 22, 1.9, 7, 5, 0.9);
        c.say('KABUMM!', above, t, { size: 124, bg: '#f0412f', fg: '#ffd02e', importance: 2, dur: 1.5 });
        break;
      case 'splash':
        this.puffs.emit(e.pos, e.big ? 14 : 5, e.big ? 1.2 : 0.6, e.big ? 4 : 2, 5, 0.8);
        c.say(['PLATSCH!', 'BLUBB!'], above, t, { size: e.big ? 96 : 56, bg: '#2f8dff', importance: 2 });
        break;
      case 'gooseHit':
        this.puffs.emit(e.pos.setY(0.8), 7, 0.4, 2.6, 2.5); this.vanView.jolt(0.4);
        c.say(['HONK!!', 'NAAAK!'], above, t, { size: 74, bg: '#fff', fg: '#ff7a1a', importance: 2 });
        break;
      case 'gooseScare':
        this.puffs.emit(e.pos.setY(0.6), 1, 0.3, 1.2); c.say(['SCHNATTER!', 'NAK NAK!', 'HONK!'], above, t, { size: 44, bg: '#fff', fg: '#ff7a1a', importance: 0 });
        break;
      case 'righted':
        this.cam.snap(this.sim.van);
        c.say('UFF!', e.pos.clone().setY(3), t, { size: 80, bg: '#1fb8a6', importance: 2 });
        break;
    }
  }

  private sky() {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d')!;
    // harte Farbstufen statt Verlauf, passend zum Cel-Look
    [['#2f9dff', 0], ['#4fb4ff', 70], ['#7fd0ff', 118], ['#b9e8ff', 158]].forEach(([col, y]) => { g.fillStyle = col as string; g.fillRect(0, y as number, 4, 256); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
}
