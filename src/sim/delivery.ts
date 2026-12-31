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
  /** Nummer des nächsten Kunden auf der Tour */
  stop = 0;
  geese = 0;
  result: JobResult | null = null;
  private wait = 0;

  constructor(private van: Van, private packages: PackageManager) {}

  get target(): Place | null { return this.job ? PLACES[this.job.stops[this.stop].to] : null; }
  /** Wagen muss stehen bleiben */
  get locked() { return this.phase === 'loading' || this.phase === 'unloading' || this.phase === 'done'; }

  start(job: Job) {
    this.job = job; this.phase = 'loading'; this.time = 0; this.stop = 0; this.geese = 0; this.wait = 0; this.result = null;
    this.packages.ticking = false;
    this.packages.load(job.items, job.fuse);
    let i = 0; job.stops.forEach((s, k) => s.items.forEach(() => { this.packages.list[i++].stop = k; }));
  }
  cancel() { this.job = null; this.phase = 'idle'; this.result = null; this.packages.clear(); }

  /** Steht der Wagen auf der Fläche des Kunden? */
  get atTarget() {
    const t = this.target;
    return this.phase === 'driving' && !!t && inRect(t.pad, this.van.pos.x, this.van.pos.z, 0.6);
  }
  /** Pakete für den nächsten Kunden */
  private get due() { return this.packages.list.filter(p => p.stop === this.stop); }
  get parcels() { return this.packages.list; }
  get missing() { return this.due.filter(p => !p.broken && p.state === 'loose').length; }
  get aboard() { return this.due.filter(p => p.state === 'loaded').length; }
  /** Es fehlt noch etwas Heiles: Dann entscheidet der Spieler selbst */
  get needsConfirm() { return this.atTarget && this.van.speed < 1.2 && this.missing > 0; }

  deliver() {
    if (!this.atTarget || this.van.speed > 1.5) return false;
    this.phase = 'unloading'; this.wait = 0; this.packages.ticking = false;
    this.packages.deliver(this.target!.door, this.stop);
    return true;
  }

  postStep() {
    const list = this.packages.list;
    if (this.phase === 'loading') {
      this.wait = list.every(p => p.state === 'loaded') ? this.wait + STEP : 0;
      if (this.wait > 0.45) { this.phase = 'driving'; this.wait = 0; this.packages.ticking = true; }
    } else if (this.phase === 'driving') {
      this.time += STEP;
      if (this.due.every(p => p.broken)) {
        // Für diesen Kunden ist nichts mehr zu retten: weiter zum nächsten oder Feierabend
        this.wait += STEP;
        if (this.wait > 1.8) { const n = this.next(); this.wait = 0; if (n < 0) this.finish(); else this.stop = n; }
      } else if (this.atTarget && this.van.speed < 1.2 && this.missing === 0 && this.aboard > 0) {
        this.wait += STEP;
        if (this.wait > 0.3) this.deliver();
      } else this.wait = 0;
    } else if (this.phase === 'unloading') {
      this.wait = list.some(p => p.state === 'flying') ? 0 : this.wait + STEP;
      if (this.wait > 0.7) {
        const n = this.next();
        if (n < 0) this.finish(); else { this.stop = n; this.phase = 'driving'; this.wait = 0; this.packages.ticking = true; }
      }
    }
  }

  /** Nächster Kunde, für den noch etwas Heiles unterwegs ist; -1 = Tour zu Ende */
  private next() { return this.job!.stops.findIndex((_, k) => k > this.stop && this.packages.list.some(p => p.stop === k && !p.broken)); }

  private finish() {
    this.packages.ticking = false;
    this.result = rate(this.job!, this.time, this.packages.list.map(p => ({ kind: p.spec.kind, delivered: p.state === 'delivered', health: p.health })), this.geese);
    this.phase = 'done';
  }
}
