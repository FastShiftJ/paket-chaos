import * as THREE from 'three';
import type { Twist } from '../sim/jobs';

const N = 340, BOX = new THREE.Vector3(34, 17, 34);

/** Lichtkegel auf der Straße: außen und in der Ferne dunkel, additiv über den Boden gelegt */
function beam() {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], tint = new THREE.Color('#ffdf8a'), W = 8, L = 7;
  for (let i = 0; i <= L; i++) for (let j = 0; j <= W; j++) {
    const t = i / L, u = (j / W) * 2 - 1, k = 0.62 * (1 - t) ** 0.8 * (1 - u * u) * Math.min(1, t * 5 + 0.35);
    pos.push(u * (1.3 + t * 5.4), -0.36, 2.1 + t * 19); col.push(tint.r * k, tint.g * k, tint.b * k);
    if (i < L && j < W) { const a = i * (W + 1) + j, b = a + W + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
}

/** Regen, Windstreifen und Nachtlicht */
export class Weather {
  rain = false; night = false; storm = false;
  private drops: THREE.InstancedMesh; private streaks: THREE.InstancedMesh;
  private at: THREE.Vector3[] = [];
  private lamp = new THREE.SpotLight('#ffe9b0', 0, 46, 0.52, 0.35, 0);
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private one = new THREE.Vector3(1, 1, 1); private v = new THREE.Vector3(); private fall = new THREE.Vector3(); private dir = new THREE.Vector3(1, 0, 0);
  private beam = beam();
  constructor(private scene: THREE.Scene, private hemi: THREE.HemisphereLight, private sun: THREE.DirectionalLight) {
    const make = (g: THREE.BufferGeometry, color: string, opacity: number, n: number) => {
      const i = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), n); i.frustumCulled = false; i.visible = false; scene.add(i); return i;
    };
    this.drops = make(new THREE.BoxGeometry(0.035, 0.85, 0.035), '#d9f1ff', 0.62, N);
    this.streaks = make(new THREE.BoxGeometry(3.4, 0.05, 0.05), '#ffffff', 0, 60);
    for (let i = 0; i < N; i++) this.at.push(new THREE.Vector3(Math.random(), Math.random(), Math.random()));
  }
  set(twists: Twist[]) {
    this.rain = twists.includes('regen'); this.night = twists.includes('nacht'); this.storm = twists.includes('sturm');
    this.drops.visible = this.rain; this.streaks.visible = this.storm;
    const grey = this.rain || this.storm;
    this.hemi.color.set(this.night ? '#8f9dff' : grey ? '#dfe8f5' : '#ffffff'); this.hemi.groundColor.set(this.night ? '#4a4580' : grey ? '#c9cbd8' : '#ffe2c4'); this.hemi.intensity = this.night ? 0.85 : grey ? 1.3 : 1.45;
    this.sun.color.set(this.night ? '#a9b8ff' : grey ? '#e6edf5' : '#fff4de'); this.sun.intensity = this.night ? 0.75 : grey ? 1.6 : 2.5;
    // Scheinwerfer nur nachts in der Szene: Jede Lampe kostet Rechenzeit
    if (this.night) { this.lamp.intensity = 5; this.scene.add(this.lamp, this.lamp.target, this.beam); } else this.scene.remove(this.lamp, this.lamp.target, this.beam);
  }
  /** Farbstufen des Himmels von oben nach unten */
  get sky() { return this.night ? ['#171a4a', '#22276a', '#30378a', '#4a4fa8'] : this.rain || this.storm ? ['#6f8fb5', '#86a5c6', '#a0bcd6', '#bfd3e4'] : ['#2f9dff', '#4fb4ff', '#7fd0ff', '#b9e8ff']; }

  update(dt: number, cam: THREE.Vector3, van: THREE.Object3D, gust: THREE.Vector3) {
    if (this.night) {
      this.lamp.position.set(0, 1.5, 2.2).applyMatrix4(van.matrixWorld); this.lamp.target.position.set(0, -0.6, 17).applyMatrix4(van.matrixWorld);
      this.beam.position.copy(van.position); this.beam.quaternion.copy(van.quaternion);
    }
    const wrap = (v: number, s: number) => ((v % s) + s) % s;
    if (this.rain) {
      this.q.setFromUnitVectors(this.v.set(0, 1, 0), this.fall.set(-gust.x * 2.4 - 1.5, 26, -gust.z * 2.4).normalize());
      for (let i = 0; i < N; i++) {
        const p = this.at[i]; p.y -= dt * 26 / BOX.y; p.x += dt * (gust.x * 2.4 + 1.5) / BOX.x; p.z += dt * gust.z * 2.4 / BOX.z;
        this.v.set(cam.x - BOX.x / 2 + wrap(p.x * BOX.x - cam.x, BOX.x), cam.y - 9 + wrap(p.y * BOX.y - cam.y, BOX.y), cam.z - BOX.z / 2 + wrap(p.z * BOX.z - cam.z, BOX.z));
        this.drops.setMatrixAt(i, this.m.compose(this.v, this.q, this.one));
      }
      this.drops.instanceMatrix.needsUpdate = true;
    }
    if (this.storm) {
      const f = Math.min(1, gust.length() / 3.5), mat = this.streaks.material as THREE.MeshBasicMaterial; mat.opacity = f * 0.75;
      if (f > 0.02) this.dir.copy(gust).normalize();
      this.q.setFromUnitVectors(this.v.set(1, 0, 0), this.dir);
      for (let i = 0; i < 60; i++) {
        const p = this.at[i]; if (!this.rain) { p.x += this.dir.x * dt * 30 / BOX.x; p.z += this.dir.z * dt * 30 / BOX.z; }
        this.v.set(van.position.x - BOX.x / 2 + wrap(p.x * BOX.x - van.position.x, BOX.x), 0.4 + wrap(p.y * 5 + i * 0.37, 4.5), van.position.z - BOX.z / 2 + wrap(p.z * BOX.z - van.position.z, BOX.z));
        this.streaks.setMatrixAt(i, this.m.compose(this.v, this.q, this.one));
      }
      this.streaks.instanceMatrix.needsUpdate = true;
    }
  }
}
