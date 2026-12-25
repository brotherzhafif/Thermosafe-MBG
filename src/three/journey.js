import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { random } from '../math.js';
import { MM } from './models.js';

// Satu satuan = 100 mm. Mobil melaju ke arah -X, yaitu kanan layar.
export const VAN = 0.8;
export const GROUND = -5.8 * VAN; // lantai muat mobil ada di y = 0
const LEN = 44;
const HALF = 8.6;
const WHEELS = [8.5, 35.5];
const TYRE = 2.9; // puncak ban setinggi lantai muat
const ARCH = 3.3;

const flat = (color, extra) => new THREE.MeshBasicMaterial({ color, toneMapped: false, ...extra });
const paint = (color, roughness = 0.4, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

// Letak box lain di mobil. Box utama ada di titik nol.
const STACK = 2.6;
const CARGO = [
  ...[1.5, -4.75, -11].flatMap((x) => [0, 1, 2].map((k) => [x, k * STACK, 4.45])),
  [-6.35, 0, 0],
  [-6.35, STACK, 0],
];

/** Satukan titik yang berdekatan dan searah untuk benda yang tampak kecil di layar. */
function lighter(g, cell = 3) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const seen = new Map();
  const pos = [];
  const nor = [];
  const idx = [];
  const at = (i) => {
    const key = [
      p.getX(i) / cell,
      p.getY(i) / cell,
      p.getZ(i) / cell,
      n.getX(i) * 1.4,
      n.getY(i) * 1.4,
      n.getZ(i) * 1.4,
    ]
      .map(Math.round)
      .join();
    if (!seen.has(key)) {
      seen.set(key, pos.length / 3);
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    return seen.get(key);
  };
  for (let i = 0; i < g.index.count; i += 3) {
    const t = [0, 1, 2].map((k) => at(g.index.getX(i + k)));
    if (t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]) idx.push(...t);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}

function makeCargo(box) {
  const g = new THREE.Group();
  const m = new THREE.Matrix4();
  const base = new THREE.Matrix4().makeScale(MM, MM, MM);
  for (const k of ['shell', 'lidFront', 'lidBack', 'dock', 'case', 'ui', 'front']) {
    const part = box.parts[k];
    const home = part.userData.home ?? new THREE.Vector3();
    for (const src of part.children) {
      if (!src.isMesh) continue;
      const inst = new THREE.InstancedMesh(
        src.geometry.attributes.uv ? src.geometry : lighter(src.geometry),
        src.material,
        CARGO.length,
      );
      CARGO.forEach(([x, y, z], i) =>
        inst.setMatrixAt(
          i,
          m
            .makeTranslation(x, y, z)
            .multiply(base)
            .multiply(new THREE.Matrix4().makeTranslation(home.x, home.y, home.z)),
        ),
      );
      inst.receiveShadow = true;
      inst.castShadow = k === 'shell';
      inst.frustumCulled = false;
      g.add(inst);
    }
  }
  return g;
}

function sidePath(shape, floorY) {
  // u = 0 di belakang, u = LEN di depan, v = tinggi dari tanah
  shape.moveTo(0.6, floorY);
  for (const u of WHEELS) {
    shape.lineTo(u - ARCH, floorY);
    shape.absarc(u, TYRE, ARCH, Math.PI, 0, true);
    shape.lineTo(u + ARCH, floorY);
  }
  shape.lineTo(LEN - 0.6, floorY);
  shape.quadraticCurveTo(LEN, floorY, LEN, floorY + 1);
  shape.lineTo(LEN - 0.2, 9.4);
  shape.quadraticCurveTo(LEN - 0.6, 11, LEN - 3, 11.4);
  shape.lineTo(37.2, 12.1);
  shape.lineTo(30.6, 19.6);
  shape.quadraticCurveTo(29.4, 20.7, 27.4, 20.7);
  shape.lineTo(1.4, 20.7);
  shape.quadraticCurveTo(0, 20.7, 0, 19.2);
  shape.lineTo(0, floorY + 0.6);
  shape.quadraticCurveTo(0, floorY, 0.6, floorY);
}
function rounded(path, x0, y0, x1, y1, r) {
  path.moveTo(x0 + r, y0);
  path.lineTo(x1 - r, y0);
  path.quadraticCurveTo(x1, y0, x1, y0 + r);
  path.lineTo(x1, y1 - r);
  path.quadraticCurveTo(x1, y1, x1 - r, y1);
  path.lineTo(x0 + r, y1);
  path.quadraticCurveTo(x0, y1, x0, y1 - r);
  path.lineTo(x0, y0 + r);
  path.quadraticCurveTo(x0, y0, x0 + r, y0);
  return path;
}
const windowPath = () => {
  const p = new THREE.Path();
  p.moveTo(25.6, 12.9);
  p.lineTo(35, 12.9);
  p.lineTo(30.3, 18.2);
  p.quadraticCurveTo(29.7, 18.8, 28.8, 18.8);
  p.lineTo(26.4, 18.8);
  p.quadraticCurveTo(25.6, 18.8, 25.6, 18);
  p.lineTo(25.6, 12.9);
  return p;
};

const HINGE = 35.5;
export const WHEEL = { u: 32.4, y: 11.6 };
const doorPath = (path, o = 0) => {
  path.moveTo(24.9 + o, 3.7 + o);
  path.lineTo(31.7 - o, 3.7 + o);
  path.absarc(WHEELS[1], TYRE, ARCH + 0.55 + o, Math.PI - 0.21, Math.PI / 2, true);
  path.lineTo(HINGE - o, 12.6);
  path.lineTo(30.9 - o, 18.9);
  path.quadraticCurveTo(30.2 - o, 19.5 - o, 29, 19.5 - o);
  path.lineTo(25.7 + o, 19.5 - o);
  path.quadraticCurveTo(24.9 + o, 19.5 - o, 24.9 + o, 18.7 - o);
  path.lineTo(24.9 + o, 3.7 + o);
  return path;
};
