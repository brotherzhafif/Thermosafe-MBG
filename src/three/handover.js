import * as THREE from 'three';
import { lerp, seg, sine } from '../math.js';
import { GROUND, VAN, WHEEL } from './journey.js';
import { makePerson } from './people.js';
import { cruise, makeWalk, stand } from './walk.js';

// Waktu dalam detik animasi, posisi dalam satuan dunia.
export const HAND = new THREE.Vector3(13, 0.1, -6.5); // tempat box berpindah tangan
export const CUE = {
  stop: 23,
  open: 22.9,
  out: 23.35,
  down: 24.3,
  reach: 27.5,
  pull: 27.95,
  given: 30.3,
  point: 32,
  lamp: 32.6,
  fall: 34.8,
};

const PI = Math.PI;
const cruiseOut = (x) => cruise(x, 0.45);
const HOLD = { dir: [0, 0.1, 1] };
const SEAT = { x: -17.4, z: -3.5 }; // jok sopir saat mobil berhenti
const FAR = 7; // jarak sopir dari box sebelum ditarik
const ARM = 4.9; // jarak badan dari box saat dipegang
const DOOR = [14, 34.5]; // tempat guru menunggu, relatif terhadap sekolah

export function makeHandover(people, trip, box) {
  const root = new THREE.Group();
  const driver = makePerson(people, 'driver');
  const teacher = makePerson(people, 'teacher', { seed: 1 });
  const kids = [
    { x: -9, z: 36, kind: 'girl', scale: 0.7, yaw: PI + 0.2 },
    { x: 1.5, z: 34.5, kind: 'boy', scale: 0.66, yaw: PI + 0.15 },
    { x: 6, z: 36.5, kind: 'girl', scale: 0.68, yaw: PI + 0.3, skin: 0xb87849 },
  ].map((k, i) => ({
    ...k,
    i,
    who: makePerson(people, k.kind, { scale: k.scale, skin: k.skin, seed: i + 2 }),
  }));
  const everyone = [driver, teacher, ...kids.map((k) => k.who)];
  everyone.forEach((p) => root.add(p.root));

  const school = 28; // letak sekolah saat mobil berhenti
  const toRear = makeWalk({
    t0: CUE.down,
    t1: 27.75,
    pts: [
      [-16.4, -10.6],
      [-10, -11.2],
      [3, -11],
      [10, -9.2],
      [13, -4.5],
      [11, -0.8],
      [FAR, 0],
    ],
    yaw0: PI,
    yaw1: -PI / 2,
    step: 4.4,
  });
  const carry = makeWalk({
    t0: CUE.pull,
    t1: CUE.given,
    pts: [
      [FAR, 0],
      [10.4, -0.2],
      [14.6, -2.6],
      [HAND.x + ARM, HAND.z],
    ],
    face: -PI / 2,
    step: 2.5,
    soft: 0.3,
  });
  const greet = makeWalk({
    t0: 23.6,
    t1: 31.05,
    pts: [
      [school + DOOR[0], DOOR[1]],
      [30, 24],
      [15, 11],
      [9, 2],
      [HAND.x - ARM, HAND.z],
    ],
    yaw0: PI + 0.5,
    yaw1: PI / 2,
    step: 3.9,
    wide: 0.7,
    soft: 0.16,
  });

  const g = Array.from({ length: 9 }, () => new THREE.Vector3());
  const goal = (p, w, dir, palm, extra) => ({ p, w, dir, palm, ...extra });
  const ahead = new THREE.Vector3();

  function boxAt(t, dst) {
    const c = carry.at(Math.min(t, carry.t1));
    const near = seg(t, CUE.pull - 0.05, CUE.pull + 1.1, sine);
    const step = Math.abs(Math.sin(c.phase * PI)) * c.speed;
    const lift = seg(t, CUE.pull, CUE.pull + 0.5, sine);
    return dst.set(c.x - lerp(FAR, ARM, near), HAND.y * lift + 0.09 * step, c.z);
  }

  function driverPose(t, y, fall) {
    const inside = 1 - seg(t, CUE.out, CUE.down - 0.15, sine);
    const b = box.root.position;
    if (t < CUE.down) {
      const turn = lerp(-PI / 2, -PI, seg(t, CUE.out - 0.1, CUE.out + 0.5, sine));
      const x = lerp(-16.4, SEAT.x, inside) + trip.van.position.x;
      const z = lerp(-10.6, SEAT.z, inside);
      const jolt = trip.van.position.y - GROUND - fall + trip.jolt();
      const body = stand(x, z, turn);
      const land = stand(-16.4, -10.6, -PI).feet;
      body.feet = body.feet.map((f, i) => ({
        ...f,
        x: lerp(land[i].x, f.x, inside > 0.98 ? 1 : 0),
        z: lerp(land[i].z, f.z, inside > 0.98 ? 1 : 0),
      }));
      const wheel = 1 - seg(t, CUE.open - 0.15, CUE.open + 0.35, sine);
      const wx = (5.8 - WHEEL.u) * VAN + trip.van.position.x;
      const spin = 0.12 * trip.roll() * Math.sin(t * 1.9);
      const hold = (dst, s) =>
        dst.set(wx + 0.25, GROUND + fall + WHEEL.y * VAN + 0.25 - s * spin * 1.2, -4.2 * VAN + s * 1.3);
      const push =
        seg(t, CUE.open - 0.05, CUE.open + 0.3, sine) * (1 - seg(t, CUE.out + 0.1, CUE.out + 0.5, sine));
      trip.edge(g[2]);
      driver.pose({
        body,
        ground: y,
        t,
        rise: jolt,
        lean: -0.06 * inside + 0.3 * Math.sin(PI * (1 - inside)),
        dip: 0.55 * Math.sin(PI * Math.min(1, (1 - inside) * 1.05)) ** 2,
        seat: [0.32, 0].map((late, i) => ({
          p: [i ? -0.95 : 0.95, 3.55, 2.85],
          w: 1 - seg(t, CUE.out + 0.25 + late, CUE.down - 0.35 + late, sine),
          arc: 0.35,
          pitch: -0.12,
        })),
        hands: {
          L: [goal(hold(g[0], -1), wheel, [0, 0.35, 1], [-0.4, -0.7, 0.3])],
          R: [
            goal(hold(g[1], 1), wheel, [0, 0.35, 1], [0.4, -0.7, 0.3]),
            goal(g[2], push * 0.8, [-0.4, 0.2, 1], [0, 0, 1], { reach: 1 }),
          ],
        },
        gaze: [
          { p: ahead.set(x - 40, y + 11.5, z - 14), w: 0.75 * inside },
          { p: g[3].set(-13, y + 9, -30), w: 1 - inside },
        ],
      });
      return;
    }
    const walking = t < CUE.pull;
    const body = walking ? toRear.at(t) : carry.at(t);
    const grab = seg(t, CUE.reach, CUE.pull, sine);
    const near = seg(t, CUE.pull, CUE.pull + 1.1, sine);
    const heavy = grab * seg(t, CUE.pull, CUE.pull + 0.5, sine);
    const shut =
      seg(t, CUE.down - 0.02, CUE.down + 0.22, sine) * (1 - seg(t, CUE.down + 0.42, CUE.down + 0.8, sine));
    trip.edge(g[2]);
    g[0].set(b.x + 3.05, b.y + 1.45, b.z + 1.25);
    g[1].set(b.x + 3.05, b.y + 1.45, b.z - 1.25);
    const meet =
      seg(t, CUE.given - 0.4, CUE.given + 0.4, sine) * (1 - seg(t, CUE.point - 0.2, CUE.point + 0.3, sine));
    driver.pose({
      body,
      ground: y,
      t,
      lean: grab * (1 - near) * 0.42 - 0.07 * heavy * near,
      dip: grab * (1 - near) * 0.35 + 0.12 * heavy,
      bow: 0.16 * Math.sin(PI * seg(t, 31.1, 31.8, sine)),
      hands: {
        L: [goal(g[0], grab, HOLD.dir, [-0.45, 0.85, 0])],
        R: [
          goal(g[2], shut * 0.55, [-0.5, 0.1, 0.4], [0, 0, 1], { reach: 1.2 }),
          goal(g[1], grab, HOLD.dir, [0.45, 0.85, 0]),
        ],
      },
      gaze: [
        { p: g[3].set(b.x, b.y + 1.2, b.z), w: 0.85 * seg(t, 26.4, 27.4, sine) },
        { p: head(teacher, g[4]), w: meet },
        { p: g[5].set(b.x - 1.9, b.y + 2, b.z - 3.5), w: 0.7 * seg(t, CUE.point, CUE.point + 0.5, sine) },
      ],
    });
  }

  const head = (who, dst) => dst.copy(who.root.position).add(ahead.set(0, 12.6 * who.root.scale.x, 0));

  function teacherPose(t, y) {
    const b = box.root.position;
    const waiting = t < greet.t0;
    const body = waiting ? stand(trip.school.position.x + DOOR[0], DOOR[1], PI + 0.5, 0.7) : greet.at(t);
    const grab = seg(t, 30.75, 31.4, sine);
    const point =
      seg(t, CUE.point - 0.1, CUE.point + 0.55, sine) * (1 - seg(t, CUE.fall - 0.9, CUE.fall - 0.3, sine));
    g[6].set(b.x - 3.05, b.y + 1.45, b.z - 1.25);
    g[7].set(b.x - 3.05, b.y + 1.45, b.z + 1.25);
    g[8].set(b.x - 1.15, b.y + 1.72 + 0.05 * Math.sin(t * 5) * point, b.z - 3.3);
    const hello = seg(t, 23.7, 24.2, sine) * (1 - seg(t, 25.4, 26, sine));
    const nods = seg(t, CUE.lamp + 0.35, CUE.lamp + 0.5) * (1 - seg(t, CUE.lamp + 1.5, CUE.lamp + 1.7));
    g[5].copy(teacher.root.position).add(ahead.set(-3.4 + Math.sin(t * 9) * 0.55, 12.4, -1.6));
    teacher.pose({
      body,
      ground: y,
      t,
      lean: 0.03 + 0.1 * grab + 0.14 * point,
      dip: 0.12 * grab + 0.25 * point,
      point,
      bow:
        0.16 * Math.sin(PI * seg(t, 31.2, 31.9, sine)) +
        0.09 * nods * (1 - Math.cos((t - CUE.lamp - 0.35) * 11)),
      hands: {
        L: [
          goal(g[6], grab, HOLD.dir, [-0.45, 0.85, 0]),
          goal(g[8], point, [0.35, -0.5, 0.6], [-0.75, -0.5, 0], { reach: 1.95, elbow: [0.9, -0.3, -0.4] }),
        ],
        R: [
          goal(g[5], hello, [-0.1, 1, 0.15], [0, 0.1, 1], { elbow: [-1, -0.6, -0.1] }),
          goal(g[7], grab, HOLD.dir, [0.45, 0.85, 0]),
        ],
      },
      gaze: [
        { p: head(driver, g[4]), w: 0.8 * (1 - seg(t, 26, 27.5, sine)) },
        { p: g[3].set(b.x, b.y + 1.5, b.z), w: 0.75 * seg(t, 28.8, 30, sine) },
        {
          p: head(driver, g[4]),
          w: seg(t, 30.7, 31.2, sine) * (1 - seg(t, CUE.point - 0.3, CUE.point + 0.2, sine)),
        },
        { p: g[8], w: point },
      ],
    });
  }

  function kidPose(k, t, y) {
    const x = trip.school.position.x + k.x;
    const start = 22.7 + k.i * 0.35;
    const wave = seg(t, start, start + 0.6, sine) * (1 - seg(t, 30.5 + k.i * 0.3, 31.4 + k.i * 0.3, sine));
    const beat = t * (4.6 + k.i * 0.5) + k.i * 2;
    const hop = k.i === 1 ? wave * Math.max(0, Math.sin(beat * 0.8)) * 0.9 : 0;
    const s = k.scale;
    const c = Math.cos(k.yaw);
    const n = Math.sin(k.yaw);
    const lx = (-3.5 + Math.sin(beat * 1.7) * 0.8) * s;
    g[0].set(x + lx * c + 0.8 * s * n, y + hop + 13.2 * s, k.z - lx * n + 0.8 * s * c);
    k.who.pose({
      body: stand(x, k.z, k.yaw, 0.75 * s),
      ground: y,
      t,
      rise: hop,
      dip: 0.3 * wave * Math.max(0, -Math.sin(beat * 0.8)) * (k.i === 1 ? 1 : 0),
      hands: {
        R: [
          goal(g[0], wave, [-0.1 + 0.25 * Math.sin(beat * 1.7), 1, 0.1], [0, 0.1, 1], {
            elbow: [-1, -0.7, 0],
          }),
        ],
      },
      gaze: [{ p: head(driver, g[4]), w: 0.75 }],
    });
  }

  return {
    root,
    boxAt,
    steps: () => ({ driver: [...toRear.landings(), ...carry.landings()], teacher: greet.landings() }),
    update(t, fall) {
      root.visible = t > 16.2 && t < 36.4;
      if (!root.visible) return;
      const y = GROUND + fall;
      trip.door(
        seg(t, CUE.open, CUE.open + 0.65, cruiseOut) * (1 - seg(t, CUE.down + 0.12, CUE.down + 0.72, sine)),
      );
      driverPose(t, y, fall);
      const seen = Math.abs(trip.school.position.x) < 200;
      for (const p of everyone.slice(1)) p.root.visible = seen;
      if (!seen) return;
      teacherPose(t, y);
      for (const k of kids) kidPose(k, t, y);
    },
  };
}
