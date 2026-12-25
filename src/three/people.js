import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth } from '../math.js';

// Sopir, guru, dan murid. Satu mesh berkulit per orang, digerakkan rangka 19 tulang.
// Menghadap +Z lokal, telapak di y = 0. Tangan dan kaki dihitung dari titik ujungnya.
const LOOK = {
  driver: {
    skin: 0xb87849,
    hair: 0x1a1411,
    cap: 0x0f766e,
    top: 0xf26a12,
    collar: 0xd9560a,
    card: 0xfff8ec,
    strap: 0x0f766e,
    bottom: 0x24403d,
    shoe: 0x2a211c,
    sole: 0xe9e1d3,
  },
  teacher: {
    skin: 0xcb9163,
    scarf: 0x0f766e,
    top: 0xc9a876,
    bottom: 0x74562f,
    shoe: 0x3a2a1e,
    sole: 0x2a1e15,
  },
  boy: {
    skin: 0xb87849,
    hair: 0x1a1411,
    top: 0xfaf6ee,
    collar: 0xf3ecdf,
    tie: 0xb51f1c,
    bottom: 0xb51f1c,
    sock: 0xfaf6ee,
    shoe: 0x201d1c,
    sole: 0xe9e1d3,
  },
  girl: { skin: 0xcb9163, scarf: 0xfdf9f1, top: 0xf6f0e4, bottom: 0xb51f1c, shoe: 0x201d1c, sole: 0xe9e1d3 },
};
const FACE = { eye: 0x1b120d, glint: 0xffffff, brow: 0x2a1b14, mouth: 0x7d3526 };

const X = new THREE.Vector3(1, 0, 0);
const v = Array.from({ length: 10 }, () => new THREE.Vector3());
const q = Array.from({ length: 5 }, () => new THREE.Quaternion());
const e = new THREE.Euler(0, 0, 0, 'YXZ');
const m = new THREE.Matrix4();
const [fx, fy, fz, side] = Array.from({ length: 4 }, () => new THREE.Vector3());

/** Kerangka arah: sumbu pertama ruas, sumbu kedua arah tekuk sendi. */
const frame = (dir, pole, dst) => {
  fx.copy(dir).normalize();
  fy.copy(pole).addScaledVector(fx, -pole.dot(fx)).normalize();
  fz.crossVectors(fx, fy);
  return dst.setFromRotationMatrix(m.makeBasis(fx, fy, fz));
};
const turn = (x, y, z, dst) => dst.setFromEuler(e.set(x, y, z));
const wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
/** Minimum yang halus, supaya pinggul turun tanpa sentakan. */
const softMin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};

function paint(kind, joints, skin) {
  const c = new THREE.Color();
  const blush = new THREE.Color(0xd9593c);
  const [, ey, ez] = joints.eyes;
  const k = (ey - joints.head[1]) / 0.82;
  return (part, geo) => {
    const base = new THREE.Color(
      part.startsWith('skin') ? (skin ?? LOOK[kind].skin) : (FACE[part] ?? LOOK[kind][part]),
    );
    const p = geo.attributes.position;
    const a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      c.copy(base);
      if (part === 'skin_head') {
        const d =
          Math.hypot(
            (Math.abs(p.getX(i)) - 0.72 * k) / 0.42,
            (p.getY(i) - ey + 0.42 * k) / 0.3,
            (p.getZ(i) - ez * 0.85) / 0.6,
          ) / k;
        c.lerp(blush, 0.34 * smooth(1.25 - d));
      }
      c.toArray(a, i * 3);
    }
    return new THREE.BufferAttribute(a, 3);
  };
}
