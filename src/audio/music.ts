import type { Synth } from './synth';

/** Schunkelnde Endlosmusik: Hum-ta-Bass, Akkordeon und eine Melodie. 16 Takte zu 8 Achteln. */
const CHORDS = ['C', 'C', 'F', 'C', 'Am', 'D7', 'G7', 'G7', 'C', 'C', 'F', 'Fm', 'C', 'G7', 'C', 'C'] as const;
const NOTES: Record<string, { bass: [number, number]; pah: number[] }> = {
  C: { bass: [36, 43], pah: [60, 64, 67] }, F: { bass: [41, 36], pah: [60, 65, 69] }, Am: { bass: [45, 40], pah: [60, 64, 69] },
  D7: { bass: [38, 45], pah: [60, 62, 66] }, G7: { bass: [43, 38], pah: [59, 62, 65] }, Fm: { bass: [41, 36], pah: [60, 65, 68] },
};
// 0 = Pause bzw. Ton weiterklingen lassen
const TUNE = `67 0 64 67 72 0 67 0|76 0 74 72 67 0 0 0|69 0 65 69 72 0 69 0|67 0 0 64 67 0 0 0
69 0 71 72 76 0 72 0|74 0 72 69 66 0 69 0|71 0 74 0 79 0 77 0|76 74 71 0 67 0 0 0
67 0 64 67 72 0 67 0|76 0 74 72 67 0 0 0|69 0 72 0 77 0 76 74|72 0 68 0 65 0 0 0
76 0 72 0 67 0 64 0|65 67 69 71 74 0 71 0|72 0 67 0 76 0 74 0|72 0 0 0 0 0 67 0`.split(/[|\n]/).flatMap(b => b.trim().split(' ').map(Number));
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export class Music {
  private step = 0;
  private next = 0;
  /** 1 = normal; steigt, wenn ein Paket gleich hochgeht */
  tempo = 1;
  constructor(private s: Synth, private out: AudioNode) {}
  /** Regelmäßig aufrufen; plant die nächsten Achtel im Voraus ein */
  update(now: number, ahead = 0.22) {
    if (this.next < now - 0.3) this.next = now + 0.08;
    while (this.next < now + ahead) { this.eighth(this.next); this.step++; this.next += (60 / (126 * this.tempo) / 2) * (this.step % 2 ? 1.16 : 0.84); }
  }
  private eighth(t: number) {
    const s = this.s, o = this.out, i = this.step % 128, e = i % 8, round = Math.floor(this.step / 128) % 3, c = NOTES[CHORDS[Math.floor(i / 8)]];
    if (e === 0 || e === 4) { const f = hz(c.bass[e / 4]); s.tone({ f, dur: 0.3, type: 'triangle', vol: 0.42 }, o, t); s.tone({ f: f * 2, dur: 0.12, type: 'sine', vol: 0.12 }, o, t); }
    if (e === 2 || e === 6) { for (const n of c.pah) s.tone({ f: hz(n), dur: 0.13, type: 'sawtooth', vol: 0.05, attack: 0.012, lp: 1500 }, o, t); s.noise({ type: 'highpass', f: 5200, dur: 0.05, vol: 0.07 }, o, t); }
    if (e % 2 === 1) s.noise({ type: 'highpass', f: 8000, dur: 0.03, vol: 0.025 }, o, t);
    const n = TUNE[i]; if (!n || round === 1) return;
    let len = 1; while (len < 4 && TUNE[i + len] === 0) len++;
    const dur = len * 0.2;
    if (round === 0) s.tone({ f: hz(n), dur, type: 'square', vol: 0.085, attack: 0.015, lp: 1900, vib: len > 1 ? 0.008 : 0 }, o, t);
    else s.tone({ f: hz(n + 12), dur, type: 'sine', vol: 0.12, attack: 0.02, vib: 0.012, vibF: 5.5 }, o, t);
  }
}
