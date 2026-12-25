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

/** Gabungkan mesh anak per material supaya draw call sedikit. */
function fuse(group) {
  const bins = new Map();
  for (const m of group.children.filter((o) => o.isMesh)) {
    m.updateMatrix();
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
    g.deleteAttribute('uv');
    if (m.visible) bins.set(m.material, [...(bins.get(m.material) ?? []), g]);
    group.remove(m);
  }
  for (const [mat, geos] of bins) {
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
}

function makeVan() {
  const van = new THREE.Group();
  const white = paint(0xf6f1e8, 0.32);
  const inner = paint(0xcfcac0, 0.7);
  const orange = paint(0xf26a12, 0.36);
  const dark = paint(0x1c2624, 0.55);
  const glass = paint(0x17302e, 0.08, 0.2);
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = van) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const FLOOR = 2.6;
  for (const near of [true, false]) {
    const s = new THREE.Shape();
    sidePath(s, FLOOR);
    s.holes.push(near ? doorPath(new THREE.Path()) : windowPath());
    if (near) s.holes.push(rounded(new THREE.Path(), 2.4, 6.8, 22.6, 18.6, 1.4));
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.35,
      bevelEnabled: true,
      bevelSize: 0.12,
      bevelThickness: 0.12,
      bevelSegments: 2,
      curveSegments: 18,
    });
    add(g, white, 0, 0, near ? -HALF : HALF - 0.35);
  }
  const outline = new THREE.Shape();
  sidePath(outline, FLOOR);
  const pts = outline
    .getPoints(14)
    .filter((p) => p.y > 5.5 && !(p.x < 0.3 && p.y < 20) && !(p.x < 43 && p.y < 9));
  pts.sort((a, b) => a.x - b.x || b.y - a.y);
  const skin = (from, to, mat, grow = 0) => {
    const run = pts.filter((p) => p.x >= from && p.x <= to);
    const pos = [];
    const idx = [];
    run.forEach((p, i) => {
      pos.push(p.x, p.y + grow, -HALF + 0.2, p.x, p.y + grow, HALF - 0.2);
      if (i) {
        const k = i * 2;
        idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = mat.clone();
    m.side = THREE.DoubleSide;
    return add(g, m);
  };
  skin(0, LEN, white);
  add(new THREE.PlaneGeometry(9, HALF * 2 - 2.4).rotateX(-Math.PI / 2), glass, 33.98, 15.93, 0).rotation.z =
    -Math.atan2(7.5, 6.6);
  add(new THREE.BoxGeometry(0.5, 6.6, HALF * 2 - 0.6), white, LEN - 0.45, 6, 0);
  add(new THREE.BoxGeometry(24.5, 0.5, HALF * 2 - 0.5), dark, 12.4, 5.55, 0);
  add(new THREE.BoxGeometry(0.4, 14.4, HALF * 2 - 0.6), inner, 24.2, 13, 0);
  for (const z of [-HALF - 0.16, HALF + 0.16]) {
    add(new THREE.BoxGeometry(LEN - 1.4, 0.9, 0.08), orange, LEN / 2, 5.5, z).visible = z > 0;
  }
  add(new THREE.BoxGeometry(1.6, 0.8, 0.12), orange, 23.9, 10.6, -HALF - 0.14);
  add(new THREE.BoxGeometry(6.9, 0.8, 0.12), orange, 39.1, 10.6, -HALF - 0.14);
  add(new RoundedBoxGeometry(1.2, 1.6, HALF * 2 + 0.4, 3, 0.4), dark, LEN - 0.1, 3.5, 0);
  add(new RoundedBoxGeometry(0.9, 1.4, HALF * 2 + 0.2, 3, 0.3), dark, 0, 3.3, 0);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff6da,
    emissive: 0xffe2a0,
    emissiveIntensity: 0.9,
  });
  for (const z of [-6.6, 6.6]) add(new RoundedBoxGeometry(0.8, 1.7, 2.6, 3, 0.3), lampMat, LEN - 0.35, 8, z);
  const door = new THREE.Group();
  door.position.set(HINGE, 0, -HALF);
  van.add(door);
  const leaf = doorPath(new THREE.Shape(), 0.14);
  leaf.holes.push(windowPath());
  add(
    new THREE.ExtrudeGeometry(leaf, {
      depth: 0.4,
      bevelEnabled: true,
      bevelSize: 0.1,
      bevelThickness: 0.1,
      bevelSegments: 2,
      curveSegments: 18,
    }),
    white,
    -HINGE,
    0,
    0,
    door,
  );
  add(new THREE.BoxGeometry(10.2, 0.8, 0.12), orange, 30.2 - HINGE, 10.6, -0.14, door);
  add(new RoundedBoxGeometry(7.6, 4.4, 0.5, 3, 0.2), dark, 29.6 - HINGE, 9.4, 0.62, door);
  add(new RoundedBoxGeometry(1.7, 0.42, 0.4, 3, 0.18), dark, 26.7 - HINGE, 11.7, -0.24, door);
  add(new RoundedBoxGeometry(1.1, 1.8, 0.9, 3, 0.3), dark, 35 - HINGE, 13.6, -0.8, door);
  const seatMat = paint(0x2c5551, 0.8);
  add(new THREE.BoxGeometry(7.4, 0.5, HALF * 2 - 1), dark, 28.1, 3.9, 0);
  add(new RoundedBoxGeometry(5.2, 1.9, 5.4, 4, 0.7), seatMat, 28.4, 6.3, -4.2);
  add(new RoundedBoxGeometry(1.5, 8.4, 5.2, 4, 0.7), seatMat, 25.6, 10.4, -4.2).rotation.z = 0.1;
  add(new THREE.BoxGeometry(3.6, 2.4, 4.8), dark, 28, 4.9, -4.2);
  add(new RoundedBoxGeometry(3.6, 3, HALF * 2 - 1.4, 4, 0.8), dark, 35.4, 10.4, 0);
  const steer = new THREE.Group();
  steer.position.set(WHEEL.u, WHEEL.y, -4.2);
  steer.rotation.z = 0.5;
  van.add(steer);
  add(new THREE.TorusGeometry(1.75, 0.2, 14, 44).rotateY(Math.PI / 2), dark, 0, 0, 0, steer);
  add(new RoundedBoxGeometry(0.3, 0.5, 3.4, 3, 0.14), dark, 0, 0, 0, steer);
  add(
    new THREE.CylinderGeometry(0.3, 0.3, 2.6, 14).rotateZ(Math.PI / 2).translate(1.2, 0, 0),
    dark,
    0,
    0,
    0,
    steer,
  );
  const tyre = paint(0x181b1a, 0.85);
  const rim = paint(0xd9d6cf, 0.35, 0.6);
  const liner = paint(0x101514, 0.95);
  liner.side = THREE.DoubleSide;
  const wheels = [];
  for (const u of WHEELS) {
    for (const z of [-HALF + 1.2, HALF - 1.2]) {
      const w = new THREE.Group();
      w.position.set(u, TYRE, z);
      add(new THREE.CylinderGeometry(TYRE, TYRE, 2.1, 48).rotateX(Math.PI / 2), tyre, 0, 0, 0, w);
      add(new THREE.CylinderGeometry(1.75, 1.75, 2.2, 32).rotateX(Math.PI / 2), rim, 0, 0, 0, w);
      for (let i = 0; i < 5; i++)
        add(
          new THREE.BoxGeometry(0.46, 1.2, 2.3).translate(0, 0.97, 0).rotateZ((i * Math.PI * 2) / 5),
          dark,
          0,
          0,
          0,
          w,
        );
      van.add(w);
      wheels.push(w);
      const well = new THREE.CylinderGeometry(ARCH + 0.02, ARCH + 0.02, 2.5, 36, 1, true, 0, Math.PI)
        .rotateX(Math.PI / 2)
        .rotateZ(Math.PI / 2);
      add(well, liner, u, TYRE, z * 0.99);
      add(new THREE.CircleGeometry(ARCH + 0.02, 36, 0, Math.PI), liner, u, TYRE, Math.sign(z) * (HALF - 2.5));
    }
  }
  [van, door, steer, ...wheels].forEach(fuse);
  const holder = new THREE.Group();
  holder.add(van);
  van.scale.x = -1;
  van.position.x = 5.8;
  holder.scale.setScalar(VAN);
  return { holder, body: van, wheels, door, steer };
}

