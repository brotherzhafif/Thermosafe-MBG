import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, random } from '../math.js';
import { std } from './materials.js';

// Ompreng lima sekat 280 x 220 mm. Ukuran dalam mm, sisi depan di -Z.
const CELLS = {
  rice: [-68, -42, 61, 56],
  egg: [68, -42, 61, 56],
  tempe: [-88, 63, 41, 37],
  veg: [0, 63, 41, 37],
  cuke: [88, 63, 41, 37],
};

function rrect(x, z, cx, cz, hx, hz, r) {
  const qx = Math.abs(x - cx) - hx + r;
  const qz = Math.abs(z - cz) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

/** Permukaan y = f(x, z) yang dipotong di tepi kotak bersudut bulat. */
function field([cx, cz, hx, hz], r, step, f) {
  const nx = Math.ceil((2 * hx) / step);
  const nz = Math.ceil((2 * hz) / step);
  const sd = (x, z) => rrect(x, z, cx, cz, hx, hz, r);
  const pos = [];
  const idx = [];
  const out = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      let x = cx - hx + (2 * hx * i) / nx;
      let z = cz - hz + (2 * hz * j) / nz;
      const d = sd(x, z);
      out.push(d);
      if (d > 0) {
        x -= ((sd(x + 0.1, z) - sd(x - 0.1, z)) / 0.2) * d;
        z -= ((sd(x, z + 0.1) - sd(x, z - 0.1)) / 0.2) * d;
      }
      pos.push(x, f(x, z), z);
    }
  }
  const w = nx + 1;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * w + i;
      for (const t of [
        [k, k + w, k + 1],
        [k + 1, k + w, k + w + 1],
      ])
        if (t.some((q) => out[q] <= 0)) idx.push(...t);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function makeTray() {
  const next = random(7);
  const rnd = (a, b) => a + (b - a) * next();
  const gauss = (s) => Math.sqrt(-2 * Math.log(rnd(1e-6, 1))) * Math.cos(rnd(0, 6.283)) * s;
  const root = new THREE.Group();
  const add = (geo, mat, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };
  const steel = std(0xc9cac8, 0.3, 1, { warm: 0.5 });
  steel.side = THREE.DoubleSide;

  const cells = Object.values(CELLS);
  add(
    field([0, 0, 140, 110], 20, 2, (x, z) => {
      let y = 34;
      for (const [cx, cz, hx, hz] of cells)
        y = Math.min(y, 34 - 30 * clamp(-rrect(x, z, cx, cz, hx, hz, 16) / 9) ** 0.7);
      return y - 7 * clamp((rrect(x, z, 0, 0, 140, 110, 20) + 3) / 3);
    }),
    steel,
  );
  const wall = [];
  const N = 160;
  const ring = (hx, hz, r, y) =>
    Array.from({ length: N }, (_, i) => {
      const a = (i / N) * Math.PI * 2;
      let lo = 0;
      let hi = 200;
      for (let k = 0; k < 18; k++) {
        const m = (lo + hi) / 2;
        if (rrect(m * Math.cos(a), m * Math.sin(a), 0, 0, hx, hz, r) < 0) lo = m;
        else hi = m;
      }
      return [lo * Math.cos(a), y, lo * Math.sin(a)];
    });
  const loops = [
    ring(140, 110, 20, 27),
    ring(140, 110, 20, 25),
    ring(135, 105, 18, 24),
    ring(131, 101, 18, 3),
    ring(127, 97, 16, 0.5),
  ];
  for (let j = 0; j < loops.length - 1; j++) {
    for (let i = 0; i < N; i++) {
      const k = (i + 1) % N;
      wall.push(
        ...loops[j][i],
        ...loops[j][k],
        ...loops[j + 1][i],
        ...loops[j][k],
        ...loops[j + 1][k],
        ...loops[j + 1][i],
      );
    }
  }
  const skirt = new THREE.BufferGeometry();
  skirt.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3));
  skirt.computeVertexNormals();
  add(skirt, steel);

  const dummy = new THREE.Object3D();
  const instances = (geo, mat, list) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    const c = new THREE.Color();
    list.forEach(({ p, s, r, v = 1 }, i) => {
      dummy.position.set(...p);
      dummy.scale.set(...s);
      dummy.rotation.set(...r);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, c.setScalar(v));
    });
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    root.add(m);
    return m;
  };

  const addRice = () => {
    const [cx, cz, hx, hz] = CELLS.rice;
    const mound = (x, z) =>
      6 +
      40 * clamp(1 - Math.max(0, rrect(x, z, cx, cz, hx, hz, 30) + 46) ** 2 / 46 ** 2) ** 0.6 +
      2.2 * Math.sin(x * 0.19 + 1) * Math.cos(z * 0.17);
    const white = std(0xefe9da, 0.5, 0, { warm: 0.97 });
    add(
      field([cx, cz, hx - 4, hz - 4], 24, 3, (x, z) => mound(x, z) - 2),
      white,
    );
    const grains = [];
    while (grains.length < 3800) {
      const x = cx + rnd(-hx, hx);
      const z = cz + rnd(-hz, hz);
      if (rrect(x, z, cx, cz, hx - 5, hz - 5, 24) > 0) continue;
      grains.push({
        p: [x, mound(x, z) + rnd(-0.9, 1.5), z],
        s: [3.6 * rnd(0.85, 1.1), 1.15, 1.25],
        r: [gauss(0.38), rnd(0, 6.28), gauss(0.38)],
        v: rnd(0.9, 1.04),
      });
    }
    const grain = [
      [0, -1],
      [0.86, -0.72],
      [0.86, 0.72],
      [0, 1],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    instances(new THREE.LatheGeometry(grain, 5).rotateZ(Math.PI / 2), white, grains);
  };

  const addEggs = () => {
    const [cx, cz, hx, hz] = CELLS.egg;
    const sambal = std(0xa5260f, 0.24, 0, { warm: 0.86 });
    add(
      field(
        [cx, cz, hx - 3, hz - 3],
        20,
        2,
        (x, z) =>
          15 +
          3 * Math.sin(x * 0.13) * Math.cos(z * 0.15 + 1) +
          1.6 * Math.sin(x * 0.41 + z * 0.3) +
          0.8 * Math.sin(x * 0.9) * Math.sin(z * 0.8),
      ),
      sambal,
    );
    const bits = Array.from({ length: 90 }, () => ({
      p: [cx + rnd(-50, 50), 17.5, cz + rnd(-46, 46)],
      s: [rnd(2, 4.5), 1.8, rnd(2, 4)],
      r: [0, rnd(0, 6.28), 0],
      v: rnd(0.8, 1.25),
    }));
    instances(new THREE.IcosahedronGeometry(1, 2), sambal, bits);
    const white = std(0xf5efe0, 0.3, 0, { warm: 0.8 });
    const yolk = std(0xf0930f, 0.55, 0, { warm: 0.88 });
    for (const [ex, ez, a, tl] of [
      [-24, -8, 25, 12],
      [25, 10, -35, -10],
      [10, -34, 80, 9],
    ]) {
      const half = new THREE.SphereGeometry(1, 40, 24);
      half.scale(27, 20, 20);
      const p = half.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, Math.min(p.getY(i), 2));
      half.computeVertexNormals();
      const e = new THREE.Group();
      e.add(
        new THREE.Mesh(half, white),
        new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16).scale(12.5, 3.2, 12).translate(2, 1.2, 0), yolk),
      );
      e.children.forEach((m) => {
        m.castShadow = m.receiveShadow = true;
      });
      e.position.set(cx + ex, 24, cz + ez);
      e.rotation.set(THREE.MathUtils.degToRad(tl), THREE.MathUtils.degToRad(a), 0, 'YXZ');
      root.add(e);
    }
  };

  const addTempe = () => {
    const [cx, cz] = CELLS.tempe;
    const tempe = std(0xb9793a, 0.62, 0, { warm: 0.74 });
    [
      [-14, 6, 12, 14],
      [0, -3, -8, 17],
      [13, 5, 20, 20],
    ].forEach(([dx, dz, a, tl], i) => {
      const g = new RoundedBoxGeometry(30, 10, 48, 5, 3.5);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const n = Math.sin(p.getX(k) * 1.1 + i) * Math.sin(p.getZ(k) * 0.9) * 0.5;
        p.setY(k, p.getY(k) + n);
      }
      g.computeVertexNormals();
      const m = add(g, tempe);
      m.position.set(cx + dx, 16 + i * 6, cz + dz);
      m.rotation.set(0, THREE.MathUtils.degToRad(a), THREE.MathUtils.degToRad(tl), 'YXZ');
    });
  };

  const addVegetables = () => {
    const [cx, cz, hx, hz] = CELLS.veg;
    const beans = [];
    const carrots = [];
    for (let i = 0; beans.length < 110; i++) {
      const x = cx + gauss(15);
      const z = cz + gauss(13);
      if (rrect(x, z, cx, cz, hx - 9, hz - 9, 14) > 0) continue;
      const y = 9 + 20 * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / 500) * rnd(0.5, 1.1);
      if (i % 5)
        beans.push({
          p: [x, y, z],
          s: [1, rnd(16, 24), 1],
          r: [Math.PI / 2 + gauss(0.35), 0, rnd(0, 6.28)],
          v: rnd(0.75, 1.25),
        });
      else {
        const s = rnd(6, 8.5);
        carrots.push({
          p: [x, y + 2, z],
          s: [s, 3.4, s],
          r: [gauss(0.45), rnd(0, 6.28), gauss(0.45)],
          v: rnd(0.9, 1.1),
        });
      }
    }
    instances(
      new THREE.CapsuleGeometry(3.3, 0.7, 4, 10).scale(1, 0.14, 1),
      std(0x5e9a2c, 0.38, 0, { warm: 0.7 }),
      beans,
    );
    instances(new THREE.CylinderGeometry(1, 0.96, 1, 22), std(0xf0701a, 0.4, 0, { warm: 0.74 }), carrots);
  };

  const addCucumber = () => {
    const [cx, cz] = CELLS.cuke;
    const slices = Array.from({ length: 7 }, (_, i) => ({
      p: [cx - 20 + i * 7, 13 + i * 0.8, cz - 6 + 5 * (i % 2)],
      s: [1, 1, 1],
      r: [0, 0, 0],
      a: 15 * i,
    }));
    const flesh = std(0xd3e2a4, 0.32, 0, { warm: 0.28 });
    const peel = std(0x2f7a2a, 0.35, 0, { warm: 0.24 });
    for (const s of slices) {
      for (const [r, h, mat] of [
        [14.2, 4.6, flesh],
        [15, 3.6, peel],
      ]) {
        const m = add(new THREE.CylinderGeometry(r, r, h, 40), mat);
        m.position.set(...s.p);
        m.rotation.set(0, THREE.MathUtils.degToRad(s.a), THREE.MathUtils.degToRad(-28), 'YXZ');
      }
    }
  };

  addRice();
  addEggs();
  addTempe();
  addVegetables();
  addCucumber();
  return root;
}

export function makeSteam() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uAmount: { value: 0 } },
    vertexShader:
      'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vUv; uniform float uTime, uAmount;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
      void main(){
        vec2 p = vec2(vUv.x * 3.2, vUv.y * 2.0 - uTime * 0.32);
        float w = fbm(p + 1.8 * fbm(p * 0.9 + vec2(uTime * 0.05, -uTime * 0.12)));
        float x = abs(vUv.x - 0.5 + 0.1 * sin(vUv.y * 5.0 + uTime * 0.5) * vUv.y) * 2.0;
        float a = smoothstep(0.44, 0.86, w) * smoothstep(1.0, 0.15, x) * smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.3, vUv.y);
        gl_FragColor = vec4(1.0, 0.97, 0.92, a * uAmount * 0.55);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.2).translate(0, 1.6, 0), mat);
  m.renderOrder = 5;
  return m;
}
