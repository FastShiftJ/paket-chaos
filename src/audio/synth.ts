/** Kleiner Geräuschbaukasten: alles entsteht aus Schwingungen und Rauschen, keine Dateien. */
interface Tone { f: number; to?: number; dur: number; type?: OscillatorType; vol?: number; at?: number; attack?: number; vib?: number; vibF?: number; lp?: number }
interface Noise { f: number; to?: number; q?: number; dur: number; type?: BiquadFilterType; vol?: number; at?: number; attack?: number }

export class Synth {
  private rush: AudioBuffer;
  /** gerade klingende Stimmen, begrenzt die Last bei großem Durcheinander */
  voices = 0;
  constructor(readonly ctx: BaseAudioContext, readonly out: AudioNode) {
    this.rush = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.rush.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  noiseLoop() { const n = this.ctx.createBufferSource(); n.buffer = this.rush; n.loop = true; return n; }

  private env(t: number, dur: number, vol: number, attack: number, out: AudioNode) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.01));
    g.connect(out); return g;
  }
  private run(src: AudioScheduledSourceNode, t: number, dur: number, nodes: AudioNode[]) {
    this.voices++; src.start(t); src.stop(t + dur + 0.02);
    src.onended = () => { this.voices--; for (const n of nodes) n.disconnect(); };
  }
  tone(o: Tone, out = this.out, when = this.ctx.currentTime) {
    const t = when + (o.at ?? 0), osc = this.ctx.createOscillator(), g = this.env(t, o.dur, o.vol ?? 0.3, o.attack ?? 0.004, out), nodes: AudioNode[] = [osc, g];
    osc.type = o.type ?? 'sine'; osc.frequency.setValueAtTime(o.f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    if (o.vib) {
      const l = this.ctx.createOscillator(), a = this.ctx.createGain(); l.frequency.value = o.vibF ?? 6; a.gain.value = o.f * o.vib;
      l.connect(a).connect(osc.frequency); l.start(t); l.stop(t + o.dur + 0.02); nodes.push(l, a);
    }
    if (o.lp) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; osc.connect(f).connect(g); nodes.push(f); } else osc.connect(g);
    this.run(osc, t, o.dur, nodes);
  }
  noise(o: Noise, out = this.out, when = this.ctx.currentTime) {
    const t = when + (o.at ?? 0), src = this.noiseLoop(), f = this.ctx.createBiquadFilter(), g = this.env(t, o.dur, o.vol ?? 0.3, o.attack ?? 0.003, out);
    f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 1; f.frequency.setValueAtTime(o.f, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    src.connect(f).connect(g); this.run(src, t, o.dur, [src, f, g]);
  }
}

const r = (a: number, b: number) => a + Math.random() * (b - a);
/** k = Stärke 0 bis 1 */
type Fx = (s: Synth, out: AudioNode, k: number) => void;
const honk = (s: Synth, o: AudioNode, at: number, vol: number, f = r(330, 420)) => {
  s.tone({ f: f * 0.8, to: f, dur: 0.07, type: 'sawtooth', vol, at, lp: 1700 }, o);
  s.tone({ f, to: f * 0.62, dur: 0.17, type: 'sawtooth', vol, at: at + 0.06, lp: 1500, vib: 0.05, vibF: 34 }, o);
  s.noise({ f: 1100, q: 4, dur: 0.18, vol: vol * 0.7, at: at + 0.03 }, o);
};

