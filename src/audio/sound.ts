import { FX, FxName, Synth } from './synth';
import { Music } from './music';
import { clamp } from '../sim/world';

/** 0 = aus, 1 = leise, 2 = laut */
export type Volume = 0 | 1 | 2;
/** Mindestabstand gleicher Geräusche in Sekunden */
const GAP: Partial<Record<FxName, number>> = { klonk: 0.12, plumps: 0.07, boing: 0.12, klirr: 0.1, schnatter: 0.7, plopp: 0.05, rumms: 0.12, dong: 0.12, honk: 0.3 };

export interface EngineState { speed: number; top: number; throttle: number; slip: number; offroad: boolean; airborne: boolean; reversing: boolean; level: number }

export class Sound {
  private ctx: AudioContext | null = null;
  private synth!: Synth;
  private music!: Music;
  private fxBus!: GainNode; private musicBus!: GainNode; private duck!: BiquadFilterNode;
  private engine!: { a: OscillatorNode; b: OscillatorNode; putt: OscillatorNode; filter: BiquadFilterNode; gain: GainNode; road: GainNode; roadF: BiquadFilterNode; skid: GainNode; rain: GainNode };
  private last = new Map<FxName, number>();
  private beep = 0;
  constructor(public fxVolume: Volume, public musicVolume: Volume) {
    // Browser erlauben Ton erst nach einer Berührung; iOS stoppt ihn nach Anrufen und App-Wechsel wieder
    const wake = () => { this.ensure(); if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined); };
    for (const t of ['pointerup', 'touchend', 'keydown', 'click']) addEventListener(t, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) void this.ctx.suspend().catch(() => undefined); else wake(); });
  }
  get state() { return this.ctx?.state ?? 'none'; }

  private ensure() {
    if (this.ctx) return;
    try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.connect(c.destination);
    this.fxBus = c.createGain(); this.fxBus.connect(comp);
    this.musicBus = c.createGain(); this.duck = c.createBiquadFilter(); this.duck.type = 'lowpass'; this.duck.frequency.value = 900; this.duck.connect(this.musicBus).connect(comp);
    this.synth = new Synth(c, this.fxBus); this.music = new Music(this.synth, this.duck);
    const gain = c.createGain(), filter = c.createBiquadFilter(), a = c.createOscillator(), b = c.createOscillator(), putt = c.createOscillator(), puttG = c.createGain(), shake = c.createGain(), ag = c.createGain(), bg = c.createGain();
    a.type = 'sawtooth'; b.type = 'square'; putt.type = 'sawtooth'; filter.type = 'lowpass'; filter.Q.value = 3; gain.gain.value = 0; ag.gain.value = 0.5; bg.gain.value = 0.3; puttG.gain.value = 0.45; shake.gain.value = 0.6;
    a.connect(ag).connect(filter); b.connect(bg).connect(filter); putt.connect(puttG).connect(shake.gain); filter.connect(shake).connect(gain).connect(this.fxBus);
    const n = this.synth.noiseLoop(), roadF = c.createBiquadFilter(), road = c.createGain(), skidF = c.createBiquadFilter(), skid = c.createGain();
    roadF.type = 'lowpass'; roadF.frequency.value = 300; skidF.type = 'bandpass'; skidF.frequency.value = 1500; skidF.Q.value = 5; road.gain.value = skid.gain.value = 0;
    n.connect(roadF).connect(road).connect(this.fxBus); n.connect(skidF).connect(skid).connect(this.fxBus);
    const rain = c.createGain(), rainF = c.createBiquadFilter(); rain.gain.value = 0; rainF.type = 'highpass'; rainF.frequency.value = 2600; n.connect(rainF).connect(rain).connect(this.fxBus);
    for (const o of [a, b, putt, n]) o.start();
    this.engine = { a, b, putt, filter, gain, road, roadF, skid, rain };
    this.volumes();
  }
  volumes() {
    if (!this.ctx) return;
    this.fxBus.gain.setTargetAtTime([0, 0.32, 0.8][this.fxVolume], this.ctx.currentTime, 0.03);
    this.musicBus.gain.setTargetAtTime([0, 0.32, 0.7][this.musicVolume], this.ctx.currentTime, 0.05);
  }

  /** k: Stärke 0 bis 1, pan: -1 links bis 1 rechts, dist: Entfernung in Metern */
  play(name: FxName, k = 0.6, pan = 0, dist = 0) {
    const c = this.ctx; if (!c || c.state !== 'running' || !this.fxVolume || this.synth.voices > 70) return;
    const now = c.currentTime; if (now - (this.last.get(name) ?? -9) < (GAP[name] ?? 0.02)) return; this.last.set(name, now);
    const g = c.createGain(); g.gain.value = 1 / (1 + (Math.max(0, dist - 9) / 12) ** 2);
    if (g.gain.value < 0.03) return;
    const p = c.createStereoPanner(); p.pan.value = clamp(pan, -0.8, 0.8); g.connect(p).connect(this.fxBus);
    FX[name](this.synth, g, clamp(k, 0, 1));
    setTimeout(() => { g.disconnect(); p.disconnect(); }, 3000);
  }

  /** Jedes Bild. e = null: Motor aus (Menüs). */
  update(dt: number, e: EngineState | null, calm: boolean, hurry: boolean, rain = false) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t = c.currentTime, en = this.engine, set = (p: AudioParam, v: number, k = 0.05) => p.setTargetAtTime(v, t, k);
    this.duck.frequency.setTargetAtTime(calm ? 650 : 9000, t, 0.2);
    set(en.rain.gain, rain ? (calm ? 0.02 : 0.07) : 0, 0.3);
    this.music.tempo = hurry ? 1.22 : 1;
    if (this.musicVolume) this.music.update(t);
    if (!e) { set(en.gain.gain, 0); set(en.road.gain, 0); set(en.skid.gain, 0); return; }
    // vier gedachte Gänge: Drehzahl steigt, fällt beim Schalten und steigt wieder
    const v = Math.abs(e.speed), s = clamp(v / e.top, 0, 1) * 3.999, gear = Math.floor(s), rpm = clamp((gear ? 0.42 : 0.12) + (s - gear) * (gear ? 0.5 : 0.75) + e.throttle * 0.08 + (e.airborne ? 0.3 : 0), 0, 1.2);
    const f = (34 + rpm * 74) * (1 - e.level * 0.05);
    set(en.a.frequency, f, 0.07); set(en.b.frequency, f * 0.503, 0.07); set(en.putt.frequency, 7 + rpm * 21, 0.07);
    set(en.filter.frequency, 240 + rpm * 700 + e.throttle * 500 + e.level * 160, 0.08); set(en.gain.gain, 0.15 + rpm * 0.07 + e.throttle * 0.08);
    set(en.road.gain, e.airborne ? 0 : clamp(v / 26, 0, 0.7) * (e.offroad ? 0.7 : 0.28)); set(en.roadF.frequency, e.offroad ? 900 : 260 + v * 16);
    set(en.skid.gain, e.airborne ? 0 : clamp(e.slip - 0.15, 0, 0.6) * (e.offroad ? 0.1 : 0.5), 0.03);
    this.beep -= dt; if (e.reversing && this.beep <= 0) { this.beep = 0.75; this.play('piep'); }
  }
}