/** Benda di pinggir jalan yang berulang setiap `loop` satuan. */
function scatter(parent, geo, mats, list, loop) {
  const m = new THREE.InstancedMesh(geo, mats, list.length * 2);
  const d = new THREE.Object3D();
  m.frustumCulled = false;
  m.castShadow = true;
  parent.add(m);
  list.forEach((o, i) => {
    for (const k of [0, 1]) {
      d.position.set(o.x - loop * (k + 1), GROUND, o.z);
      d.scale.setScalar(o.s);
      d.rotation.y = o.r ?? 0;
      d.updateMatrix();
      m.setMatrixAt(i * 2 + k, d.matrix);
    }
  });
  const EDGE = 130;
  return (dist) => {
    m.position.x = THREE.MathUtils.euclideanModulo(dist - EDGE, loop) + EDGE;
  };
}
const tint = (g, hex) => {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  const f = g.index ? g.toNonIndexed() : g;
  f.computeVertexNormals();
  return f;
};
const roof = (w, h, d) =>
  new THREE.CylinderGeometry(1, 1, 1, 3, 1)
    .rotateZ(Math.PI / 2)
    .rotateX(-Math.PI / 2)
    .translate(0, 0.5, 0)
    .scale(w, h / 1.5, d / 1.732);

function makeSchool() {
  const g = new THREE.Group();
  const box = (w, h, d, x, y, z, c) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
  const list = [
    box(96, 24, 26, 0, 12, 0, 0xfff3e4),
    box(96, 5, 26.4, 0, 2.5, 0, 0x0f766e),
    tint(roof(106, 17, 38).translate(0, 24, 0), 0xc2410c),
  ];
  for (let i = 0; i < 5; i++) {
    const x = -38 + i * 19;
    list.push(
      box(6, 15, 0.6, x - 4, 7.5, -13.1, 0x8a3d12),
      box(7.5, 7, 0.6, x + 5, 14, -13.1, 0x17403c),
      box(0.6, 7, 0.9, x + 5, 14, -13.1, 0xfff3e4),
      box(1.4, 24, 1.4, x + 9.6, 12, -17, 0xf97316),
    );
  }
  list.push(box(0.7, 44, 0.7, 60, 22, -14, 0xe7e2d8));
  const body = new THREE.Mesh(
    mergeGeometries(list),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
  );
  body.castShadow = true;
  g.add(body);
  const flag = new THREE.PlaneGeometry(12, 8, 14, 4).translate(6, 0, 0);
  const c = [];
  const p = flag.attributes.position;
  for (let i = 0; i < p.count; i++)
    c.push(...(p.getY(i) > 0.01 ? [0.78, 0.02, 0.03] : p.getY(i) < -0.01 ? [1, 1, 1] : [0.78, 0.02, 0.03]));
  flag.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const cloth = new THREE.Mesh(
    flag,
    new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }),
  );
  cloth.position.set(60.4, 39.5, -14);
  g.add(cloth);
  return {
    group: g,
    wave(t) {
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.75 - t * 7) * 0.09 * p.getX(i));
      p.needsUpdate = true;
    },
  };
}

