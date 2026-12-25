import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { boxStatus, probeStatus } from '../status.js';
import { clamp, inOut, lerp } from '../math.js';
import { MM } from './models.js';

const RAD = THREE.MathUtils.DEG2RAD;

// Alat 1 berdiri: probe ke bawah, layar menghadap kamera di sisi -Z
const STAND = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(-1, 0, 0),
  ),
);

// az dan el dalam derajat, r setengah ukuran objek dalam satuan dunia
const POSE = {
  box: { az: -34, el: 17, r: 3.05, at: [0, 1.25, -0.4] },
  boxLid: { az: -30, el: 40, r: 3.9, at: [0, 1.9, -0.3] },
  boxApart: { az: -40, el: 16, r: 5.7, at: [0, 4.5, -1.2] },
  probe: { az: 24, el: 10, r: 1.85, at: [0, 1.95, 0] },
  probeApart: { az: 58, el: 16, r: 2.1, at: [0, 1.95, -0.4] },
};

export function createViewer(stage, models, { canvas, freeArea, onSpots, calm }) {
  const { camera } = stage;
  const { probe, box } = models;
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.enableZoom = false; // roda mouse tetap menggulir halaman
  controls.minPolarAngle = 12 * RAD;
  controls.maxPolarAngle = 96 * RAD;
  controls.autoRotateSpeed = 0.55;
  controls.enabled = false;
  canvas.style.touchAction = 'pan-y';

  const state = { tool: 'box', apart: 0, lid: 0, temp: 68.5, minutes: 75, probeTemp: 78.5, focus: null };
  const now = { apart: 0, lid: 0, tool: 'box', swap: 1 };
  let zoom = 1;
  let move = null;
  let on = false;
  let touched = calm;
  controls.addEventListener('start', () => {
    touched = true;
    move = null;
  });

  const probeAnchor = {};
  probe.root.updateMatrixWorld(true);
  for (const [k, g] of Object.entries(probe.parts)) {
    const bb = new THREE.Box3();
    g.children.forEach((m) => {
      m.geometry.computeBoundingBox();
      bb.union(m.geometry.boundingBox);
    });
    probeAnchor[k] =
      k === 'probe'
        ? new THREE.Vector3(bb.min.x + 4, 0, 0)
        : new THREE.Vector3(
            (bb.min.x + bb.max.x) / 2,
            bb.max.y,
            k === 'screen' || k === 'buttons' ? bb.max.z + 1 : (bb.min.z + bb.max.z) / 2,
          );
  }

  const poseName = () =>
    state.tool === 'box'
      ? state.apart > 0.05
        ? 'boxApart'
        : state.lid
          ? 'boxLid'
          : 'box'
      : state.apart > 0.05
        ? 'probeApart'
        : 'probe';

  /** Posisi kamera supaya objek pas di ruang kosong antara panel. */
  function solve({ az, el, r, at }, dir) {
    const { w, h } = stage.size();
    const f = freeArea();
    const span = Math.min(f.h * 0.94, f.w * 0.76) / h;
    const dist = (r * zoom) / (Math.tan((camera.fov * RAD) / 2) * span);
    const target = new THREE.Vector3(...at);
    const d =
      dir ??
      new THREE.Vector3(
        Math.sin(az * RAD) * Math.cos(el * RAD),
        Math.sin(el * RAD),
        -Math.cos(az * RAD) * Math.cos(el * RAD),
      );
    return {
      target,
      position: d.clone().multiplyScalar(dist).add(target),
      view: [f.x + f.w / 2 - w / 2, f.y + f.h / 2 - h / 2],
    };
  }

  function goto(pose, dur = 1.1) {
    move = {
      t: 0,
      dur: calm ? 0.01 : dur,
      pose,
      from: new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)),
      target: controls.target.clone(),
    };
  }
  const frame = (keepAngle = false, dur) => {
    const p = POSE[poseName()];
    goto(solve(p, keepAngle ? camera.position.clone().sub(controls.target).normalize() : undefined), dur);
  };

  function spotWorld(s, dst) {
    const model = state.tool === 'box' ? box : probe;
    const g = model.parts[s.group];
    dst.set(...(s.at ?? probeAnchor[s.group].toArray()));
    dst.addScaledVector(g.userData.off, inOut(now.apart));
    return dst.applyMatrix4(model.root.matrixWorld);
  }

  function refresh() {
    box.screen.set({ temp: state.temp, minutes: state.minutes });
    box.lamp(boxStatus(state.temp, state.minutes).lamp, 1);
    probe.screen.set({ temp: state.probeTemp, settled: 1 });
  }

  function place() {
    const b = now.tool === 'box';
    box.root.visible = b;
    probe.root.visible = !b;
    const s = inOut(clamp(now.swap));
    const slide = (1 - s) * 1.6;
    box.root.position.set(0, -slide * 0.4, 0);
    box.root.rotation.y = (1 - s) * 0.9;
    probe.root.quaternion.copy(STAND);
    probe.root.position.set(0, 2.62 + slide * 0.5, 0);
    probe.root.rotateX((1 - s) * -1.4);
    box.root.scale.setScalar(MM * lerp(0.82, 1, s));
    probe.root.scale.setScalar(MM * lerp(0.82, 1, s));
    box.explode(inOut(now.apart));
    box.lid(inOut(now.lid));
    probe.explode(inOut(now.apart));
    if (b) stage.light(0, 1 + now.apart * 3, -now.apart, 5 + now.apart * 6, 2.6);
    else stage.light(0, 2, 0, 3.4, 2.7);
    stage.floor.material.opacity = 0.26 * (b ? 1 : 1 - now.apart);
  }

  const spots = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const s2 = new THREE.Spherical();

  return {
    state,
    status: () =>
      state.tool === 'box' ? boxStatus(state.temp, state.minutes) : probeStatus(state.probeTemp),
    home: () => solve(POSE.box),
    setSpots(list) {
      spots.splice(0, spots.length, ...list);
    },
    enter(fromIntro) {
      on = true;
      controls.enabled = true;
      now.swap = 1;
      refresh();
      place();
      const h = solve(POSE[poseName()]);
      stage.setView(...h.view);
      camera.position.copy(h.position);
      controls.target.copy(h.target);
      controls.update();
      if (!fromIntro) touched = calm;
    },
    leave() {
      on = false;
      controls.enabled = false;
      move = null;
    },
    resize() {
      if (!on) return;
      frame(true, 0.01);
    },
    set(patch) {
      const before = poseName();
      const tool = state.tool;
      Object.assign(state, patch);
      if (state.tool !== tool) {
        state.apart = 0;
        state.lid = 0;
        state.focus = null;
        zoom = 1;
      }
      refresh();
      if (!on) return;
      if (state.tool !== tool) frame();
      else if (before !== poseName()) frame(false, 1.4);
    },
    zoom(k) {
      touched = true;
      zoom = clamp(zoom * k, 0.45, 1.5);
      frame(true, 0.45);
    },
    reset() {
      zoom = 1;
      state.apart = 0;
      state.lid = 0;
      state.focus = null;
      frame();
    },
    /** Bagian dalam hanya terlihat setelah dibongkar, jadi titiknya dihitung dari posisi akhir. */
    focus(s) {
      state.focus = s?.id ?? null;
      if (!s) {
        frame();
        return;
      }
      touched = true;
      const keep = now.apart;
      now.apart = state.apart;
      const at = spotWorld(s, new THREE.Vector3());
      now.apart = keep;
      const [az, el] = s.look;
      goto(solve({ az, el, r: s.r * 1.45, at: at.toArray() }), 1.2);
    },
    update(dt) {
      if (!on) return;
      if (now.tool !== state.tool) {
        now.swap -= dt / (calm ? 0.01 : 0.28);
        if (now.swap <= 0) {
          now.tool = state.tool;
          now.swap = 0;
          now.apart = 0;
          now.lid = 0;
        }
      } else now.swap = Math.min(1, now.swap + dt / (calm ? 0.01 : 0.55));
      const glide = (a, b, sp) =>
        calm ? b : Math.abs(a - b) < 0.0005 ? b : lerp(a, b, 1 - Math.exp(-dt * sp));
      now.apart = glide(now.apart, state.apart, 5);
      now.lid = glide(now.lid, state.lid, 4);
      place();

      if (move) {
        move.t = Math.min(1, move.t + dt / move.dur);
        const k = inOut(move.t);
        s2.setFromVector3(n.copy(move.pose.position).sub(move.pose.target));
        let turn = s2.theta - move.from.theta;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        controls.target.lerpVectors(move.target, move.pose.target, k);
        n.setFromSphericalCoords(
          lerp(move.from.radius, s2.radius, k),
          lerp(move.from.phi, s2.phi, k),
          move.from.theta + turn * k,
        );
        camera.position.copy(controls.target).add(n);
        camera.lookAt(controls.target);
        stage.setView(...move.pose.view);
        if (move.t >= 1) move = null;
      } else {
        controls.autoRotate = !touched && !state.focus;
        controls.update();
      }

      camera.updateMatrixWorld();
      const { w, h } = stage.size();
      (now.tool === 'box' ? box : probe).root.updateMatrixWorld();
      onSpots(
        spots.map((s) => {
          if (now.tool !== state.tool || now.swap < 0.9) return { id: s.id, show: false };
          spotWorld(s, p);
          n.copy(camera.position).sub(p).normalize();
          const facing = s.normal ? n.dot(tmp.set(...s.normal)) > 0.12 : true;
          const open = !s.inside || now.apart > 0.55 || (s.lid && now.lid > 0.6);
          p.project(camera);
          return {
            id: s.id,
            x: ((p.x + 1) / 2) * w,
            y: ((1 - p.y) / 2) * h,
            show: facing && open && p.z < 1,
          };
        }),
      );
    },
  };
}
