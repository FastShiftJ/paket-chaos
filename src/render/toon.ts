import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const INK = '#15101c';
export const C = {
  orange: '#ff7a1a', orangeDark: '#d9540b', cream: '#fff1d6', yellow: '#ffd02e', red: '#f0412f',
  pink: '#ff5fa2', blue: '#2f8dff', sky: '#6fd3ff', teal: '#1fb8a6', green: '#6fd143', greenDark: '#3fa53c',
  asphalt: '#5d5a72', asphaltDark: '#494660', wood: '#d99a4e', woodDark: '#a9682f', metal: '#a9b4c9',
  metalDark: '#6b7389', white: '#ffffff', rust: '#a34a1f', cardboard: '#dca564', tape: '#f5dca8', glass: '#bff0ff',
};

const ramp = new THREE.DataTexture(new Uint8Array([95, 175, 255]), 3, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

/** Ein einziges Cel-Shading-Material für alles; Farben stecken in den Vertices. */
export const toonMaterial = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });

/** Outline: Rückseiten, entlang gemittelter Normalen aufgeblasen; auf dem Schirm etwa gleich dick. */
export const outlineMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { ink: { value: new THREE.Color(INK) }, k: { value: 0.0042 } },
  vertexShader: `
    attribute vec3 onormal;
    uniform float k;
    void main() {
      vec4 p = vec4(position, 1.0);
      vec3 n = onormal;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        n = mat3(instanceMatrix) * n;
      #endif
      vec4 mv = modelViewMatrix * p;
      n = normalize(mat3(modelViewMatrix) * n);
      mv.xyz += n * clamp(-mv.z * k, 0.022, 0.17);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform vec3 ink;
    void main() {
      gl_FragColor = vec4(ink, 1.0);
      #include <colorspace_fragment>
    }`,
});

/** Boden wird wie auf Papier gemalt: ohne Tiefenpuffer, in fester Reihenfolge. Kein Flimmern möglich. */
export function groundMaterial(color: string) {
  return new THREE.MeshLambertMaterial({ color, depthTest: false, depthWrite: false });
}
export function groundMesh(geo: THREE.BufferGeometry, color: string, order: number) {
  const m = new THREE.Mesh(geo, groundMaterial(color));
  m.renderOrder = -100 + order;
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  return m;
}

interface Place { p?: [number, number, number]; r?: [number, number, number]; s?: [number, number, number] | number }

/** Baukasten: Grundformen einfärben, platzieren und zu einer Geometrie verschmelzen. */
export class Shape {
  private parts: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: string, at: Place = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const s = at.s === undefined ? [1, 1, 1] : typeof at.s === 'number' ? [at.s, at.s, at.s] : at.s;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(at.p ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(at.r ?? [0, 0, 0]))),
      new THREE.Vector3(s[0], s[1], s[2]),
    );
    g.applyMatrix4(m);
    const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
    const c = new THREE.Color(color), col = new Float32Array(n * 3), on = new Float32Array(n * 3);
    const map = new Map<string, { sum: THREE.Vector3; seen: Set<string> }>();
    const keys: string[] = [];
    for (let i = 0; i < n; i++) {
      col.set([c.r, c.g, c.b], i * 3);
      const k = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
      keys.push(k);
      const nk = `${Math.round(nor.getX(i) * 20)},${Math.round(nor.getY(i) * 20)},${Math.round(nor.getZ(i) * 20)}`;
      let e = map.get(k);
      if (!e) map.set(k, (e = { sum: new THREE.Vector3(), seen: new Set() }));
      if (!e.seen.has(nk)) { e.seen.add(nk); e.sum.x += nor.getX(i); e.sum.y += nor.getY(i); e.sum.z += nor.getZ(i); }
    }
    for (let i = 0; i < n; i++) {
      const v = map.get(keys[i])!.sum;
      const l = v.length() || 1;
      on.set([v.x / l, v.y / l, v.z / l], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('onormal', new THREE.BufferAttribute(on, 3));
    this.parts.push(g);
    return this;
  }
  box(w: number, h: number, d: number, color: string, at?: Place, radius = 0.06) {
    const r = Math.min(radius, w / 2.01, h / 2.01, d / 2.01);
    return this.add(new RoundedBoxGeometry(w, h, d, 1, r), color, at);
  }
  cyl(rt: number, rb: number, h: number, color: string, at?: Place, seg = 14) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, at);
  }
  ball(r: number, color: string, at?: Place, detail = 2) {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, at);
  }
  /** Quader ohne Rundung: für Fenster und Kleinteile, spart Dreiecke */
  slab(w: number, h: number, d: number, color: string, at?: Place) { return this.add(new THREE.BoxGeometry(w, h, d), color, at); }
  /** Satteldach, First entlang x */
  gable(w: number, h: number, d: number, color: string, at?: Place) {
    const x = w / 2, z = d / 2, a = [-x, 0, z], b = [x, 0, z], c = [x, 0, -z], e = [-x, 0, -z], f = [-x, h, 0], g = [x, h, 0];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([a, b, g, a, g, f, c, e, f, c, f, g, b, c, g, e, a, f, a, e, c, a, c, b].flat(), 3));
    geo.computeVertexNormals();
    return this.add(geo, color, at);
  }
  /** Alle Punkte verbiegen (schiefe Häuser) */
  warp(fn: (v: THREE.Vector3) => void) {
    const v = new THREE.Vector3();
    for (const g of this.parts) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } }
    return this;
  }
  /** Anderen Bausatz gedreht und verschoben übernehmen */
  append(o: Shape, x: number, y: number, z: number, yaw: number) {
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), n = new THREE.Matrix3().setFromMatrix4(m);
    for (const g of o.parts) { g.applyMatrix4(m); (g.attributes.onormal as THREE.BufferAttribute).applyNormalMatrix(n); this.parts.push(g); }
    return this;
  }
  get empty() { return this.parts.length === 0; }
  merge() { return mergeGeometries(this.parts)!; }
}

