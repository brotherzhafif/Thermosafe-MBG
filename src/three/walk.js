import * as THREE from 'three';
import { clamp, lerp, smooth } from '../math.js';

const TAU = Math.PI * 2;
const near = (a, ref) => a - Math.round((a - ref) / TAU) * TAU;

/** Kemajuan 0 sampai 1 dengan percepatan halus di kedua ujung. */
export function cruise(x, a = 0.2) {
  const part = (u) => a * (u ** 3 - u ** 4 / 2);
  const k = clamp(x);
  const sum = k < a ? part(k / a) : k > 1 - a ? 1 - a - part((1 - k) / a) : a / 2 + k - a;
  return sum / (1 - a);
}

/** Sudut telapak. u: jarak badan dari jejak, dalam langkah. Positif berarti tumit terangkat. */
const roll = (u) => 0.8 * smooth((u - 0.12) / 0.5) - 0.3 * smooth((-0.38 - u) / 0.22);

/**
 * Jalan dari titik ke titik dengan jejak kaki yang sudah ditentukan,
 * jadi telapak diam di tanah dari menapak sampai terangkat, juga saat berbelok dan berhenti.
 * pts: [x, z][], yaw0 dan yaw1: arah badan di awal dan akhir, face: arah tetap (jalan mundur atau menyamping).
 */
export function makeWalk({ t0, t1, pts, yaw0, yaw1, face, step = 4.2, wide = 0.8, soft = 0.2 }) {
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  curve.arcLengthDivisions = 300;
  const S = curve.getLength();
  const n = Math.max(2, Math.round(S / step));
  const l = S / n;
  const p = new THREE.Vector3();

  const N = 80;
  let yaws = [];
  for (let i = 0; i <= N; i++) {
    const s = (i / N) * S;
    if (face !== undefined) {
      yaws.push(face);
      continue;
    }
    curve.getTangentAt(i / N, p);
    let y = near(Math.atan2(p.x, p.z), i ? yaws[i - 1] : yaw0);
    if (s < l * 1.4) y = lerp(yaw0, y, smooth(s / (l * 1.4)));
    if (S - s < l * 2.6) y = lerp(near(yaw1, y), y, smooth((S - s) / (l * 2.6)));
    yaws.push(y);
  }
  for (let k = 0; k < 6; k++)
    yaws = yaws.map((y, i) => (i && i < N ? (yaws[i - 1] + 2 * y + yaws[i + 1]) / 4 : y));
  const yawAt = (s) => {
    const f = clamp(s / S) * N;
    const i = Math.min(N - 1, Math.floor(f));
    return lerp(yaws[i], yaws[i + 1], f - i);
  };

  // kaki kiri di langkah ganjil, kanan di langkah genap
  const print = (d, side) => {
    curve.getPointAt(clamp(d / S), p);
    const yaw = yawAt(d);
    return { d, yaw, x: p.x + side * wide * Math.cos(yaw), z: p.z - side * wide * Math.sin(yaw) };
  };
  const trail = [1, -1].map((side) => {
    const ds = [0];
    for (let i = side > 0 ? 1 : 2; i < n; i += 2) ds.push(i * l);
    ds.push(S);
    return ds.map((d) => print(d, side));
  });
  const pitchScale = face === undefined ? Math.min(1, l / 4) : 0.22;

  const foot = (list, s) => {
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i];
      const b = list[i + 1];
      const up = Math.max(a.d + 0.58 * l, 0) * (i === 0 && b.d <= l * 1.01 ? 0 : 1);
      const down = b.d >= S - 1e-6 ? Math.max(up + 0.3 * l, S - 0.06 * l) : b.d - 0.58 * l;
      if (s <= up) return { x: a.x, z: a.z, yaw: a.yaw, lift: 0, pitch: roll((s - a.d) / l) * pitchScale };
      if (s < down) {
        const q = (s - up) / (down - up);
        const e = lerp(q, smooth(q), 0.75);
        const from = roll((up - a.d) / l);
        const to = roll((down - b.d) / l);
        return {
          x: lerp(a.x, b.x, e),
          z: lerp(a.z, b.z, e),
          yaw: lerp(a.yaw, b.yaw, smooth(q)),
          lift:
            Math.sin(Math.PI * q ** 0.85) *
            (face === undefined ? 0.62 : 0.4) *
            Math.min(1, (b.d - a.d) / l + 0.2),
          pitch: lerp(from, to, smooth(q / 0.85)) * pitchScale,
        };
      }
    }
    const e = list[list.length - 1];
    return { x: e.x, z: e.z, yaw: e.yaw, lift: 0, pitch: roll((s - e.d) / l) * pitchScale };
  };

  /** Waktu dan tempat tiap telapak menyentuh tanah. */
  const landings = () => {
    const list = [];
    trail.forEach((prints) => {
      let up = true;
      for (let t = t0; t <= t1; t += 0.005) {
        const f = foot(prints, S * cruise((t - t0) / (t1 - t0), soft));
        if (f.lift === 0 && !up) list.push({ t, x: f.x, z: f.z });
        up = f.lift === 0;
      }
    });
    // di ujung jalur kedua kaki mendarat hampir bersamaan
    return list.sort((a, b) => a.t - b.t).filter((s, i, all) => !i || s.t - all[i - 1].t > 0.08);
  };

  return {
    t0,
    t1,
    landings,
    at(t) {
      const x = (t - t0) / (t1 - t0);
      const s = S * cruise(x, soft);
      curve.getPointAt(clamp(s / S), p);
      const speed = smooth(Math.min(x, 1 - x) / soft);
      return {
        x: p.x,
        z: p.z,
        yaw: yawAt(s),
        speed,
        phase: s / l,
        free: face === undefined,
        feet: [foot(trail[0], s), foot(trail[1], s)],
      };
    },
  };
}

export const stand = (x, z, yaw, wide = 0.8) => ({
  x,
  z,
  yaw,
  speed: 0,
  phase: 0,
  free: true,
  feet: [1, -1].map((s) => ({
    x: x + s * wide * Math.cos(yaw),
    z: z - s * wide * Math.sin(yaw),
    yaw: yaw + s * 0.12,
    lift: 0,
    pitch: 0,
  })),
});
