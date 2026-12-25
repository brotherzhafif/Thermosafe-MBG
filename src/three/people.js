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

export function makePerson(people, kind, { scale = 1, skin, seed = 0 } = {}) {
  const J = Object.fromEntries(
    Object.entries(people.joints[kind]).map(([k, p]) => [k, new THREE.Vector3(...p)]),
  );
  const color = paint(kind, people.joints[kind], skin);
  const geo = mergeGeometries(
    Object.entries(people.parts[kind]).map(([part, g]) => {
      const c = new THREE.BufferGeometry();
      for (const k in g.attributes) c.setAttribute(k, g.attributes[k]);
      c.setIndex(g.index);
      c.setAttribute('color', color(part, g));
      return c;
    }),
  );
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  const bones = people.bones.map((name) => {
    const b = new THREE.Bone();
    b.name = name;
    root.add(b);
    return b;
  });
  const B = Object.fromEntries(bones.map((b) => [b.name, b]));
  const mesh = new THREE.SkinnedMesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(mesh);
  mesh.bind(
    new THREE.Skeleton(
      bones,
      bones.map((b) => new THREE.Matrix4().makeTranslation(-J[b.name].x, -J[b.name].y, -J[b.name].z)),
    ),
    new THREE.Matrix4(),
  );

  // kerangka arah saat model dibuat, sebagai pembanding semua putaran
  const limb = (a, b, c, pole) => {
    const d0 = new THREE.Vector3().subVectors(J[b], J[a]);
    const d1 = new THREE.Vector3().subVectors(J[c], J[b]);
    return {
      l0: d0.length(),
      l1: d1.length(),
      r0: frame(d0, pole, new THREE.Quaternion()).invert(),
      r1: frame(d1, pole, new THREE.Quaternion()).invert(),
    };
  };
  const sides = [
    ['L', 1],
    ['R', -1],
  ].map(([n, s]) => ({
    n,
    s,
    arm: limb(`upperArm${n}`, `foreArm${n}`, `hand${n}`, new THREE.Vector3(0, 0, -1)),
    leg: limb(`thigh${n}`, `shin${n}`, `foot${n}`, new THREE.Vector3(0, 0, 1)),
    hip: new THREE.Vector3().subVectors(J[`thigh${n}`], J.hips),
    shoulder: new THREE.Vector3().subVectors(J[`upperArm${n}`], J.chest),
    ankle: new THREE.Vector3(),
    wrist: new THREE.Vector3(),
    pitch: 0,
    yaw: 0,
  }));
  const REACH = sides[0].leg.l0 + sides[0].leg.l1 - 0.05;
  const ANKLE = J.footL.y;

  const reachOut = new THREE.Vector3().subVectors(J.handL, J.foreArmL).normalize();
  const curl = new THREE.Vector3().crossVectors(reachOut, new THREE.Vector3(0, 0, 1)).normalize();
  if (curl.x > 0) curl.negate();
  curl.crossVectors(reachOut, curl).normalize();

  /** Dua ruas dari `from` ke `to`, sendi tengah ditekuk ke arah `pole`. */
  const bend = (from, to, { l0, l1, r0, r1 }, pole, b0, b1) => {
    const d = v[0].subVectors(to, from);
    const max = (l0 + l1) * 0.998;
    if (d.length() > max) {
      d.setLength(max);
      to.copy(from).add(d);
    }
    const L = Math.max(0.6, d.length());
    d.divideScalar(L);
    const along = (l0 * l0 - l1 * l1 + L * L) / (2 * L);
    const off = Math.sqrt(Math.max(0, l0 * l0 - along * along));
    const mid = v[1]
      .copy(pole)
      .addScaledVector(d, -pole.dot(d))
      .normalize()
      .multiplyScalar(off)
      .add(from)
      .addScaledVector(d, along);
    b0.position.copy(from);
    frame(v[2].subVectors(mid, from), pole, b0.quaternion).multiply(r0);
    b1.position.copy(mid);
    frame(v[2].subVectors(to, mid), pole, b1.quaternion).multiply(r1);
  };

  return {
    root,
    /**
     * body: hasil makeWalk().at(t) atau stand(). ground: tinggi tanah. t: waktu untuk napas dan kedip.
     * lean: condong ke depan, dip: pinggul turun, bow: mengangguk, rise: melompat, point: telunjuk kiri lurus.
     * seat: [kiri, kanan] { p, w, pitch, arc } telapak lepas dari tanah, misalnya saat duduk.
     * hands: { L, R } daftar tujuan { p, w, dir, palm, reach, elbow }. p titik dunia, sisanya arah lokal.
     * gaze: daftar { p, w } titik dunia yang dilihat.
     */
    pose({ body, ground, t, lean = 0, dip = 0, bow = 0, rise = 0, point = 0, hands = {}, gaze = [], seat }) {
      root.position.set(body.x, ground + rise, body.z);
      root.rotation.y = body.yaw;
      root.updateMatrixWorld(true);
      const time = t + seed * 1.7;
      const go = body.speed * (body.free ? 1 : 0.35);
      const idle = 1 - body.speed;
      const swing = Math.sin(Math.PI * body.phase); // positif saat kaki kiri di depan
      const over = -Math.cos(Math.PI * body.phase); // positif saat bertumpu di kiri

      sides.forEach((o, i) => {
        const f = body.feet[i];
        const at = root.worldToLocal(v[3].set(f.x, ground + rise, f.z));
        const pivot = v[4].set(0, 0.1, f.pitch > 0 ? 1.05 : -0.45);
        o.yaw = f.yaw - body.yaw;
        o.pitch = f.pitch;
        o.ankle
          .set(0, ANKLE, 0)
          .sub(pivot)
          .applyAxisAngle(X, f.pitch)
          .add(pivot)
          .applyQuaternion(turn(0, o.yaw, 0, q[0]))
          .add(at);
        o.ankle.y += f.lift;
        const hang = seat?.[i];
        if (hang?.w > 0) {
          o.ankle.lerp(v[3].set(...hang.p), hang.w);
          o.ankle.y += Math.sin(Math.PI * hang.w) * (hang.arc ?? 0);
          o.pitch = lerp(o.pitch, hang.pitch ?? 0, hang.w);
          o.yaw = lerp(o.yaw, 0, hang.w);
        }
      });

      const hips = B.hips.position;
      hips.set(over * 0.2 * go + Math.sin(time * 0.9) * 0.07 * idle, J.hips.y - 0.08 - dip, -lean * 0.9);
      turn(
        lean * 0.3 + 0.03 * go,
        -swing * 0.13 * go,
        over * 0.045 * go + Math.sin(time * 0.9) * 0.012 * idle,
        B.hips.quaternion,
      );
      let y = hips.y;
      for (const o of sides) {
        const h = v[3].copy(o.hip).applyQuaternion(B.hips.quaternion);
        const dx = hips.x + h.x - o.ankle.x;
        const dz = hips.z + h.z - o.ankle.z;
        y = softMin(y, o.ankle.y + Math.sqrt(Math.max(4, REACH * REACH - dx * dx - dz * dz)) - h.y, 0.3);
      }
      hips.y = y;
      const breath = Math.sin(time * 1.9);
      const link = (name, from, rx = 0, ry = 0, rz = 0) => {
        B[name].position
          .subVectors(J[name], J[from])
          .applyQuaternion(B[from].quaternion)
          .add(B[from].position);
        B[name].quaternion.copy(B[from].quaternion).multiply(turn(rx, ry, rz, q[0]));
      };
      link('spine', 'hips', lean * 0.35 + bow * 0.4, swing * 0.13 * go, -over * 0.04 * go);
      link('chest', 'spine', lean * 0.35 + bow * 0.4 + breath * 0.008, swing * 0.13 * go, -over * 0.03 * go);

      let yaw = Math.sin(time * 0.53) * 0.07 * idle;
      let pitch = 0.03 + Math.sin(time * 0.71 + 1) * 0.02;
      const eyes = v[5].subVectors(B.chest.position, J.chest).add(J.eyes);
      for (const { p, w } of gaze) {
        const d = root.worldToLocal(v[3].copy(p)).sub(eyes);
        yaw = lerp(yaw, clamp(Math.atan2(d.x, d.z), -1.05, 1.05), w);
        pitch = lerp(pitch, clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.5, 0.62), w);
      }
      turn(pitch + bow, yaw, -yaw * 0.08 + over * 0.02 * go, q[1]);
      link('neck', 'chest');
      B.neck.quaternion.slerp(q[1], 0.5);
      link('head', 'neck');
      B.head.quaternion.copy(q[1]);
      link('eyes', 'head');
      B.eyes.scale.y = 1 - 0.92 * smooth(1 - Math.abs(((time * 0.31) % 1) - 0.96) / 0.022);

      for (const { s, n, arm, shoulder, wrist } of sides) {
        const from = v[6].copy(shoulder).applyQuaternion(B.chest.quaternion).add(B.chest.position);
        const a = -s * Math.sin(Math.PI * (body.phase - 0.06)) * 0.52 * go + 0.05 + 0.02 * breath * idle;
        const flex = a + 0.22 + 0.14 * go + 0.4 * Math.max(0, a) + 0.02 * Math.sin(time * 1.1 + s);
        wrist.set(
          s * (0.18 * arm.l0 + 0.1 * arm.l1),
          -Math.cos(a) * arm.l0 - Math.cos(flex) * arm.l1,
          Math.sin(a) * arm.l0 + Math.sin(flex) * arm.l1,
        );
        wrist.applyQuaternion(turn(lean * 0.35, swing * 0.1 * go, 0, q[0])).add(from);
        const pole = v[7].set(s * 0.32, -0.4, -0.85);
        const goals = (hands[n] ?? []).filter((g) => g.w > 0);
        for (const g of goals) {
          wrist.lerp(
            root
              .worldToLocal(v[9].copy(g.p))
              .addScaledVector(v[8].set(...g.dir).normalize(), -(g.reach ?? 0.62)),
            g.w,
          );
          if (g.elbow) pole.lerp(v[9].set(...g.elbow), g.w);
        }
        const fore = B[`foreArm${n}`];
        const hand = B[`hand${n}`];
        bend(from, wrist, arm, pole, B[`upperArm${n}`], fore);
        hand.position.copy(wrist);
        hand.quaternion.copy(fore.quaternion);
        for (const g of goals) {
          const dir = v[8].set(...g.dir).normalize();
          side
            .set(...g.palm)
            .multiplyScalar(-s)
            .cross(dir);
          hand.quaternion.slerp(frame(dir, side, q[2]).multiply(arm.r1), smooth(g.w));
        }
        if (goals.length) {
          const d = v[8].subVectors(wrist, fore.position).normalize();
          q[3].copy(hand.quaternion).multiply(q[4].copy(fore.quaternion).invert());
          fore.quaternion.premultiply(
            q[4].setFromAxisAngle(
              d,
              wrap(2 * Math.atan2(q[3].x * d.x + q[3].y * d.y + q[3].z * d.z, q[3].w)) * 0.45,
            ),
          );
        }
      }

      B.finger.position
        .subVectors(J.finger, J.handL)
        .applyQuaternion(B.handL.quaternion)
        .add(B.handL.position);
      B.finger.quaternion.copy(B.handL.quaternion).multiply(q[0].setFromAxisAngle(curl, 1.05 * (1 - point)));

      for (const o of sides) {
        const from = v[6].copy(o.hip).applyQuaternion(B.hips.quaternion).add(hips);
        bend(
          from,
          o.ankle,
          o.leg,
          v[7].set(Math.sin(o.yaw) + o.s * 0.06, 0.25, Math.cos(o.yaw)),
          B[`thigh${o.n}`],
          B[`shin${o.n}`],
        );
        B[`foot${o.n}`].position.copy(o.ankle);
        turn(o.pitch, o.yaw, 0, B[`foot${o.n}`].quaternion);
      }
    },
  };
}