/** Objekt aus Farbfläche plus Outline */
export function toonObject(geo: THREE.BufferGeometry, shadow = true) {
  const g = new THREE.Group();
  const fill = new THREE.Mesh(geo, toonMaterial);
  fill.castShadow = shadow; fill.receiveShadow = true;
  g.add(fill, new THREE.Mesh(geo, outlineMaterial));
  return g;
}

/** Viele gleiche Objekte in zwei Draw-Calls */
export class ToonInstances {
  readonly fill: THREE.InstancedMesh;
  readonly line: THREE.InstancedMesh;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry, count: number, shadow = true) {
    this.fill = new THREE.InstancedMesh(geo, toonMaterial, count);
    this.line = new THREE.InstancedMesh(geo, outlineMaterial, count);
    this.line.instanceMatrix = this.fill.instanceMatrix;
    this.fill.castShadow = shadow; this.fill.receiveShadow = shadow;
    this.fill.frustumCulled = this.line.frustumCulled = false;
    parent.add(this.fill, this.line);
  }
  set(i: number, m: THREE.Matrix4) { this.fill.setMatrixAt(i, m); }
  set count(n: number) { this.fill.count = this.line.count = n; }
  commit() { this.fill.instanceMatrix.needsUpdate = true; }
}

/** Unbewegte Objekte, nach Feldern gebündelt: Was außerhalb des Bildes liegt, wird gar nicht erst gezeichnet. */
export function scatter(parent: THREE.Object3D, geo: THREE.BufferGeometry, places: THREE.Matrix4[], cell = 48) {
  const cells = new Map<string, THREE.Matrix4[]>();
  for (const m of places) {
    const k = `${Math.floor(m.elements[12] / cell)},${Math.floor(m.elements[14] / cell)}`;
    const list = cells.get(k); if (list) list.push(m); else cells.set(k, [m]);
  }
  for (const list of cells.values()) {
    const inst = new ToonInstances(parent, geo, list.length);
    list.forEach((m, i) => inst.set(i, m)); inst.commit();
    inst.fill.frustumCulled = inst.line.frustumCulled = true;
  }
}

/** Gedämpfte Feder für alles, was wackeln soll */
export class Spring {
  x = 0; v = 0;
  constructor(private freq: number, private damping: number) {}
  step(target: number, dt: number) {
    const w = this.freq * Math.PI * 2;
    const h = Math.min(dt, 1 / 30) / 2;
    for (let i = 0; i < 2; i++) {
      this.v += (w * w * (target - this.x) - 2 * this.damping * w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}
