import { STEP } from './tuning';
import { inRect } from './level';
import { Job, JobResult, rate } from './jobs';
import { PLACES, Place } from './town';
import type { PackageManager } from './packages';
import type { Van } from './van';

export type Phase = 'idle' | 'loading' | 'driving' | 'unloading' | 'done';

/** Ablauf eines Auftrags: beladen, fahren, abliefern, bewerten */
export class Delivery {
  phase: Phase = 'idle';
  job: Job | null = null;
  time = 0;
  geese = 0;
  result: JobResult | null = null;
  private wait = 0;

  constructor(private van: Van, private packages: PackageManager) {}

  get target(): Place | null { return this.job ? PLACES[this.job.to] : null; }
  /** Wagen muss stehen bleiben */
  get locked() { return this.phase === 'loading' || this.phase === 'unloading' || this.phase === 'done'; }

  start(job: Job) {
    this.job = job; this.phase = 'loading'; this.time = 0; this.geese = 0; this.wait = 0; this.result = null;
    this.packages.ticking = false;
    this.packages.load(job.items, job.fuse);
  }
  cancel() { this.job = null; this.phase = 'idle'; this.result = null; this.packages.clear(); }

  /** Steht der Wagen auf der Fläche des Kunden? */
  get atTarget() {
    const t = this.target;
    return this.phase === 'driving' && !!t && inRect(t.pad, this.van.pos.x, this.van.pos.z, 0.6);
  }
  get missing() { return this.packages.list.filter(p => !p.broken && p.state === 'loose').length; }
  get aboard() { return this.packages.list.filter(p => p.state === 'loaded').length; }
  /** Es fehlt noch etwas Heiles: Dann entscheidet der Spieler selbst */
  get needsConfirm() { return this.atTarget && this.van.speed < 1.2 && this.missing > 0 && this.aboard > 0; }

  deliver() {
    if (!this.atTarget || this.van.speed > 1.5) return false;
    this.phase = 'unloading'; this.wait = 0; this.packages.ticking = false;
    this.packages.deliver(this.target!.door);
    return true;
  }

  postStep() {
    const list = this.packages.list;
    if (this.phase === 'loading') {
      this.wait = list.every(p => p.state === 'loaded') ? this.wait + STEP : 0;
      if (this.wait > 0.45) { this.phase = 'driving'; this.wait = 0; this.packages.ticking = true; }
    } else if (this.phase === 'driving') {
      this.time += STEP;
      if (list.every(p => p.broken)) {
        this.wait += STEP;
        if (this.wait > 1.8) this.finish();
      } else if (this.atTarget && this.van.speed < 1.2 && this.missing === 0 && this.aboard > 0) {
        this.wait += STEP;
        if (this.wait > 0.3) this.deliver();
      } else this.wait = 0;
    } else if (this.phase === 'unloading') {
      this.wait = list.some(p => p.state === 'flying') ? 0 : this.wait + STEP;
      if (this.wait > 0.7) this.finish();
    }
  }

  private finish() {
    this.packages.ticking = false;
    this.result = rate(this.job!, this.time, this.packages.list.map(p => ({ kind: p.spec.kind, delivered: p.state === 'delivered', health: p.health })), this.geese);
    this.phase = 'done';
  }
}