export const FX = {
  rumms: (s, o, k) => { s.tone({ f: 150, to: 38, dur: 0.28 + k * 0.15, vol: 0.4 + k * 0.3 }, o); s.noise({ type: 'lowpass', f: 2600, to: 250, dur: 0.22, vol: 0.3 + k * 0.35 }, o); s.noise({ f: 3200, q: 5, dur: 0.12, vol: 0.25 * k, at: 0.03 }, o); for (let i = 0; i < 3; i++) s.tone({ f: r(500, 1500), dur: 0.12, type: 'square', vol: 0.04 + 0.05 * k, at: 0.02 + i * r(0.03, 0.06) }, o); },
  klonk: (s, o, k) => { s.tone({ f: r(95, 120), to: 55, dur: 0.13, vol: 0.25 + k * 0.3 }, o); s.tone({ f: r(620, 780), dur: 0.09, type: 'triangle', vol: 0.09 + 0.1 * k }, o); s.tone({ f: r(1100, 1500), dur: 0.06, type: 'square', vol: 0.03, at: 0.05 }, o); },
  plumps: (s, o, k) => { s.tone({ f: r(170, 210), to: 75, dur: 0.14, vol: 0.3 + k * 0.3 }, o); s.noise({ type: 'lowpass', f: 900, dur: 0.09, vol: 0.2 + k * 0.2 }, o); },
  boing: (s, o, k) => { const f = r(150, 210); s.tone({ f, to: f * 2.6, dur: 0.36, type: 'triangle', vol: 0.2 + k * 0.2, vib: 0.22, vibF: 21 }, o); },
  klirr: (s, o, k) => { for (let i = 0; i < 4; i++) s.tone({ f: r(2100, 5200), dur: r(0.12, 0.3), vol: 0.07 + 0.06 * k, at: i * 0.018 }, o); s.noise({ type: 'highpass', f: 4500, dur: 0.07, vol: 0.12 }, o); },
  scherben: (s, o) => { s.noise({ type: 'highpass', f: 3000, dur: 0.35, vol: 0.3 }, o); for (let i = 0; i < 10; i++) s.tone({ f: r(1900, 6200), dur: r(0.1, 0.4), vol: 0.08, at: r(0, 0.3) }, o); },
  dong: (s, o, k) => { const f = r(120, 150); for (const [m, v] of [[1, 0.4], [2.76, 0.16], [5.4, 0.08]]) s.tone({ f: f * m, dur: 0.6 / m + 0.2, vol: v * (0.5 + k * 0.5) }, o); s.noise({ type: 'lowpass', f: 700, dur: 0.1, vol: 0.3 }, o); },
  krach: (s, o) => { for (let i = 0; i < 5; i++) s.noise({ f: r(500, 1900), q: 2, dur: 0.07, vol: 0.4, at: i * r(0.02, 0.05) }, o); s.tone({ f: 200, to: 60, dur: 0.2, vol: 0.35 }, o); },
  hoppla: (s, o) => s.tone({ f: 1050, to: 260, dur: 0.5, type: 'triangle', vol: 0.24, vib: 0.03, vibF: 9 }, o),
  hauruck: (s, o) => { s.tone({ f: 260, to: 880, dur: 0.24, type: 'triangle', vol: 0.24 }, o); s.noise({ f: 700, to: 2600, dur: 0.2, vol: 0.12 }, o); },
  plopp: (s, o) => { s.tone({ f: r(420, 520), to: 1100, dur: 0.06, vol: 0.28 }, o); s.noise({ f: 1700, q: 2, dur: 0.07, vol: 0.2, at: 0.02 }, o); },
  danke: (s, o) => { const f = r(0.95, 1.08) * 520; s.tone({ f, dur: 0.11, type: 'triangle', vol: 0.22 }, o); s.tone({ f: f * 1.5, dur: 0.2, type: 'triangle', vol: 0.22, at: 0.08 }, o); },
  hmpf: (s, o) => s.tone({ f: 190, to: 110, dur: 0.3, type: 'sawtooth', vol: 0.18, lp: 700 }, o),
  boom: (s, o) => { s.tone({ f: 120, to: 26, dur: 0.9, vol: 0.7 }, o); s.noise({ type: 'lowpass', f: 5200, to: 90, dur: 1.1, vol: 0.55 }, o); s.noise({ f: 900, to: 200, dur: 0.5, vol: 0.35, at: 0.08 }, o); },
  splash: (s, o, k) => { s.noise({ f: 700, to: 2600, q: 0.8, dur: 0.18, vol: 0.3 + k * 0.3 }, o); s.noise({ f: 2400, to: 500, q: 0.8, dur: 0.55, vol: 0.2 + k * 0.25, at: 0.1 }, o); for (let i = 0; i < 6; i++) { const f = r(280, 700); s.tone({ f, to: f * 1.9, dur: 0.09, vol: 0.12, at: r(0.2, 0.8) }, o); } },
  honk: (s, o) => { honk(s, o, 0, 0.34); honk(s, o, 0.24, 0.3); },
  schnatter: (s, o) => { for (let i = 0; i < 3; i++) honk(s, o, i * r(0.13, 0.18), 0.1, r(420, 560)); },
  uff: (s, o) => { s.tone({ f: 180, to: 420, dur: 0.22, type: 'triangle', vol: 0.25 }, o); s.noise({ type: 'lowpass', f: 1200, to: 300, dur: 0.3, vol: 0.18, at: 0.1 }, o); },
  tick: (s, o, k) => { s.tone({ f: 1900, dur: 0.035, type: 'square', vol: 0.06 + k * 0.1 }, o); s.noise({ f: 4200, q: 4, dur: 0.03, vol: 0.12 }, o); },
  tack: (s, o, k) => { s.tone({ f: 1350, dur: 0.035, type: 'square', vol: 0.06 + k * 0.1 }, o); s.noise({ f: 2900, q: 4, dur: 0.03, vol: 0.12 }, o); },
  piep: (s, o) => s.tone({ f: 1040, dur: 0.28, type: 'square', vol: 0.05, lp: 2400 }, o),
  klick: (s, o) => { s.tone({ f: 420, to: 760, dur: 0.06, type: 'triangle', vol: 0.22 }, o); },
  los: (s, o) => [392, 523, 659, 784].forEach((f, i) => s.tone({ f, dur: i === 3 ? 0.4 : 0.12, type: 'square', vol: 0.12, at: i * 0.085, lp: 2600 }, o)),
  kasse: (s, o) => { s.noise({ type: 'highpass', f: 3500, dur: 0.06, vol: 0.2 }, o); s.tone({ f: 1318, dur: 0.12, vol: 0.2, at: 0.05 }, o); s.tone({ f: 1760, dur: 0.6, vol: 0.24, at: 0.12 }, o); s.tone({ f: 3520, dur: 0.4, vol: 0.06, at: 0.12 }, o); },
  /** k = Nummer des Sterns / 3 */
  stern: (s, o, k) => { const f = 523 * [1, 1.26, 1.5, 2][Math.round(k * 3)]; s.tone({ f, dur: 0.5, type: 'triangle', vol: 0.28 }, o); s.tone({ f: f * 2, dur: 0.35, vol: 0.12, at: 0.02 }, o); s.noise({ type: 'highpass', f: 6000, dur: 0.2, vol: 0.06 }, o); },
  jubel: (s, o) => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { s.tone({ f, dur: i === 5 ? 0.7 : 0.14, type: 'square', vol: 0.1, at: i * 0.11, lp: 3000 }, o); s.tone({ f: f / 2, dur: i === 5 ? 0.7 : 0.14, type: 'triangle', vol: 0.16, at: i * 0.11 }, o); }),
  schade: (s, o) => [311, 293, 277, 233].forEach((f, i) => s.tone({ f, dur: i === 3 ? 0.9 : 0.24, type: 'sawtooth', vol: 0.14, at: i * 0.27, lp: 900, vib: i === 3 ? 0.03 : 0 }, o)),
  boe: (s, o) => { s.noise({ f: 420, to: 950, q: 1.6, dur: 1.5, vol: 0.95, attack: 0.6 }, o); s.noise({ f: 1500, to: 700, q: 3, dur: 1.2, vol: 0.26, attack: 0.5, at: 0.15 }, o); },
  /** Werkstatt: Ratsche, Hammer, fertig */
  schraub: (s, o) => { for (let i = 0; i < 7; i++) s.noise({ f: 2600, q: 5, dur: 0.03, vol: 0.35, at: i * 0.045 }, o); s.tone({ f: 880, dur: 0.3, type: 'triangle', vol: 0.24, at: 0.4 }, o); s.tone({ f: 1318, dur: 0.5, type: 'triangle', vol: 0.2, at: 0.48 }, o); },
  spray: (s, o) => { s.noise({ type: 'highpass', f: 2500, to: 5000, dur: 0.55, vol: 0.25, attack: 0.05 }, o); s.tone({ f: 990, dur: 0.4, type: 'triangle', vol: 0.18, at: 0.5 }, o); },
} satisfies Record<string, Fx>;
export type FxName = keyof typeof FX;