export function makeJourney(box) {
  const root = new THREE.Group();
  const { holder: van, body, wheels, door, steer } = makeVan();
  van.position.y = GROUND;
  const land = new THREE.Group();
  const cargo = makeCargo(box);
  root.add(land, van, cargo);

  const plane = (w, d, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat);
    m.position.set(0, GROUND + y, z);
    land.add(m);
    return m;
  };
  const grass = flat(0x0f766e);
  const tar = flat(0x0b3b37);
  const line = flat(0xfff3e4);
  plane(1600, 1100, -0.12, 280, grass);
  plane(1600, 46, -0.08, -3, tar);
  plane(1600, 0.9, -0.05, 18.4, line);
  const dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(13, 1.1).rotateX(-Math.PI / 2), line, 40);
  dash.frustumCulled = false;
  const d = new THREE.Object3D();
  for (let i = 0; i < 40; i++) {
    d.position.set(i * 26 - 520, GROUND - 0.04, -4.5);
    d.updateMatrix();
    dash.setMatrixAt(i, d.matrix);
  }
  land.add(dash);

  const hill = new THREE.Shape();
  hill.moveTo(-420, -30);
  hill.bezierCurveTo(-190, 0, -70, 60, -22, 128);
  hill.quadraticCurveTo(-8, 134, 4, 126);
  hill.quadraticCurveTo(14, 130, 22, 120);
  hill.bezierCurveTo(80, 48, 210, 0, 420, -30);
  const mountain = new THREE.Mesh(new THREE.ShapeGeometry(hill, 24), flat(0xf08a3c, { fog: false }));
  mountain.position.set(40, GROUND, 520);
  mountain.rotation.y = Math.PI;
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(46, 72).rotateY(Math.PI),
    flat(0xfacc15, { fog: false }),
  );
  sun.position.set(-150, 0, 560);
  land.add(mountain, sun);

  const vc = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const tree = mergeGeometries([
    tint(new THREE.CylinderGeometry(0.7, 1, 9, 8).translate(0, 4.5, 0), 0x6b3b1c),
    tint(new THREE.IcosahedronGeometry(6, 1).scale(1, 1.1, 1).translate(0, 14, 0), 0x1f8a55),
    tint(new THREE.IcosahedronGeometry(4.2, 1).translate(4, 10.5, 1), 0x17754a),
  ]);
  const palm = mergeGeometries([
    tint(new THREE.CylinderGeometry(0.5, 0.9, 26, 8).translate(0, 13, 0), 0x7a4a26),
    ...Array.from({ length: 8 }, (_, i) =>
      tint(
        new THREE.ConeGeometry(1.5, 12, 4)
          .scale(1, 1, 0.22)
          .translate(0, 6, 0)
          .rotateZ(-1.75 - (i % 2) * 0.3)
          .translate(0, 26, 0)
          .rotateY((i * Math.PI) / 4),
        i % 2 ? 0x1f8a55 : 0x2aa066,
      ),
    ),
  ]);
  const house = mergeGeometries([
    tint(new THREE.BoxGeometry(26, 15, 18).translate(0, 7.5, 0), 0xffe2bd),
    tint(roof(31, 11, 26).translate(0, 15, 0), 0xb83d10),
    tint(new THREE.BoxGeometry(5, 10, 0.6).translate(-5, 5, -9.1), 0x7a2f0e),
    tint(new THREE.BoxGeometry(6, 5, 0.6).translate(5, 9, -9.1), 0x17403c),
  ]);
  const next = random(5);
  const rnd = (a, b) => a + (b - a) * next();
  const spread = (n, loop, z0, z1, s0, s1) =>
    Array.from({ length: n }, (_, i) => ({
      x: ((i + rnd(0.1, 0.9)) / n) * loop,
      z: rnd(z0, z1),
      s: rnd(s0, s1),
      r: rnd(-0.3, 0.3),
    }));
  const movers = [
    scatter(land, tree, vc(), spread(26, 620, 46, 150, 0.9, 1.6), 620),
    scatter(land, palm, vc(), spread(9, 560, 32, 70, 0.8, 1.2), 560),
    scatter(land, house, vc(), spread(7, 700, 70, 140, 1.1, 1.5), 700),
  ];
  const school = makeSchool();
  school.group.position.set(0, GROUND, 58);
  school.group.rotation.y = -0.06;
  land.add(school.group);

  let rolling = 0;
  return {
    root,
    van,
    land,
    school: school.group,
    /** Pintu sopir, 0 tertutup sampai 1 terbuka. */
    door(k) {
      door.rotation.y = -k * 1.15;
    },
    jolt: () => body.position.y * VAN,
    roll: () => rolling,
    /** Titik di tepi pintu, tempat tangan mendorong. */
    edge: (dst) => door.localToWorld(dst.set(25.5 - HINGE, 11.7, -0.5)),
    /** dist: jarak tempuh, stop: jarak saat mobil berhenti di depan sekolah */
    update(dist, stop, t, rise, moving) {
      dash.position.x = dist % 26;
      movers.forEach((f) => f(dist));
      school.group.position.x = dist - stop + 28;
      school.group.visible = Math.abs(school.group.position.x) < 330;
      school.wave(t);
      rolling = moving;
      wheels.forEach((w) => {
        w.rotation.z = -dist / (TYRE * VAN);
      });
      body.position.y = moving * 0.07 * Math.sin(t * 21) * Math.sin(t * 5.3);
      cargo.position.set(van.position.x, van.position.y - GROUND + body.position.y * VAN, 0);
      steer.rotation.x = moving * 0.12 * Math.sin(t * 1.9);
      sun.position.y = GROUND - 30 + rise * 150;
    },
  };
}
